/*
 * Camada de dados. Em modo demonstração simula o servidor; com o backend ligado fala com o MESMO Supabase
 * do painel e do site. Nomes de tabelas e colunas ficam todos em ./mapa.js.
 */
import { CONFIG, backendAtivo } from '../config.js'
import { MAPA } from './mapa.js'
import { sha256 } from './core.js'

let client = null
async function lerConfigSupabase() {
  if (CONFIG.supabaseUrl && CONFIG.supabaseAnonKey) return { url: CONFIG.supabaseUrl, anonKey: CONFIG.supabaseAnonKey }
  const r = await fetch(MAPA.supabaseJson, { cache: 'no-store' })
  if (!r.ok) throw new Error('Não achei a configuração do servidor.')
  const j = await r.json()
  return { url: j.url, anonKey: j.anonKey || j.anon_key || j.key }
}
async function sb() {
  if (!client) {
    const { url, anonKey } = await lerConfigSupabase()
    const { createClient } = await import('@supabase/supabase-js')
    client = createClient(url, anonKey, { auth: { persistSession: true, storageKey: 'raizes-auth' } })
  }
  return client
}
const espera = ms => new Promise(r => setTimeout(r, ms))
const soNumeros = t => '+55' + String(t).replace(/\D/g, '').replace(/^55/, '')
const protocolo = p => `${p}-${new Date().toISOString().slice(5, 10).replace('-', '')}-${String(Math.floor(Math.random() * 900) + 100)}`

/* Cliente sem sessão: usa o único acesso anônimo do banco, o depósito de contestação. */
let anonimo = null
async function sbAnonimo() {
  if (!anonimo) {
    const { url, anonKey } = await lerConfigSupabase()
    const { createClient } = await import('@supabase/supabase-js')
    anonimo = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'raizes-anon' } })
  }
  return anonimo
}

/* Equipe: tabela papeis do painel. Família: vínculo em app_acesso_familia, criado pelo código da agente. */
async function meuPapel(s, uid) {
  const P = MAPA.papeis
  const { data: eq } = await s.from(P.tabela).select('papel,organizacao,signatario').eq(P.usuario, uid).maybeSingle()
  if (eq && P.modoAgente.includes(eq.papel)) return { papel: 'agente', papelEquipe: eq.papel, organizacao: eq.organizacao }
  const { data: fam } = await s.from(MAPA.novas.acesso).select('familia_id').eq('user_id', uid).eq('ativo', true).maybeSingle()
  return { papel: 'familia', familiaId: fam?.familia_id || null }
}

/* ---------- Entrada ---------- */
export async function pedirCodigoSMS(telefone) {
  if (!backendAtivo()) { await espera(700); return { ok: true, demo: true } }
  const { error } = await (await sb()).auth.signInWithOtp({ phone: soNumeros(telefone), options: { shouldCreateUser: false } })
  if (error) throw new Error('Não conseguimos enviar o SMS agora. Tente de novo ou peça o código à agente.')
  return { ok: true }
}
export async function confirmarCodigoSMS(telefone, codigo) {
  if (!backendAtivo()) { await espera(500); return codigo === CONFIG.codigoDemo ? { ok: true, papel: 'familia' } : { ok: false } }
  const s = await sb()
  const { data, error } = await s.auth.verifyOtp({ phone: soNumeros(telefone), token: codigo, type: 'sms' })
  if (error || !data.user) return { ok: false }
  return { ok: true, ...(await meuPapel(s, data.user.id)) }
}
/* Código de uso único gerado pela agente (vale também para trocar o PIN). */
export async function entrarComCodigoAgente(telefone, codigo) {
  if (!backendAtivo()) {
    await espera(500)
    if (codigo === CONFIG.codigoAgenteDemo) return { ok: true, papel: 'agente' }
    return codigo === CONFIG.codigoDemo ? { ok: true, papel: 'familia' } : { ok: false }
  }
  const s = await sb()
  const { data, error } = await s.functions.invoke('entrar-com-codigo', { body: { telefone: soNumeros(telefone), codigo } })
  if (error || !data?.access_token) return { ok: false }
  const r = await s.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token })
  if (r.error) return { ok: false }
  return { ok: true, ...(await meuPapel(s, r.data.user.id)) }
}
/* A agente pede ao servidor um código de uso único para a família (entrar no app ou trocar o PIN).
   O servidor guarda só o hash; o número volta uma vez, para a agente mostrar ou ditar.
   Precisa de internet: sem conexão o código não existe no servidor e a família não conseguiria entrar. */
export async function gerarCodigoAcesso({ familiaId, telefone, finalidade }) {
  if (!backendAtivo()) { await espera(300); return { ok: true, codigo: String(Math.floor(100000 + Math.random() * 900000)), demo: true } }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, erro: 'Sem internet. O código precisa ser gerado com conexão. Tente de novo quando tiver sinal.' }
  const { data, error } = await (await sb()).functions.invoke('gerar-codigo', { body: { telefone: soNumeros(telefone), finalidade, familia_id: familiaId } })
  if (error) {
    const st = error.context?.status
    if (st === 403) return { ok: false, erro: 'Seu papel na equipe não pode gerar códigos. Peça a uma validadora ou gestora.' }
    if (st === 422) return { ok: false, erro: 'Esta família ainda não está cadastrada no sistema. A validadora precisa aprovar o cadastro no painel antes.' }
    if (st === 401) return { ok: false, erro: 'Sua sessão expirou. Saia e entre de novo.' }
    return { ok: false, erro: 'Não conseguimos gerar o código agora. Confira a internet e tente de novo.' }
  }
  if (!data?.ok || !data.codigo) return { ok: false, erro: 'Não conseguimos gerar o código agora. Tente de novo.' }
  return { ok: true, codigo: data.codigo }
}
export async function validarCodigoTrocaPin(codigo) {
  if (!backendAtivo()) { await espera(400); return codigo === CONFIG.codigoDemo }
  const { data } = await (await sb()).functions.invoke('validar-troca-pin', { body: { codigo } })
  return !!data?.ok
}

/* ---------- Leitura: preenche o app com os dados reais ---------- */
const dm = iso => { const d = new Date(iso); return { data: d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), mes: d.getMonth() + 1 } }
/* Uma chamada só: app_familia_resumo confere o vínculo e o consentimento ativo no servidor. */
export async function carregarDoServidor() {
  if (!backendAtivo()) return null
  const s = await sb()
  const { data: r, error } = await s.rpc(MAPA.rpc.resumoFamilia)
  if (error) throw new Error(`Leitura falhou: ${error.message}`)
  if (!r) return { semAcesso: true } // sem vínculo ou consentimento revogado: o app não mostra nada da família
  const C = MAPA.coletas
  return {
    familia: { codigo: r.codigo, criancas: r.criancas },
    saldo: Number(r.saldo) || 0,
    entregas: (r.coletas || []).map(c => ({
      id: String(c.id), ...dm(c.data), material: c.material, kg: Number(c.kg) || 0, local: c.local || '',
      valor: Number(c.valor) || 0, status: C.statusParaApp[c.status] || c.status,
      validador: c.status === 'validada' ? 'Equipe do projeto' : '', hash: c.evid_hash ? c.evid_hash.slice(0, 4) + '…' + c.evid_hash.slice(-4) : ''
    })),
    movimentos: (r.extrato || []).map((m, i) => ({ id: 'x' + i, tipo: m.valor < 0 ? 'saque' : 'entrega', titulo: m.descricao, detalhe: (m.criado_em || m.created_at || m.data) ? dm(m.criado_em || m.created_at || m.data).data : '', valor: Number(m.valor) || 0, prova: m.transacao_sig })),
    condicoesMes: (r.condicoes || []).filter(c => c.mes === (r.condicoes[0] || {}).mes).map(c => ({ tipo: c.tipo, nome: MAPA.condicoes[c.tipo] || c.tipo, status: c.status, mes: c.mes })),
    bonusGuardado: Number(r.bonus_reservado) || 0,
    bonusRecebido: Number(r.bonus_executado) || 0,
    filhos: [], // nomes dos filhos não vão ao servidor; o app mostra as condições do mês da família
    semAcesso: false,
    demo: false
  }
}
/* Acompanhar uma revisão pela chave de leitura (funciona sem login). */
export async function consultarContestacao(chave) {
  if (!backendAtivo()) return null
  const { data, error } = await (await sbAnonimo()).rpc(MAPA.contestacoes.rpcPorChave, { chave })
  if (error) throw error
  return data
}

/* ---------- Envios (usados pela fila offline) ---------- */
/* Foto nunca sai do celular: vai só a impressão digital completa. */
const digital = async foto => (foto ? await sha256(foto) : null)
const semFotos = p => Object.fromEntries(Object.entries(p).filter(([k]) => !/foto|recibo|termoFoto/i.test(k)))
const ignoraDuplicado = error => { if (error && error.code !== '23505') throw error }

export async function enviar(item, contexto = {}) {
  if (!backendAtivo()) { await espera(900); return { ok: true, protocolo: item.protocolo } }
  const p = item.payload, C = MAPA.coletas, R = MAPA.contestacoes, N = MAPA.novas

  /* Contestação: pelo caminho anônimo que o banco já oferece. Não precisa de login nem de internet boa. */
  if (item.tipo === 'revisao') {
    const { error } = await (await sbAnonimo()).from(R.tabela).insert({
      [R.tipo]: p.alvo || 'coleta', [R.referencia]: p.entrega, [R.motivo]: [p.motivo, p.texto].filter(Boolean).join(': '),
      [R.status]: R.statusAberta, [R.chave]: p.chave
    })
    ignoraDuplicado(error)
    return { ok: true, protocolo: item.protocolo }
  }

  const s = await sb(); const { data: u } = await s.auth.getUser(); const uid = u?.user?.id
  if (!uid) throw new Error('sem sessão')
  switch (item.tipo) {
    case 'entrega': {
      const evid = await digital(p.foto)
      if (p.porAgente) {
        /* Agente com papel coletor: grava direto, como o campo.html. */
        const { error } = await s.from(C.tabela).insert({
          [C.idLocal]: item.id, [C.familia]: p.familiaId, [C.coletor]: contexto.codigoColetor || uid, // CONFIRMAR: de onde vem o código do coletor no campo.html
          [C.material]: p.material, [C.kg]: p.kg, [C.local]: p.local, [C.data]: item.criado, [C.status]: 'pendente', [C.evidHash]: evid
        })
        ignoraDuplicado(error)
      } else {
        const { error } = await s.rpc(MAPA.rpc.registrarColeta, { p_id_local: item.id, p_material: p.material, p_kg: p.kg, p_local: p.local, p_data: item.criado, p_evid_hash: evid })
        if (error) throw error
      }
      break
    }
    case 'ouvidoria': {
      const { error } = await s.from(N.ouvidoria).insert({ id_local: item.id, tipo: p.tipo, texto: p.texto, anonimo: p.anonimo, autor: p.anonimo ? null : uid, protocolo: item.protocolo, evid_hash: await digital(p.foto) })
      ignoraDuplicado(error); break
    }
    case 'pesquisa': {
      const { error } = await s.from(N.pesquisa).insert({ id_local: item.id, respostas: p })
      ignoraDuplicado(error); break
    }
    case 'canais': {
      const { error } = await s.from(N.preferencias).upsert({ user_id: uid, app: !!p.app, whatsapp: !!p.whatsapp, sms: !!p.sms })
      if (error) throw error; break
    }
    case 'pedido': case 'saque_confirmado': case 'familia_nova': case 'mudanca_responsavel': {
      /* Pedidos viram trabalho da equipe no painel. Família nova: a validadora cadastra lá,
         colhendo o consentimento primeiro, como o banco exige. Nomes não sobem. */
      const dados = semFotos(p)
      delete dados.nome; delete dados.responsavel2; delete dados.filhos; delete dados.telefone
      if (p.termoFoto) dados.termo_hash = await digital(p.termoFoto)
      if (p.recibo) dados.recibo_hash = await digital(p.recibo)
      const { error } = await s.from(N.pedidos).insert({ id_local: item.id, tipo: item.tipo, familia_id: p.familia || p.familiaId || null, dados })
      ignoraDuplicado(error); break
    }
    default: break
  }
  return { ok: true, protocolo: item.protocolo }
}
export const novoProtocolo = protocolo
/* Chave de leitura da contestação: longa e aleatória, gerada no celular e guardada só com a família. */
export const novaChave = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(36).padStart(2, '0')).join('').slice(0, 16).toUpperCase()
