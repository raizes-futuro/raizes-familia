/*
 * A coleta com IA dentro do app da família.
 *
 * O "motor" (pasta motor/) é uma cópia do módulo de Validação de Coleta do painel
 * (raizes-futuro/Raizes-do-Futuro, src/validacao). Este arquivo só liga o motor ao
 * app: abre o banco do aparelho, a chave de assinatura e o modelo, e monta a
 * coleta. Nada aqui usa a rede. O envio vai pela fila do app (src/lib/extras.js),
 * a mesma de todo o resto, e cai na Conferência da coordenação.
 */
import { BancoLocal } from './motor/armazenamento/bd'
import { aplicarRetencao } from './motor/armazenamento/retencao'
import { IdentidadeDispositivo } from './motor/identidade/chave-dispositivo'
import { pseudonimoDe } from './motor/identidade/pseudonimo'
import { classificadorPadrao } from './motor/ia/classificador'
import { calcularPHash, reduzirParaCinza } from './motor/antifraude/phash'
import { estimarOcupacaoDaImagem } from './motor/antifraude/ocupacao'
import { CONFIG_PADRAO } from './motor/antifraude/deteccoes'
import { geohashCodificar } from './motor/antifraude/geohash'
import { registrarColeta, lerPosicao } from './motor/campo/registro-de-campo'
import { MATERIAIS as CLASSES } from './motor/campo/material'
import { carregarMunicipios, descreverLocal } from './motor/local/descrever-local'
import { dataLoteDe } from './motor/ancoragem/lote-diario'

/* Os 6 materiais que a IA conhece, com o nome que aparece na tela. */
export const MATERIAIS_IA = CLASSES

/* O nome que a entrega recebe no painel e na lista da família (o mesmo da migração 12). */
export const NOME_ENTREGA = { PET: 'Plástico PET', plastico: 'Plástico misto', aluminio: 'Alumínio', vidro: 'Vidro', papelao: 'Papel/Papelão', outros: 'Outros' }

/* Ponto fixo não existe: a coleta pode ser em qualquer lugar do Brasil. */
const PONTO = import.meta.env.VITE_PONTO_COLETA || 'sem-ponto-fixo'

/* Celular (ou navegador) que não deixa guardar no aparelho: a coleta não pode travar por isso.
   Guarda na memória enquanto o app está aberto. A chave de assinatura vale só nesta abertura,
   e a pública viaja junto com cada coleta, então a Conferência continua conseguindo conferir. */
function bancoNaMemoria() {
  const regs = new Map(), chaves = new Map(), fotos = new Map()
  return {
    async salvarRegistro(g, foto) { regs.set(g.id, g); if (foto) fotos.set(g.id, { id: g.id, arquivo: foto }) },
    async registrosRecentes(n = 200) { return [...regs.values()].sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, n) },
    async listarRegistros() { return [...regs.values()] },
    async lerChaves(id) { return chaves.get(id) },
    async salvarChaves(c) { chaves.set(c.id, c) },
    async lerFoto(id) { return fotos.get(id) },
    async apagarFoto(id) { fotos.delete(id) },
    async marcarFotoEnviada() {}
  }
}

let aberto = null
/* Abre uma vez por aparelho: banco local, chave de assinatura e o modelo (em segundo plano). */
export function prepararColeta() {
  aberto ??= (async () => {
    let banco
    try { banco = await Promise.race([BancoLocal.abrir(), new Promise((_, nao) => setTimeout(() => nao(new Error('o banco do aparelho não respondeu')), 4000))]) }
    catch (e) { banco = bancoNaMemoria() }
    const identidade = await IdentidadeDispositivo.carregar(banco)
    aplicarRetencao(banco).catch(() => {}) // as fotos guardadas no aparelho somem depois do prazo
    return { banco, identidade }
  })()
  classificadorPadrao({ base: './modelo' }).iniciar()
  carregarMunicipios()
  return aberto
}

export const estadoIA = () => {
  const c = classificadorPadrao({ base: './modelo' })
  return { estado: c.estado, limiar: c.limiar }
}

/* Foto: impressão da cena (para achar foto repetida), quanto do quadro tem material, e a sugestão da IA. */
export async function analisarFoto(arquivo) {
  const bitmap = await createImageBitmap(arquivo)
  try {
    const pHash = calcularPHash(reduzirParaCinza(bitmap))
    const ocupacao = estimarOcupacaoDaImagem(bitmap)
    let sugestao = null
    try { sugestao = await classificadorPadrao({ base: './modelo' }).classificar(bitmap) } catch (e) { /* sem IA, a pessoa escolhe */ }
    return { pHash, ocupacao, sugestao }
  } finally { bitmap.close() }
}

/* GPS do aparelho, desistindo em 5 s. A coleta segue sem local se a pessoa negar. */
export async function buscarLocal() {
  const posicao = await lerPosicao(5000)
  if (!posicao) return null
  const municipios = await carregarMunicipios()
  return { posicao, texto: descreverLocal(geohashCodificar(posicao.lat, posicao.lng), municipios).texto }
}

/*
 * Monta, confere e assina a coleta, e guarda a foto no aparelho.
 * Devolve o que vai para a fila. A foto NÃO vai: fica no celular.
 * `codigoFamilia` vira o pseudônimo de quem coletou; `familiaId` diz de quem é a renda.
 */
export async function montarColeta({ arquivo, analise, material, pesoKg, posicao, codigoFamilia, familiaId }) {
  const { banco, identidade } = await prepararColeta()
  const ia = classificadorPadrao({ base: './modelo' })
  const sug = analise.sugestao
  const r = await registrarColeta({
    foto: arquivo,
    pHash: analise.pHash,
    ocupacaoQuadro: analise.ocupacao,
    classeSugerida: sug?.classe ?? material,
    // sem modelo, quem estava lá decide: confiança 1, com correção humana marcada
    confianca: sug?.confianca ?? 1,
    classeFinal: material,
    versaoModelo: sug?.versaoModelo ?? 'sem-modelo',
    pesoKg,
    pontoColetaId: PONTO,
    coletorPseudonimo: await pseudonimoDe(String(codigoFamilia || 'sem-codigo')),
    posicao: posicao || null,
    familiaId: familiaId ?? null
  }, banco, identidade, { configDeteccao: { ...CONFIG_PADRAO, confiancaMinima: ia.limiar } })
  const { familiaId: _, ...registro } = r.registro
  return {
    id: registro.conteudo.id,
    payload: { registro, dataLote: dataLoteDe(registro.conteudo.timestampDispositivo), familiaId: familiaId ?? null },
    avisos: r.sinalizacoes,
    prova: registro.hashConteudo.slice(2, 6) + '…' + registro.hashConteudo.slice(-4)
  }
}

/*
 * A foto que vai para a coordenação: a guardada no aparelho, regravada (1024 px,
 * JPEG novo). Nunca o arquivo original: a câmera pode ter gravado a coordenada
 * exata dentro dele, e a coleta guarda o local com uns 150 m de precisão de propósito.
 * Null se a foto já não está no aparelho.
 */
export async function fotoParaEnvio(id) {
  const { banco } = await prepararColeta()
  const f = await banco.lerFoto(id)
  if (!f?.arquivo) return null
  const { lerFoto } = await import('../lib/core.js')
  return (await fetch(await lerFoto(f.arquivo, 1024))).blob()
}
export async function fotoEnviada(id) {
  const { banco } = await prepararColeta()
  await banco.marcarFotoEnviada?.(id, new Date().toISOString())
}

/* Põe a coleta na fila e, com a autorização em vigor, a foto logo depois dela.
   A fila anda em ordem: a foto só sobe depois que a coleta chegou, como o banco exige. */
export function filaDaColeta(s, coleta, comFoto, enfileirar) {
  let { outbox } = enfileirar(s, 'coleta', coleta.payload, 'COL', coleta.id)
  if (comFoto) outbox = enfileirar({ ...s, outbox }, 'foto', { coleta: coleta.id }, 'FOT').outbox
  return outbox
}
