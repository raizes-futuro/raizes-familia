import { useEffect, useRef } from 'react'
import { Capacitor } from '@capacitor/core'
import { enviar, novoProtocolo } from './api.js'
import { brl, kg } from './core.js'

/* ---------- Fila offline ---------- */
export function enfileirar(s, tipo, payload, prefixo = 'ENV') {
  const item = { id: tipo.slice(0, 3) + Date.now(), tipo, payload, familiaId: s.familiaId || s.familia?.id || null, criado: new Date().toISOString(), tentativas: 0, protocolo: novoProtocolo(prefixo) }
  return { item, outbox: [...(s.outbox || []), item] }
}
/* Envia o que está na fila sempre que houver internet. Tenta de novo a cada 20 s em caso de falha. */
export function useSync(s, set, online) {
  const rodando = useRef(false)
  const ref = useRef(s); ref.current = s
  useEffect(() => {
    let t
    const rodar = async () => {
      if (rodando.current || !navigator.onLine) return
      const fila = ref.current.outbox || []
      if (!fila.length) return
      rodando.current = true
      for (const item of fila) {
        try {
          await enviar(item)
          const cur = ref.current
          set({
            outbox: (cur.outbox || []).filter(x => x.id !== item.id),
            entregas: cur.entregas.map(e => e.id === item.id ? { ...e, fila: false } : e)
          })
        } catch (e) {
          const cur = ref.current
          set({ outbox: (cur.outbox || []).map(x => x.id === item.id ? { ...x, tentativas: x.tentativas + 1 } : x) })
          break
        }
      }
      rodando.current = false
    }
    rodar(); t = setInterval(rodar, 20000)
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
export async function gerarExtratoPDF(s, mesNum, mesNome) {
  const { jsPDF } = await import('jspdf')
  const d = new jsPDF({ unit: 'mm', format: 'a4' })
  const verde = [46, 90, 62]
  const entregas = s.entregas.filter(e => e.mes === mesNum && e.status === 'validada')
  const trab = entregas.reduce((a, e) => a + e.valor, 0), bonus = (s.bonusMes || {})[mesNum] || 0, saque = (s.saquesMes || {})[mesNum] || 0
  d.setFillColor(...verde); d.rect(0, 0, 210, 34, 'F')
  d.setTextColor(255, 255, 255); d.setFont('helvetica', 'bold'); d.setFontSize(18); d.text('Raízes do Futuro', 16, 16)
  d.setFont('helvetica', 'normal'); d.setFontSize(11); d.text(`Extrato de ${mesNome} de 2026`, 16, 25)
  d.setTextColor(21, 36, 29); d.setFontSize(11)
  let y = 48
  d.text(`Titular: ${s.familia.nome}`, 16, y); d.text(`Cadastro: ${s.familia.id} · ${s.familia.comunidade}, Boipeba, Cairu, BA`, 16, y + 6); y += 18
  d.setFont('helvetica', 'bold'); d.text('Resumo', 16, y); d.setFont('helvetica', 'normal'); y += 7
  const linha = (a, b) => { d.text(a, 16, y); d.text(b, 194, y, { align: 'right' }); y += 7 }
  linha('Renda pelo trabalho de coleta (60% das vendas)', brl(trab))
  linha('Bônus do Fundo Infância', brl(bonus))
  linha('Saques no mês', '- ' + brl(saque))
  d.setDrawColor(200); d.line(16, y - 3, 194, y - 3); d.setFont('helvetica', 'bold'); linha('Total recebido no mês', brl(trab + bonus)); d.setFont('helvetica', 'normal'); y += 6
  d.setFont('helvetica', 'bold'); d.text('Entregas validadas', 16, y); d.setFont('helvetica', 'normal'); y += 7
  d.setFontSize(10); d.setTextColor(108, 119, 111); d.text('Data', 16, y); d.text('Material', 36, y); d.text('Peso', 82, y); d.text('Local', 106, y); d.text('Valor', 194, y, { align: 'right' }); y += 6
  d.setTextColor(21, 36, 29)
  entregas.forEach(e => { d.text(e.data, 16, y); d.text(e.material, 36, y); d.text(kg(e.kg), 82, y); d.text(e.local, 106, y); d.text(brl(e.valor), 194, y, { align: 'right' }); y += 6 })
  y += 8; d.setFontSize(9); d.setTextColor(108, 119, 111)
  d.text(d.splitTextToSize('A renda da coleta é paga pelo trabalho ambiental, sem condições. O bônus do Fundo Infância é adicional e depende de vacinação, matrícula e frequência das crianças. Cada valor tem prova registrada: a entrega validada, a venda do relatório e a divisão automática por contrato.', 178), 16, y)
  y += 18; d.text(`Documento gerado pelo app Raízes Família em ${new Date().toLocaleDateString('pt-BR')}. Protocolo ${novoProtocolo('EXT')}.`, 16, y)
  if (s.demo !== false) { y += 6; d.setTextColor(168, 102, 26); d.text('VERSÃO DE TESTE: valores de exemplo, sem validade como comprovante.', 16, y) }
  const nome = `extrato-${mesNome}-2026.pdf`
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
