/*
 * npm test
 * Precisa do repositório do painel ao lado (ou em RAIZES_PAINEL), de onde vêm as migrações.
 */
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'
import { ANON, popular, subir } from './servidor.mjs'

let S, E
const novo = () => createClient(S.url, ANON, { auth: { persistSession: false, autoRefreshToken: false } })
const equipe = async p => { const c = novo(); const r = await c.auth.signInWithPassword({ email: `${p}@teste.local`, password: 'senha-de-teste' }); assert.ifError(r.error); return c }
const chamar = async (c, fn, body) => { const { data, error } = await c.functions.invoke(fn, { body }); return { ...data, st: error ? error.context?.status : 200 } }
const gerar = async (familia_id, telefone, finalidade = 'entrar', p = 'validador') => chamar(await equipe(p), 'gerar-codigo', { familia_id, telefone, finalidade })
const entrar = async (familia, telefone) => {
  const { codigo } = await gerar(familia, telefone), c = novo()
  const r = await chamar(c, 'entrar-com-codigo', { telefone, codigo }); assert.equal(r.st, 200)
  assert.ifError((await c.auth.setSession({ access_token: r.access_token, refresh_token: r.refresh_token })).error); return c
}
const T1 = '+5571900000001', T2 = '+5571900000002'
before(async () => { S = await subir(); E = await popular(S) })
after(() => S.fechar())

test('só validadora e gestora geram código', async () => {
  assert.equal((await gerar(1001, T1, 'entrar', 'coletor')).st, 403)
  assert.equal((await chamar(novo(), 'gerar-codigo', { familia_id: 1001, telefone: T1, finalidade: 'entrar' })).st, 401)
  assert.equal((await gerar(1001, T1, 'entrar', 'gestor')).st, 200)
})
test('família sem autorização não recebe código', async () => assert.equal((await gerar(1003, T1)).st, 422))

test('código vale uma vez, e o novo cancela o anterior', async () => {
  const a = await gerar(1001, T1), b = await gerar(1001, T1), c = novo()
  assert.equal((await chamar(c, 'entrar-com-codigo', { telefone: T1, codigo: a.codigo })).st, 401)
  assert.equal((await chamar(c, 'entrar-com-codigo', { telefone: T2, codigo: b.codigo })).st, 401)
  assert.equal((await chamar(c, 'entrar-com-codigo', { telefone: T1, codigo: b.codigo })).st, 200)
  assert.equal((await chamar(c, 'entrar-com-codigo', { telefone: T1, codigo: b.codigo })).st, 401)
})
test('depois de 5 erros o código certo também para de valer', async () => {
  const { codigo } = await gerar(1001, T1), c = novo()
  const errado = codigo === '111111' ? '222222' : '111111'
  for (let i = 0; i < 5; i++) assert.equal((await chamar(c, 'entrar-com-codigo', { telefone: T1, codigo: errado })).st, 401)
  assert.equal((await chamar(c, 'entrar-com-codigo', { telefone: T1, codigo })).st, 401)
})
test('código vencido não vale', async () => {
  const { codigo } = await gerar(1001, T1)
  await S.admin(`update app_codigos_acesso set expira_em = now() - interval '1 second' where usado_em is null`)
  assert.equal((await chamar(novo(), 'entrar-com-codigo', { telefone: T1, codigo })).st, 401)
})
test('o telefone não fica em lugar nenhum do banco', async () => {
  await entrar(1001, T1)
  for (const t of ['auth.users', 'app_codigos_acesso', 'app_acesso_familia']) {
    const [x] = await S.admin(`select coalesce(json_agg(t), '[]')::text as j from ${t} t`)
    assert.ok(x.j.length > 10); assert.ok(!x.j.includes('71900000001'), t)
  }
})
test('o mesmo telefone volta para o mesmo login', async () => {
  const a = (await (await entrar(1001, T1)).auth.getUser()).data.user.id, b = (await (await entrar(1001, T1)).auth.getUser()).data.user.id
  assert.equal(a, b)
})

test('a família vê só o que é dela', async () => {
  const c = await entrar(1001, T1), { data: r, error } = await c.rpc('app_familia_resumo')
  assert.ifError(error)
  assert.equal(r.codigo, 'RDF-001'); assert.equal(Number(r.saldo), 108.4); assert.equal(Number(r.bonus_guardado), 60)
  assert.deepEqual(r.coletas.map(x => x.id).sort(), [5001, 5002]); assert.equal(r.extrato.length, 3)
  assert.equal(r.condicoes[0].mes, 'Dezembro'); assert.equal(r.agenda.length, 1)
  for (const t of ['familias', 'coletas', 'extrato', 'condicoes', 'propostas', 'consentimentos', 'papeis', 'transacoes', 'movimentos', 'app_pedidos']) {
    const { data } = await c.from(t).select('*'); assert.deepEqual(data, [], t)
  }
  assert.equal((await c.rpc('app_equipe_familias')).error.code, '42501')
})
test('sem login não se lê nem se chama nada', async () => {
  const c = novo()
  for (const f of ['app_familia_resumo', 'app_equipe_familias', 'app_minha_familia']) assert.equal((await c.rpc(f)).error.code, '42501', f)
  for (const t of ['app_acesso_familia', 'app_codigos_acesso', 'app_ouvidoria', 'app_pedidos', 'app_avisos', 'app_agenda', 'app_pesquisa_respostas']) assert.equal((await c.from(t).select('*')).error.code, '42501', t)
})
test('ninguém do app alcança os códigos nem as funções do servidor', async () => {
  for (const c of [await entrar(1001, T1), await equipe('gestor')]) {
    assert.equal((await c.from('app_codigos_acesso').select('*')).error.code, '42501')
    const h = 'a'.repeat(64)
    assert.equal((await c.rpc('app_usar_codigo', { p_contato_hash: h, p_codigo_hash: h, p_finalidade: 'entrar' })).error.code, '42501')
    assert.equal((await c.rpc('app_gravar_codigo', { p_familia: 1001, p_contato_hash: h, p_codigo_hash: h, p_finalidade: 'entrar', p_por: E.gestor })).error.code, '42501')
    assert.ok((await c.from('app_acesso_familia').insert({ user_id: E.gestor, familia_id: 1002, contato_hash: h })).error)
  }
})

const coleta = (x = {}) => ({ p_id_local: 'ent-' + crypto.randomUUID(), p_material: 'Vidro', p_kg: 3.5, p_local: 'Manaus', p_data: new Date().toISOString(), p_evid_hash: 'b'.repeat(64), ...x })
test('entrega da família entra pendente, uma vez só e sempre na própria família', async () => {
  const c = await entrar(1001, T1), x = coleta({ p_familia: 1002 })
  assert.ifError((await c.rpc('app_registrar_coleta', x)).error); assert.ifError((await c.rpc('app_registrar_coleta', x)).error)
  const l = await S.admin(`select familia_id::int, status, coletor, evid_hash from coletas where id_local = '${x.p_id_local}'`)
  assert.deepEqual(l, [{ familia_id: 1001, status: 'pendente', coletor: 'RDF-001', evid_hash: 'b'.repeat(64) }])
  for (const ruim of [{ p_kg: 0 }, { p_kg: 501 }, { p_local: '' }, { p_evid_hash: 'x' }]) assert.equal((await c.rpc('app_registrar_coleta', coleta(ruim))).error.code, '22023')
})
test('a equipe registra para a família escolhida, se a autorização vale', async () => {
  const c = await equipe('coletor'), x = coleta({ p_familia: 1002 })
  assert.ifError((await c.rpc('app_registrar_coleta', x)).error)
  assert.equal((await S.admin(`select familia_id::int f from coletas where id_local = '${x.p_id_local}'`))[0].f, 1002)
  assert.equal((await c.rpc('app_registrar_coleta', coleta({ p_familia: 1003 }))).error.code, '42501')
  assert.equal((await c.rpc('app_registrar_coleta', coleta())).error.code, '42501')
})
test('o painel consegue validar a entrega que veio do app', async () => {
  const c = await entrar(1001, T1), x = coleta(); await c.rpc('app_registrar_coleta', x)
  await S.como(E.validador, `update coletas set status = 'validada', signature = 's' where id_local = '${x.p_id_local}'`)
  const { data: r } = await c.rpc('app_familia_resumo')
  assert.equal(r.coletas.find(q => q.id_local === x.p_id_local).status, 'validada')
})

test('lista da equipe: só códigos com autorização ativa', async () => {
  await entrar(1001, T1)
  const { data } = await (await equipe('coletor')).rpc('app_equipe_familias')
  assert.deepEqual(data.map(f => [f.codigo, Number(f.saldo), f.tem_app]), [['RDF-001', 108.4, true], ['RDF-002', 500, false]])
})
test('pedidos: a família cria só os dela, a validadora vê e encerra', async () => {
  const c = await entrar(1001, T1), uid = (await c.auth.getUser()).data.user.id
  const id = crypto.randomUUID()
  assert.ifError((await c.from('app_pedidos').insert({ id, tipo: 'pedido', familia_id: 1001, dados: { tipo: 'saque_assistido' } })).error)
  assert.equal((await c.from('app_pedidos').insert({ tipo: 'pedido', familia_id: 1002 })).error.code, '42501')
  assert.equal((await c.from('app_pedidos').insert({ tipo: 'pedido', familia_id: 1001, status: 'feito' })).error.code, '42501')
  assert.equal((await c.rpc('app_concluir_pedido', { p_id: id })).error.code, '42501')
  assert.deepEqual((await (await equipe('coletor')).from('app_pedidos').select('id')).data, [])
  const v = await equipe('validador')
  assert.ok((await v.from('app_pedidos').select('id,autor')).data.some(p => p.id === id && p.autor === uid))
  assert.ifError((await v.rpc('app_concluir_pedido', { p_id: id })).error)
  assert.equal((await S.admin(`select status from app_pedidos where id = '${id}'`))[0].status, 'feito')
})
test('ouvidoria: a equipe não lê, e o anônimo não leva autor', async () => {
  const c = await entrar(1001, T1), uid = (await c.auth.getUser()).data.user.id
  assert.ifError((await c.from('app_ouvidoria').insert({ texto: 'relato anônimo', anonimo: true, autor: null })).error)
  assert.equal((await c.from('app_ouvidoria').insert({ texto: 'relato anônimo', anonimo: true, autor: uid })).error.code, '42501')
  for (const p of ['coletor', 'validador', 'gestor']) assert.deepEqual((await (await equipe(p)).from('app_ouvidoria').select('*')).data, [], p)
  await S.admin(`insert into app_ouvidores values ('${E.coletor}')`)
  assert.equal((await (await equipe('coletor')).from('app_ouvidoria').select('*')).data.length, 1)
  await S.admin(`delete from app_ouvidores`)
})
test('aviso: só a equipe que opera manda, e chega na família certa', async () => {
  const c = await entrar(1001, T1), aviso = { familia_id: 1001, titulo: 'Reunião', texto: 'Sábado' }
  assert.equal((await chamar(c, 'enviar-aviso', aviso)).st, 403)
  assert.equal((await chamar(await equipe('validador'), 'enviar-aviso', aviso)).st, 200)
  assert.equal((await c.rpc('app_familia_resumo')).data.avisos[0].titulo, 'Reunião')
  assert.deepEqual((await (await entrar(1002, T2)).rpc('app_familia_resumo')).data.avisos, [])
})
test('trocar PIN: só com código do mesmo telefone', async () => {
  assert.equal((await gerar(1001, '+5571900000009', 'trocar_pin')).st, 422)
  const c = await entrar(1001, T1), d = await entrar(1002, T2), { codigo } = await gerar(1001, T1, 'trocar_pin')
  assert.equal((await chamar(d, 'validar-troca-pin', { codigo })).st, 401)
  assert.equal((await chamar(c, 'validar-troca-pin', { codigo })).st, 200)
  assert.equal((await chamar(c, 'validar-troca-pin', { codigo })).st, 401)
})
test('o navegador pode chamar as funções (CORS)', async () => {
  for (const f of ['gerar-codigo', 'entrar-com-codigo', 'validar-troca-pin', 'enviar-aviso']) {
    const r = await fetch(`${S.url}/functions/v1/${f}`, { method: 'OPTIONS' })
    assert.equal(r.status, 200); assert.match(r.headers.get('access-control-allow-headers'), /apikey/)
  }
})
test('autorização retirada corta o acesso na hora, e o expurgo leva o vínculo junto', async () => {
  const c = await entrar(1002, T2)
  await S.admin(`update consentimentos set revogado_em = now() - interval '40 days' where familia_id = 1002`)
  const r = await c.rpc('app_familia_resumo'); assert.ifError(r.error); assert.equal(r.data, null)
  assert.equal((await c.rpc('app_registrar_coleta', coleta())).error.code, '42501')
  await S.como(E.gestor, 'select * from expurgar_familia(1002)')
  assert.equal((await S.admin('select count(*)::int n from app_acesso_familia where familia_id = 1002'))[0].n, 0)
})
