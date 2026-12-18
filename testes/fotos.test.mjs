/*
 * As fotos das coletas indo para a coordenação, para conferir e retreinar a IA.
 * Roda no npm test. Precisa do painel ao lado com a migração 10 (o termo de quem coleta);
 * sem ela, os testes do banco são pulados e só a comparação do texto roda (se der).
 */
import { after, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { stripTypeScriptTypes } from 'node:module'
import { pathToFileURL } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { ANON, popular, subir } from './servidor.mjs'
import { linhaDaColeta } from '../src/coleta/linha.js'
import * as termo from '../src/coleta/termo.js'

const PAINEL = process.env.RAIZES_PAINEL || path.resolve(import.meta.dirname, '../../../raizes-do-futuro-mvp')
const S = await subir(), E = await popular(S)
after(() => S.fechar())
const novo = () => createClient(S.url, ANON, { auth: { persistSession: false, autoRefreshToken: false } })
const equipe = async p => { const c = novo(); assert.ifError((await c.auth.signInWithPassword({ email: `${p}@teste.local`, password: 'senha-de-teste' })).error); return c }
const chamar = async (c, fn, body) => { const { data, error } = await c.functions.invoke(fn, { body }); return { ...data, st: error ? error.context?.status : 200 } }
const entrar = async (familia, telefone) => {
  const { codigo } = await chamar(await equipe('validador'), 'gerar-codigo', { familia_id: familia, telefone, finalidade: 'entrar' }), c = novo()
  const r = await chamar(c, 'entrar-com-codigo', { telefone, codigo }); assert.equal(r.st, 200)
  assert.ifError((await c.auth.setSession({ access_token: r.access_token, refresh_token: r.refresh_token })).error)
  return Object.assign(c, { uid: (await c.auth.getUser()).data.user.id })
}
const coleta = () => {
  const id = crypto.randomUUID()
  return { id, registro: { conteudo: { id, versaoEsquema: 'evidencia-coleta-v1', pontoColetaId: 'sem-ponto-fixo', pesoKg: 2, geohash: '7jskd', pHash: 'f'.repeat(16),
    classificacao: { classeSugerida: 'PET', confianca: 0.9, classeFinal: 'PET', corrigidoPorHumano: false, versaoModelo: 'teste' } },
    hashConteudo: '0x' + id.replace(/-/g, '').repeat(2), sinalizacoes: [] }, dataLote: new Date().toISOString().slice(0, 10) }
}
/* As mesmas chamadas de src/lib/api.js. */
const enviarColeta = (c, p, f) => c.from('evidencias_coleta').insert(linhaDaColeta(p, f))
const aceitar = async c => { const a = await termo.novoAceite(); const r = await c.from('aceites_coletor').insert({ id: a.id, user_id: c.uid, versao_termo: a.versao, termo_hash: a.hash, aceito_em: a.aceitoEm }); return { ...r, a } }
const retirar = (c, a) => c.from('aceites_coletor').update({ retirado_em: new Date().toISOString() }).eq('id', a.id).is('retirado_em', null)
const subirFoto = (c, id) => c.storage.from('fotos-coleta').upload(`${id}.jpg`, new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' }), { contentType: 'image/jpeg', upsert: false })
const codigo = e => Number(e?.statusCode || e?.status || 0)
const fotos = async id => (await S.admin(`select count(*)::int n from storage.objects where name = '${id}.jpg'`))[0].n

/* O texto do termo é o mesmo do app de campo, letra por letra: o hash do aceite depende disso. */
const ARQ = path.join(PAINEL, 'src/validacao/termo/termo-coletor.ts')
describe('o termo é o mesmo do app de campo', { skip: !fs.existsSync(ARQ) && 'o painel ainda não tem o termo' }, () => {
  test('mesmo texto e mesma versão', async () => {
    /* Só as constantes do texto (até textoPronto): o resto do arquivo puxa outros módulos do painel. */
    const fonte = fs.readFileSync(ARQ, 'utf8').split('export function textoPronto')[0].replace(/^import .*$/gm, '')
    const js = stripTypeScriptTypes(fonte.replace(/import\.meta\.env\['VITE_TERMO_CONTATO'\]/g, 'undefined'))
    const tmp = path.join(os.tmpdir(), `termo-${process.pid}.mjs`); fs.writeFileSync(tmp, js)
    try {
      const painel = await import(pathToFileURL(tmp))
      assert.equal(termo.TEXTO_TERMO_COLETOR, painel.TEXTO_TERMO_COLETOR)
      assert.equal(termo.VERSAO_TERMO_COLETOR, painel.VERSAO_TERMO_COLETOR)
      assert.equal(termo.TERMO_APROVADO, painel.TERMO_APROVADO, 'aprovar nos dois juntos')
    } finally { fs.rmSync(tmp, { force: true }) }
  })
})

describe('termo pronto', () => {
  test('organização de teste ou campo aberto não libera', () => {
    assert.equal(termo.textoPronto('Organização de teste, CNPJ 00.000.000/0000-00'), false)
    assert.equal(termo.textoPronto('Para fazer um pedido: [nome e telefone].'), false)
    assert.equal(termo.textoPronto('Responsável: Instituto Exemplo, CNPJ 12.345.678/0001-90. Pedido: Ana, (71) 9999-0000.'), true)
  })
  test('o aceite vale só na versão atual e sem retirada', async () => {
    const a = await termo.novoAceite()
    assert.match(a.hash, /^[0-9a-f]{64}$/)
    assert.equal(termo.aceiteVale(a), true)
    assert.equal(termo.aceiteVale({ ...a, retiradoEm: new Date().toISOString() }), false)
    assert.equal(termo.aceiteVale({ ...a, versao: 'termo-coletor-v0' }), false)
    assert.equal(termo.aceiteVale(null), false)
  })
})

describe('fotos da família para a coordenação', { skip: !S.db.comFotos && 'o painel ainda não tem a migração 10' }, () => {
  test('sem aceite, a foto não sobe', async () => {
    const c = await entrar(1001, '+5571900000031'), p = coleta()
    assert.ifError((await enviarColeta(c, p, 1001)).error)
    const { error } = await subirFoto(c, p.id)
    assert.equal(codigo(error), 403)
    assert.equal(await fotos(p.id), 0)
  })
  test('com aceite, sobe a foto da própria coleta; repetir não duplica', async () => {
    const c = await entrar(1001, '+5571900000032'), p = coleta()
    assert.ifError((await aceitar(c)).error)
    assert.ifError((await enviarColeta(c, p, 1001)).error)
    assert.ifError((await subirFoto(c, p.id)).error)
    assert.equal(codigo((await subirFoto(c, p.id)).error), 409) // o app trata como "já estava lá"
    assert.equal(await fotos(p.id), 1)
  })
  test('não sobe foto de coleta que não chegou nem de coleta de outra pessoa', async () => {
    const a = await entrar(1001, '+5571900000033'), b = await entrar(1002, '+5571900000034')
    assert.ifError((await aceitar(a)).error); assert.ifError((await aceitar(b)).error)
    assert.equal(codigo((await subirFoto(a, crypto.randomUUID())).error), 403)
    const p = coleta(); assert.ifError((await enviarColeta(a, p, 1001)).error)
    assert.equal(codigo((await subirFoto(b, p.id)).error), 403)
    assert.equal(codigo((await a.storage.from('fotos-coleta').upload('qualquer-nome.jpg', new Blob([new Uint8Array([1])]), { upsert: false })).error), 403)
  })
  test('depois de retirar, a foto não sobe mais', async () => {
    const c = await entrar(1002, '+5571900000035'), p = coleta()
    const { a, error } = await aceitar(c); assert.ifError(error)
    assert.ifError((await enviarColeta(c, p, 1002)).error)
    assert.ifError((await retirar(c, a)).error)
    const [r] = await S.admin(`select retirado_em is not null as retirou from aceites_coletor where id = '${a.id}'`)
    assert.equal(r.retirou, true)
    assert.equal(codigo((await subirFoto(c, p.id)).error), 403)
  })
  test('ninguém da família vê foto, nem a própria', async () => {
    const c = await entrar(1001, '+5571900000036')
    assert.deepEqual(await S.como(c.uid, `select name from storage.objects`), [])
  })
  test('a agente (coletor) continua subindo pelas regras do painel', async () => {
    const ag = await equipe('coletor'); ag.uid = E.coletor
    const p = coleta()
    assert.ifError((await ag.from('evidencias_coleta').insert(linhaDaColeta(p, 1002))).error)
    assert.equal(codigo((await subirFoto(ag, p.id)).error), 403, 'sem aceite, não')
    assert.ifError((await aceitar(ag)).error)
    assert.ifError((await subirFoto(ag, p.id)).error)
  })
})
