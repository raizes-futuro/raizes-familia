import { useEffect, useRef } from 'react'
import { Capacitor } from '@capacitor/core'
import { CONFIG } from '../config.js'
import { enviar, novoProtocolo, recusaDefinitiva } from './api.js'
import { totaisMes } from './periodo.js'
import { brl, kg } from './core.js'

/* ---------- Fila offline ---------- */
export function enfileirar(s, tipo, payload, prefixo = 'ENV', id = null) {
  /* O id é único entre celulares: é ele que impede o banco de gravar duas vezes ou de confundir duas famílias. */
  const item = { id: id || `${tipo.slice(0, 3)}-${crypto.randomUUID()}`, tipo, payload, familiaId: s.familiaId || null, criado: new Date().toISOString(), tentativas: 0, protocolo: novoProtocolo(prefixo) }
  return { item, outbox: [...(s.outbox || []), item] }
}
/* Envia o que está na fila sempre que houver internet. Tenta de novo a cada 20 s em caso de falha.
   O que o servidor recusa de vez sai da fila e vai para "recusados", para não travar o resto. */
export function useSync(s, set, online, aoEnviar) {
  const rodando = useRef(false)
  const ref = useRef(s); ref.current = s
  useEffect(() => {
    const rodar = async () => {
      if (rodando.current || !navigator.onLine) return
      const fila = ref.current.outbox || []
      if (!fila.length) return
      rodando.current = true
      let enviou = false
      for (const item of fila) {
        const tirar = cur => (cur.outbox || []).filter(x => x.id !== item.id)
        try {
          await enviar(item)
          enviou = true
          /* ligado ao banco, a entrega continua marcada como "no celular" até voltar na leitura */
          set(cur => ({ outbox: tirar(cur), entregas: cur.entregas.map(e => e.id === item.id ? { ...e, fila: false, enviada: true } : e) }))
        } catch (e) {
          if (recusaDefinitiva(e)) { set(cur => ({ outbox: tirar(cur), recusados: [...(cur.recusados || []), item], entregas: cur.entregas.map(q => q.id === item.id ? { ...q, fila: false, naoFoi: true } : q) })); continue }
          set(cur => ({ outbox: (cur.outbox || []).map(q => q.id === item.id ? { ...q, tentativas: q.tentativas + 1 } : q) }))
          break
        }
      }
      rodando.current = false
      if (enviou && aoEnviar) aoEnviar()
    }
    rodar(); const t = setInterval(rodar, 20000)
    return () => clearInterval(t)
  }, [online, (s.outbox || []).length])
}

/* ---------- Avisos no celular ---------- */
let permitido = null
export async function pedirPermissaoAvisos() {
  try {
    if (Capacitor.isNativePlatform()) {
      const { LocalNotifications } = await import('@capacitor/local-notifications')
      const r = await LocalNotifications.requestPermissions(); permitido = r.display === 'granted'; return permitido
    }
    if ('Notification' in window) { permitido = (await Notification.requestPermission()) === 'granted'; return permitido }
  } catch (e) { /* sem suporte */ }
  return false
}
export async function avisarNoCelular(titulo, texto, quando = null) {
  try {
    if (Capacitor.isNativePlatform()) {
      const { LocalNotifications } = await import('@capacitor/local-notifications')
      if (permitido === null) await pedirPermissaoAvisos()
      await LocalNotifications.schedule({ notifications: [{ id: Math.floor(Math.random() * 1e6), title: titulo, body: texto, schedule: quando ? { at: quando } : undefined }] })
      return true
    }
    if ('Notification' in window && Notification.permission === 'granted') { new Notification(titulo, { body: texto }); return true }
  } catch (e) { /* sem suporte */ }
  return false
}

/* ---------- Extrato em PDF ---------- */
export async function gerarExtratoPDF(s, periodo) {
  const { jsPDF } = await import('jspdf')
  const d = new jsPDF({ unit: 'mm', format: 'a4' })
  const verde = [31, 77, 51]
  const { entregas, movimentos, trabalho: trab, bonus, saques: saque } = totaisMes(s, periodo)
  d.setFillColor(...verde); d.rect(0, 0, 210, 34, 'F')
  d.setTextColor(255, 255, 255); d.setFont('helvetica', 'bold'); d.setFontSize(18); d.text('Raízes do Futuro', 16, 16)
  d.setFont('helvetica', 'normal'); d.setFontSize(11); d.text(`Extrato de ${periodo.nome} de ${periodo.ano}`, 16, 25)
  d.setTextColor(20, 35, 26); d.setFontSize(11)
  let y = 48
  const pagina = () => { if (y > 278) { d.addPage(); y = 20 } }
  d.text(`Titular: ${s.familia.nome || 'nome não informado neste celular'}`, 16, y); d.text(CONFIG.DEMO ? `Cadastro: ${s.familia.id} · ${s.familia.comunidade}, Cairu, BA` : `Cadastro: ${s.familia.id}`, 16, y + 6); y += 18
  d.setFont('helvetica', 'bold'); d.text('Resumo', 16, y); d.setFont('helvetica', 'normal'); y += 7
  const linha = (a, b) => { d.text(a, 16, y); d.text(b, 194, y, { align: 'right' }); y += 7 }
  linha('Renda pelo trabalho de coleta (60% das vendas)', brl(trab))
  linha('Bônus do Fundo Infância', brl(bonus))
  linha('Saques no mês', '- ' + brl(saque))
  d.setDrawColor(200); d.line(16, y - 3, 194, y - 3); d.setFont('helvetica', 'bold'); linha('Total recebido no mês', brl(trab + bonus)); d.setFont('helvetica', 'normal'); y += 6
  d.setFont('helvetica', 'bold'); d.text('Entregas validadas', 16, y); d.setFont('helvetica', 'normal'); y += 7
  d.setFontSize(10); d.setTextColor(86, 102, 91); d.text('Data', 16, y); d.text('Material', 36, y); d.text('Peso', 82, y); d.text('Local', 106, y); d.text('Valor', 194, y, { align: 'right' }); y += 6
  d.setTextColor(20, 35, 26)
  entregas.forEach(e => { d.text(e.data, 16, y); d.text(e.material, 36, y); d.text(kg(e.kg), 82, y); d.text(e.local, 106, y); d.text(e.valor == null ? 'validada' : brl(e.valor), 194, y, { align: 'right' }); y += 6; pagina() })
  if (movimentos.length) {
    y += 6; pagina(); d.setFont('helvetica', 'bold'); d.setFontSize(11); d.text('Movimentações', 16, y); d.setFont('helvetica', 'normal'); d.setFontSize(10); y += 7
    movimentos.forEach(m => { d.text(m.detalhe, 16, y); d.text(d.splitTextToSize(m.titulo, 120)[0], 36, y); d.text((m.valor < 0 ? '- ' : '') + brl(m.valor), 194, y, { align: 'right' }); y += 6; pagina() })
  }
  if (y > 235) { d.addPage(); y = 20 }
  y += 8; d.setFontSize(9); d.setTextColor(86, 102, 91)
  d.text(d.splitTextToSize('A renda da coleta é paga pelo trabalho ambiental, sem condições. O bônus do Fundo Infância é adicional e depende de vacinação, matrícula e frequência das crianças. Cada valor tem prova registrada: a entrega validada, a venda do relatório e a divisão automática por contrato.', 178), 16, y)
  y += 18; d.text(`Documento gerado pelo app Raízes Família em ${new Date().toLocaleDateString('pt-BR')}. Protocolo ${novoProtocolo('EXT')}.`, 16, y)
  if (s.demo !== false) { y += 6; d.setTextColor(20, 35, 26); d.text('VERSÃO DE TESTE: valores de exemplo, sem validade como comprovante.', 16, y) }
  const nome = `extrato-${periodo.nome}-${periodo.ano}.pdf`
  const blob = d.output('blob')
  if (Capacitor.isNativePlatform()) {
    const { Filesystem, Directory } = await import('@capacitor/filesystem')
    const { Share } = await import('@capacitor/share')
    const b64 = d.output('datauristring').split(',')[1]
    const r = await Filesystem.writeFile({ path: nome, data: b64, directory: Directory.Cache })
    await Share.share({ title: 'Extrato Raízes do Futuro', url: r.uri, dialogTitle: 'Enviar ou salvar o extrato' })
  } else {
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(url), 4000)
  }
  return nome
}
