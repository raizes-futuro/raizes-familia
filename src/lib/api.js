/*
 * Camada de dados. No modo de teste simula o servidor; ligado ao banco, fala com o MESMO Supabase do painel.
 * É o único arquivo que conhece nomes de tabela, coluna e função do banco (supabase/schema-complemento.sql).
 *
 * Três regras:
 *   1. A família existe só como código. Nome, telefone e nome dos filhos ficam no celular.
 *   2. Foto fica no celular. Para o banco vai só a impressão digital (evid_hash).
 *   3. O app só lê o saldo; nunca grava dinheiro.
 */
import { CONFIG, backendAtivo } from '../config.js'
import { sha256 } from './core.js'
import { linhaDaColeta } from '../coleta/linha.js'

const espera = ms => new Promise(r => setTimeout(r, ms))
const soNumeros = t => '+55' + String(t).replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')
const protocolo = p => `${p}-${new Date().toISOString().slice(5, 10).replace('-', '')}-${String(Math.floor(Math.random() * 900) + 100)}`

let config = null
async function lerConfig() {
  if (config) return config
  if (CONFIG.supabaseUrl && CONFIG.supabaseAnonKey) return (config = { url: CONFIG.supabaseUrl, anonKey: CONFIG.supabaseAnonKey, enviarFotos: CONFIG.enviarFotosTeste })
  const r = await comLimite(CONFIG.supabaseJson, { cache: 'no-store' })
  if (!r.ok) throw new Error('Não achei a configuração do servidor.')
  const j = await r.json()
  // a mesma chave do painel e do app de campo: só `true` liga o envio de fotos
  return (config = { url: j.url, anonKey: j.anonKey, enviarFotos: j.enviarFotos === true })
}
/* O envio das fotos para a coordenação está ligado? Sem internet, vale o que já foi lido. */
export async function fotosLigadas() {
  if (!backendAtivo()) return false
  try { return (await lerConfig()).enviarFotos === true } catch (e) { return false }
}
/* Com sinal ruim a chamada pode ficar pendurada para sempre. Depois de 20 s ela conta como falha e o app tenta de novo. */
const comLimite = (url, op = {}) => {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 20000)
  if (op.signal) op.signal.aborted ? c.abort() : op.signal.addEventListener('abort', () => c.abort())
  return fetch(url, { ...op, signal: c.signal }).finally(() => clearTimeout(t))
}
const clientes = {}
async function cliente(tipo) {
  if (!clientes[tipo]) {
    const { url, anonKey } = await lerConfig()
    const { createClient } = await import('@supabase/supabase-js')
    clientes[tipo] = createClient(url, anonKey, { global: { fetch: comLimite }, auth: tipo === 'sessao'
      ? { persistSession: true, storageKey: 'raizes-auth', detectSessionInUrl: false }
      : { persistSession: false, autoRefreshToken: false, storageKey: 'raizes-anon', detectSessionInUrl: false } })
  }
  return clientes[tipo]
}
const sb = () => cliente('sessao')
const sbAnonimo = () => cliente('anonimo') // só para o depósito e a consulta de contestação

/* Equipe: tabela papeis do painel. Família: vínculo criado pelo código da agente. */
async function meuPapel(s, uid) {
  const eq = await s.from('papeis').select('papel').eq('user_id', uid).maybeSingle()
  if (eq.error) throw eq.error
  if (['coletor', 'validador', 'gestor'].includes(eq.data?.papel)) return { papel: 'agente', papelEquipe: eq.data.papel }
  const fam = await s.from('app_acesso_familia').select('familia_id').eq('user_id', uid).eq('ativo', true).maybeSingle()
  if (fam.error) throw fam.error
  return { papel: fam.data ? 'familia' : null, familiaId: fam.data?.familia_id || null }
}

/* ---------- Entrada ---------- */
export async function pedirCodigoSMS() { await espera(700); return { ok: true } }
export async function confirmarCodigoSMS(telefone, codigo) { await espera(500); return codigo === CONFIG.codigoDemo ? { ok: true, papel: 'familia' } : { ok: false } }

const SEM_REDE = 'Não conseguimos falar com o servidor. Confira a internet e tente de novo.'
export async function entrarComCodigoAgente(telefone, codigo) {
  if (!backendAtivo()) {
    await espera(500)
    if (codigo === CONFIG.codigoAgenteDemo) return { ok: true, papel: 'agente' }
    return codigo === CONFIG.codigoDemo ? { ok: true, papel: 'familia' } : { ok: false }
  }
  try {
    const s = await sb()
    const { data, error } = await s.functions.invoke('entrar-com-codigo', { body: { telefone: soNumeros(telefone), codigo } })
    if (error) return [400, 401].includes(error.context?.status) ? { ok: false } : { ok: false, erro: SEM_REDE }
    const r = await s.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token })
    if (r.error) return { ok: false, erro: SEM_REDE }
    return { ok: true, ...(await meuPapel(s, r.data.user.id)) }
  } catch (e) { return { ok: false, erro: SEM_REDE } }
}
/* Equipe entra com o mesmo e-mail e senha do painel. */
export async function entrarEquipe(email, senha) {
  try {
    const s = await sb()
    const { data, error } = await s.auth.signInWithPassword({ email: email.trim(), password: senha })
    if (error) return { ok: false, erro: error.status === 400 ? 'E-mail ou senha não conferem.' : SEM_REDE }
    const p = await meuPapel(s, data.user.id)
    if (p.papel !== 'agente') { await s.auth.signOut(); return { ok: false, erro: 'Este acesso não é da equipe. Fale com a gestora.' } }
    return { ok: true, ...p }
  } catch (e) { return { ok: false, erro: SEM_REDE } }
}
export async function sairDaConta() {
  if (!backendAtivo()) return
  try { await (await sb()).auth.signOut({ scope: 'local' }) } catch (e) { /* sem internet: o celular já foi limpo */ }
}

/* A equipe pede um código de uso único. O número volta uma vez, para mostrar ou ditar. */
export async function gerarCodigoAcesso({ familiaId, telefone, finalidade }) {
  if (!backendAtivo()) { await espera(300); return { ok: true, codigo: String(Math.floor(100000 + Math.random() * 900000)), demo: true } }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, erro: 'Sem internet. O código precisa ser gerado com conexão. Tente de novo quando tiver sinal.' }
  const { data, error } = await (await sb()).functions.invoke('gerar-codigo', { body: { telefone: soNumeros(telefone), finalidade, familia_id: familiaId } })
  if (error) {
    const st = error.context?.status
    if (st === 403) return { ok: false, erro: 'Seu papel na equipe não pode gerar códigos. Peça a uma validadora ou gestora.' }
    if (st === 422) return { ok: false, erro: finalidade === 'trocar_pin' ? 'Este telefone ainda não entrou no app desta família. Gere um código de entrada.' : 'A autorização desta família venceu ou foi retirada. Renove no painel antes.' }
    if (st === 401) return { ok: false, erro: 'Sua sessão expirou. Saia e entre de novo.' }
    if (st === 400) return { ok: false, erro: 'Confira o telefone, com o DDD.' }
    return { ok: false, erro: 'Não conseguimos gerar o código agora. Confira a internet e tente de novo.' }
  }
  return { ok: true, codigo: data.codigo }
}
export async function validarCodigoTrocaPin(codigo) {
  if (!backendAtivo()) { await espera(400); return codigo === CONFIG.codigoDemo }
  const { data } = await (await sb()).functions.invoke('validar-troca-pin', { body: { codigo } })
  return !!data?.ok
}

/* ---------- Leitura ---------- */
const MES = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ']
/* Data sem hora ("2026-12-15") é lida por partes: new Date() a jogaria para o dia anterior no Brasil. */
const quando = v => {
  const p = /^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split('-').map(Number) : null
  const d = p ? new Date(p[0], p[1] - 1, p[2]) : new Date(v)
  return { data: String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'), mes: d.getMonth() + 1, ano: d.getFullYear(), d }
}
const tipoExtrato = m => Number(m.valor) < 0 ? 'saque' : /^bônus/i.test(m.descricao) ? 'bonus' : 'entrega'
/* "Vacinação em dia (2 crianças)" vira "Vacinação em dia" */
const limpa = t => String(t).replace(/\s*\([^)]*\)\s*$/, '')
const ordem = e => e.ano * 10000 + e.mes * 100 + Number(e.data.slice(0, 2))
const curta = h => h ? h.slice(0, 4) + '…' + h.slice(-4) : ''

/* Uma chamada só. O servidor confere o vínculo e a autorização vigente. */
export async function carregarFamilia(s) {
  const c = await sb()
  const [{ data: r, error }, conf] = await Promise.all([c.rpc('app_familia_resumo'), c.rpc('app_coletas_em_conferencia')])
  if (error) throw error
  /* Sem a função (banco antes de supabase/coleta-com-ia.sql), segue só com as entregas. */
  const naConferencia = conf.error ? [] : conf.data || []
  const semNada = { saldo: 0, entregas: [], movimentos: [], condicoesMes: [], bonusGuardado: 0, avisos: [], agenda: [] }
  if (!r) return { ...semNada, semAcesso: true } // autorização vencida ou retirada: some tudo da tela
  const fotos = Object.fromEntries(s.entregas.filter(e => e.foto).map(e => [e.idLocal || e.id, e.foto]))
  /* O local que a pessoa escreveu fica no celular; o banco só sabe o que a conferência anotou. */
  const locais = Object.fromEntries(s.entregas.filter(e => e.local).map(e => [e.idLocal || e.id, e.local]))
  return {
    semAcesso: false,
    familiaId: r.familia_id,
    familia: { ...s.familia, id: r.codigo, criancas: r.criancas },
    saldo: Number(r.saldo) || 0,
    entregas: [
      ...r.coletas.map(c => ({
        id: String(c.id), idLocal: c.id_local, ...quando(c.data), d: undefined, material: c.material, kg: Number(c.kg) || 0, local: c.local,
        valor: null, status: c.status === 'validada' ? 'validada' : 'conferindo', validador: c.status === 'validada' ? 'Equipe do Raízes' : '',
        hash: curta(c.evid_hash), foto: fotos[c.id_local]
      })).map(e => e.local === 'Local não informado' && locais[e.idLocal] ? { ...e, local: locais[e.idLocal] } : e),
      ...naConferencia.map(c => ({
        id: c.id, idLocal: c.id, ...quando(c.dia), d: undefined, material: c.material, kg: Number(c.kg) || 0, local: locais[c.id] || '',
        valor: null, status: c.situacao === 'recusada' ? 'recusada' : 'conferindo', deConferencia: true,
        motivo: 'A coordenação não aprovou esta coleta. Se achar que foi engano, toque em "Não concordo".',
        validador: c.situacao === 'recusada' ? 'Conferência da coordenação' : '', hash: '', foto: fotos[c.id]
      }))
    ].sort((a, b) => ordem(b) - ordem(a)),
    movimentos: r.extrato.map(m => ({ id: 'x' + m.id, tipo: tipoExtrato(m), titulo: m.descricao, detalhe: quando(m.criado_em).data, mes: quando(m.criado_em).mes, ano: quando(m.criado_em).ano, valor: Number(m.valor) || 0 })),
    condicoesMes: r.condicoes.filter(c => c.mes === r.condicoes[0].mes).map(c => ({ id: c.id, nome: limpa(c.tipo), status: c.status, mes: c.mes })),
    bonusGuardado: Number(r.bonus_guardado) || 0,
    avisos: r.avisos.map(a => ({ id: a.id, titulo: a.titulo, texto: a.texto || '', tipo: a.tipo || 'ok', quando: quando(a.criado_em).data, lido: !!s.avisosLidos?.[a.id] })),
    agenda: r.agenda.map(g => { const q = quando(g.data); return { id: g.id, dia: String(q.d.getDate()).padStart(2, '0'), mes: MES[q.mes - 1], semana: q.d.toLocaleDateString('pt-BR', { weekday: 'long' }), hora: g.hora || '', titulo: g.titulo, local: g.local || '', tipo: g.tipo, vou: !!s.presencas?.[g.id] } })
  }
}
export async function carregarEquipe(s) {
  const c = await sb()
  const [f, p] = await Promise.all([
    c.rpc('app_equipe_familias'),
    c.from('app_pedidos').select('id,familia_id,tipo,dados,protocolo,criado_em').eq('status', 'aberto').in('tipo', ['pedido', 'mudanca_responsavel', 'exclusao', 'familia_nova']).order('criado_em')
  ])
  if (f.error) throw f.error
  if (p.error) throw p.error
  const A = s.agenteDados
  const familias = f.data.map(x => ({ id: Number(x.id), codigo: x.codigo, nome: A.apelidos?.[x.id] || x.codigo, filhos: x.criancas, saldo: Number(x.saldo) || 0, celular: true, temApp: x.tem_app, consentimento: true, comunidade: '' }))
  const nomeDe = id => familias.find(q => q.id === Number(id))?.nome || (id ? 'Família sem autorização ativa' : 'Família nova')
  const naFila = new Set((s.outbox || []).map(x => x.payload.saque || x.payload.pedidoId).filter(Boolean)) // já resolvidos aqui, esperando internet
  const abertos = p.data.filter(x => !naFila.has(x.id)).map(x => ({ id: x.id, familia: nomeDe(x.familia_id), familiaId: x.familia_id && Number(x.familia_id), tipo: x.tipo, dados: x.dados, protocolo: x.protocolo, pedido: quando(x.criado_em).data }))
  const ehSaque = x => x.tipo === 'pedido' && x.dados.tipo === 'saque_assistido'
  return { agenteDados: { ...A, familias,
    saques: [...abertos.filter(ehSaque).map(x => ({ ...x, valor: Number(x.dados.valor) || 0, status: 'pendente' })), ...A.saques.filter(x => x.status !== 'pendente')],
    outros: abertos.filter(x => !ehSaque(x)) } }
}
/* Respostas das revisões, pela chave que só este celular tem. */
export async function atualizarRevisoes(lista) {
  const c = await sbAnonimo()
  return Promise.all(lista.map(async r => {
    if (!r.chave || r.status === 'decidida') return r
    const { data } = await c.rpc('contestacao_por_chave', { chave: r.chave })
    const x = data?.[0]
    if (!x?.resposta) return r
    return { ...r, status: 'decidida', resultado: 'respondida', decisao: x.resposta, quem: 'Equipe do Raízes do Futuro',
      linha: [...(r.linha || []), { quando: quando(x.respondido_em).data, txt: 'Respondido pela equipe' }] }
  }))
}

/* ---------- Envios (usados pela fila offline) ---------- */
const digital = async foto => (foto ? await sha256(foto) : null)
/* O que pode subir em cada pedido. Tudo que não está aqui (nome, telefone, texto livre, foto) fica no celular. */
const PODE_SUBIR = {
  pedido: ['tipo', 'valor', 'autorizacao', 'ligada'],
  saque_confirmado: ['valor', 'comprovante', 'saque'],
  mudanca_responsavel: ['validada_agente'],
  familia_nova: ['comunidade', 'criancas', 'tem_celular'],
  exclusao: []
}
const gravar = async promessa => { const { error } = await promessa; if (error && error.code !== '23505') throw error } // 23505 = já tinha chegado

export async function enviar(item) {
  if (!backendAtivo()) { await espera(900); return }
  const p = item.payload
  if (item.tipo === 'revisao') return gravar((await sbAnonimo()).from('contestacoes').insert({
    id: p.idBanco, familia_id: item.familiaId, tipo: 'coleta', alvo_id: /^\d+$/.test(String(p.entrega)) ? Number(p.entrega) : null, alvo_desc: p.desc,
    motivo: p.motivo, detalhe: (p.texto || '').slice(0, 300) || null, chave_leitura: p.chave, status: 'aberta'
  }))

  const s = await sb()
  const { data: ses } = await s.auth.getSession()
  const uid = ses?.session?.user?.id
  if (!uid) throw new Error('sem sessão')
  switch (item.tipo) {
    case 'entrega': return gravar(s.rpc('app_registrar_coleta', {
      p_id_local: item.id, p_material: p.material, p_kg: p.kg, p_local: p.local, p_data: item.criado, p_evid_hash: await digital(p.foto),
      p_familia: p.porAgente ? p.familiaId : null
    }))
    /* Coleta com IA: vai para a Conferência da coordenação, igual à do app de campo.
       A família só envia em nome dela; a equipe informa a família. A foto vai depois, como item próprio da fila. */
    case 'coleta': {
      const { registro: r, dataLote } = p
      /* A família que registrou antes de o app ler os dados dela ainda não sabe o próprio número: o banco diz. */
      let familiaId = p.familiaId ?? item.familiaId ?? null
      if (familiaId === null) { const m = await s.rpc('app_minha_familia'); if (m.error) throw m.error; familiaId = m.data }
      return gravar(s.from('evidencias_coleta').insert(linhaDaColeta({ registro: r, dataLote }, familiaId)))
    }
    /* O termo de quem coleta: aceite e retirada são da pessoa, na conta dela (migração 10 do painel). */
    case 'aceite': return gravar(s.from('aceites_coletor').insert({ id: p.id, user_id: uid, versao_termo: p.versao, termo_hash: p.hash, aceito_em: p.aceitoEm }))
    case 'retirada': return gravar(s.from('aceites_coletor').update({ retirado_em: p.retiradoEm }).eq('id', p.id).is('retirado_em', null))
    /* A foto da coleta, para a Conferência e o retreino da IA. Sobe a cópia regravada, sem os dados da câmera. */
    case 'foto': {
      const { fotoParaEnvio, fotoEnviada } = await import('../coleta/coleta.js')
      const jpeg = await fotoParaEnvio(p.coleta)
      if (!jpeg) return // o prazo do celular já apagou a foto
      const { error } = await s.storage.from('fotos-coleta').upload(`${p.coleta}.jpg`, jpeg, { contentType: 'image/jpeg', upsert: false })
      const st = Number(error?.statusCode || error?.status || 0)
      if (error && !(st === 409 || /duplicate|already exists/i.test(error.message))) {
        /* Rede, servidor fora ou sessão vencida: tenta de novo. Recusa do armazenamento (regra, aceite
           retirado, coleta que não chegou): só a foto fica de fora. A coleta já está no banco e a fila não pode travar. */
        if (!st || st === 401 || st >= 500) throw error
        console.warn('[foto] recusada pelo armazenamento', p.coleta, st, error.message); return
      }
      return fotoEnviada(p.coleta)
    }
    case 'ouvidoria': return gravar(s.from('app_ouvidoria').insert({ id_local: item.id, tipo: p.tipo, texto: p.texto, anonimo: p.anonimo, autor: p.anonimo ? null : uid, protocolo: item.protocolo, evid_hash: await digital(p.foto) }))
    case 'pesquisa': return gravar(s.from('app_pesquisa_respostas').insert({ id_local: item.id, respostas: p }))
    case 'concluir': return gravar(s.rpc('app_concluir_pedido', { p_id: p.pedidoId }))
    case 'pedido': case 'saque_confirmado': case 'familia_nova': case 'mudanca_responsavel': case 'exclusao': {
      const dados = Object.fromEntries(PODE_SUBIR[item.tipo].filter(k => p[k] !== undefined).map(k => [k, p[k]]))
      if (p.termoFoto) dados.termo_hash = await digital(p.termoFoto)
      if (p.recibo) dados.recibo_hash = await digital(p.recibo)
      await gravar(s.from('app_pedidos').insert({ id_local: item.id, tipo: item.tipo, familia_id: p.familiaId || item.familiaId || null, dados, protocolo: item.protocolo }))
      if (item.tipo === 'saque_confirmado') await gravar(s.rpc('app_concluir_pedido', { p_id: p.saque }))
    }
  }
}
/* Recusa do banco (dado inválido, sem permissão) não se resolve tentando de novo. Queda de rede e sessão, sim. */
export const recusaDefinitiva = e => /^(22|23|42)\d{3}$|^42P01$|^P0001$/.test(e?.code || '')
export const novoProtocolo = protocolo
/* Chave de leitura da contestação: gerada no celular e guardada só com a família. */
export const novaChave = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('')
export const novoIdBanco = () => Date.now() * 1000 + Math.floor(Math.random() * 1000)
