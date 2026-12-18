/*
 * A coleta com IA feita no app da família: a família envia a dela, a coordenação
 * confere, e só a aprovada vira entrega. Roda no npm test.
 * Precisa do repositório do painel ao lado (ou em RAIZES_PAINEL), com a migração 12.
 */
import { after, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'
import { ANON, popular, subir } from './servidor.mjs'
import { linhaDaColeta } from '../src/coleta/linha.js'

const S = await subir(), E = await popular(S)
const novo = () => createClient(S.url, ANON, { auth: { persistSession: false, autoRefreshToken: false } })
const equipe = async p => { const c = novo(); const r = await c.auth.signInWithPassword({ email: `${p}@teste.local`, password: 'senha-de-teste' }); assert.ifError(r.error); return c }
const chamar = async (c, fn, body) => { const { data, error } = await c.functions.invoke(fn, { body }); return { ...data, st: error ? error.context?.status : 200 } }
const entrar = async (familia, telefone) => {
  const { codigo } = await chamar(await equipe('validador'), 'gerar-codigo', { familia_id: familia, telefone, finalidade: 'entrar' }), c = novo()
  const r = await chamar(c, 'entrar-com-codigo', { telefone, codigo }); assert.equal(r.st, 200)
  assert.ifError((await c.auth.setSession({ access_token: r.access_token, refresh_token: r.refresh_token })).error); return c
}
after(() => S.fechar())

/* O que src/coleta/coleta.js põe na fila (sem a assinatura, que o banco não confere). */
const coleta = ({ material = 'PET', kg = 3.5 } = {}) => {
  const id = crypto.randomUUID()
  return {
    registro: {
      conteudo: { id, versaoEsquema: 'evidencia-coleta-v1', pontoColetaId: 'sem-ponto-fixo', pesoKg: kg, geohash: '7jskd', pHash: 'f'.repeat(16),
        classificacao: { classeSugerida: material, confianca: 0.93, classeFinal: material, corrigidoPorHumano: false, versaoModelo: 'teste' } },
      hashConteudo: '0x' + id.replace(/-/g, '').repeat(2), sinalizacoes: []
    },
    dataLote: new Date().toISOString().slice(0, 10)
  }
}
/* A mesma chamada de src/lib/api.js. Insert simples: com on_conflict o banco exigiria que a família pudesse ler a tabela. */
const enviar = async (c, p, familia) => { const r = await c.from('evidencias_coleta').insert(linhaDaColeta(p, familia)); return r.error?.code === '23505' ? { error: null } : r } // 23505 = já tinha chegado, como em gravar()
const decidir = (id, decisao) => S.como(E.validador, `update evidencias_coleta set revisado_por = '${E.validador}', revisado_em = now(),
  revisao = ${S.lit({ decisao, autor: 'x', justificativa: 'conferida pela coordenação', local: 'Perto de Salvador, BA' })} where id = '${id}' returning id`)

const [tem] = await S.admin(`select count(*)::int n from pg_policies where policyname = 'evid_registrar_familia'`)
describe('coleta com IA no app da família', { skip: !tem.n && 'o painel ainda não tem a migração 12' }, () => {
  test('a família envia a própria coleta, e só a dela', async () => {
    const c = await entrar(1001, '+5571900000011')
    const p = coleta()
    assert.ifError((await enviar(c, p, 1001)).error)
    assert.ifError((await enviar(c, p, 1001)).error) // reenviar depois de queda de rede não é erro
    assert.equal((await S.admin(`select count(*)::int n from evidencias_coleta where id = '${p.registro.conteudo.id}'`))[0].n, 1)
    const [quem] = await S.admin(`select familia_id::int f, revisao from evidencias_coleta where id = '${p.registro.conteudo.id}'`)
    assert.deepEqual(quem, { f: 1001, revisao: null })
    assert.ok((await enviar(c, coleta(), 1002)).error, 'não envia em nome de outra família')
    assert.ok((await enviar(c, coleta(), null)).error, 'não envia sem família')
  })
  test('família sem autorização não envia', async () => {
    const c = await entrar(1001, '+5571900000012')
    await S.admin(`update consentimentos set revogado_em = now() where familia_id = 1001`)
    try { assert.ok((await enviar(c, coleta(), 1001)).error) }
    finally { await S.admin(`update consentimentos set revogado_em = null where familia_id = 1001`) }
  })
  test('a família não lê a tabela da conferência, só o resumo dela', async () => {
    const c = await entrar(1001, '+5571900000013')
    const { data } = await c.from('evidencias_coleta').select('id')
    assert.deepEqual(data, [])
  })
  test('na conferência, aprovada vira entrega com o id da coleta; recusada aparece como recusada', async () => {
    const c = await entrar(1001, '+5571900000014'), outra = await entrar(1002, '+5571900000015')
    const a = coleta({ material: 'plastico', kg: 4 }), b = coleta({ material: 'vidro', kg: 2 })
    for (const p of [a, b]) assert.ifError((await enviar(c, p, 1001)).error)
    const ida = a.registro.conteudo.id, idb = b.registro.conteudo.id
    const lista = async (q = c) => (await q.rpc('app_coletas_em_conferencia')).data
    assert.deepEqual((await lista()).filter(x => [ida, idb].includes(x.id)).map(x => [x.material, Number(x.kg), x.situacao]).sort(),
      [['Plástico misto', 4, 'conferindo'], ['Vidro', 2, 'conferindo']])
    assert.ok(!(await lista(outra)).some(x => [ida, idb].includes(x.id)), 'outra família não vê')

    await decidir(ida, 'aprovado'); await decidir(idb, 'rejeitado')
    const depois = await lista()
    assert.ok(!depois.some(x => x.id === ida), 'aprovada sai da conferência')
    assert.equal(depois.find(x => x.id === idb).situacao, 'recusada')
    assert.ok(!('justificativa' in depois.find(x => x.id === idb)), 'a justificativa interna não vai para a família')
    const { data: r } = await c.rpc('app_familia_resumo')
    const e = r.coletas.find(x => x.id_local === ida)
    assert.deepEqual([e.material, Number(e.kg), e.status], ['Plástico misto', 4, 'validada'])
  })
  test('a equipe registra para qualquer família com autorização', async () => {
    const c = await equipe('coletor'), p = coleta()
    assert.ifError((await enviar(c, p, 1002)).error)
    assert.equal((await S.admin(`select familia_id::int f from evidencias_coleta where id = '${p.registro.conteudo.id}'`))[0].f, 1002)
  })
})
