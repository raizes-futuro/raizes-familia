/*
 * A coleta feita no app de campo chega no app da família. Roda no npm test.
 * Precisa do repositório do painel ao lado (ou em RAIZES_PAINEL), de onde vêm as migrações.
 */
import { after, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'
import { ANON, popular, subir } from './servidor.mjs'

const S = await subir(), E = await popular(S)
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
after(() => S.fechar())

/* Precisa da migração 12 do painel (a coleta do app de campo, aprovada, vira entrega da família). */
const [temLigacao] = await S.admin(`select count(*)::int n from pg_trigger where tgname = 'coleta_para_familia'`)
describe('coleta do app de campo', { skip: !temLigacao.n && 'o painel ainda não tem a migração 12' }, () => {
  const enviar = async (familia, { material = 'plastico', kg = 4.5 } = {}) => {
    const id = crypto.randomUUID(), h = '0x' + id.replace(/-/g, '').repeat(2)
    const registro = { conteudo: { id, pontoColetaId: 'p', pesoKg: kg, versaoEsquema: 'evidencia-coleta-v1', classificacao: { classeFinal: material } }, hashConteudo: h }
    await S.como(E.coletor, `insert into evidencias_coleta(id, data_lote, ponto_coleta, material, peso_kg, hash_conteudo, registro, familia_id)
      values ('${id}', current_date, 'p', '${material}', ${kg}, '${h}', ${S.lit(registro)}, ${familia ?? 'null'})`)
    return id
  }
  const decidir = (id, decisao, quem = E.validador) => S.como(quem, `update evidencias_coleta set revisado_por = '${quem}', revisado_em = now(),
    revisao = ${S.lit({ decisao, autor: 'x', justificativa: 'conferida com a família', local: 'Perto de Salvador, BA' })} where id = '${id}' returning id`)
  const entregas = id => S.admin(`select id, kg::float, material, status, local, familia_id::int familia from coletas where evidencia_id = '${id}'`)

  test('só chega na família depois de aprovada, e uma vez só', async () => {
    const c = await entrar(1001, T1), id = await enviar(1001)
    const saldo = (await c.rpc('app_familia_resumo')).data.saldo
    assert.equal((await entregas(id)).length, 0)
    await decidir(id, 'aprovado'); await decidir(id, 'aprovado')
    const [e, ...mais] = await entregas(id)
    assert.equal(mais.length, 0)
    const { data: r } = await c.rpc('app_familia_resumo'), vista = r.coletas.find(x => x.id === Number(e.id))
    assert.deepEqual([vista.material, Number(vista.kg), vista.status, vista.local], ['Plástico misto', 4.5, 'validada', 'Perto de Salvador, BA'])
    assert.equal(r.saldo, saldo) // aprovar não cria dinheiro
    const outra = await (await entrar(1002, T2)).rpc('app_familia_resumo')
    assert.ok(!outra.data.coletas.some(x => x.id === Number(e.id)))
  })
  test('quem coleta não aprova', async () => {
    const id = await enviar(1001)
    assert.equal((await decidir(id, 'aprovado', E.coletor)).length, 0)
    assert.equal((await entregas(id)).length, 0)
  })
  test('sem família, rejeitada ou sem autorização: nenhuma entrega', async () => {
    const a = await enviar(null), b = await enviar(1001), c = await enviar(1003)
    await decidir(a, 'aprovado'); await decidir(b, 'rejeitado')
    await assert.rejects(decidir(c, 'aprovado'), /autorização ativa/)
    for (const id of [a, b, c]) assert.equal((await entregas(id)).length, 0)
    assert.equal((await S.admin(`select revisao from evidencias_coleta where id = '${c}'`))[0].revisao, null)
  })
  test('trocar para rejeitada desfaz, mas não depois de gerar renda', async () => {
    const a = await enviar(1001), b = await enviar(1001)
    await decidir(a, 'aprovado'); await decidir(a, 'rejeitado')
    assert.equal((await entregas(a)).length, 0)
    await decidir(b, 'aprovado')
    const [e] = await entregas(b)
    await S.admin(`insert into transacoes(signature, seq, slot, tipo, descricao, prev_signature, meta) values ('renda-teste', 99, 99, 'RENDA', 'd', 'p', '{"coletaId": ${e.id}}')`)
    await assert.rejects(decidir(b, 'rejeitado'), /já gerou renda/)
    assert.equal((await entregas(b)).length, 1)
  })
  test('ninguém ocupa o lugar da entrega, nem troca a família depois', async () => {
    const id = await enviar(1001)
    for (const q of [E.coletor, E.validador]) await assert.rejects(S.como(q, `insert into coletas(id, coletor, material, kg, local, data, evidencia_id) values (${Date.now()}, 'x', 'y', 1, 'z', current_date, '${id}')`), /row-level security/)
    await assert.rejects(S.como(E.gestor, `update evidencias_coleta set familia_id = 1002 where id = '${id}'`), /permission denied/)
  })
  test('todos os materiais do app de campo têm nome no painel', async () => {
    const nomes = []
    for (const m of ['PET', 'plastico', 'aluminio', 'vidro', 'papelao', 'outros']) { const id = await enviar(1001, { material: m }); await decidir(id, 'aprovado'); nomes.push((await entregas(id))[0].material) }
    assert.deepEqual(nomes, ['Plástico PET', 'Plástico misto', 'Alumínio', 'Vidro', 'Papel/Papelão', 'Outros'])
  })
})
