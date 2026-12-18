/* Contas do mês. No teste vêm das entregas de exemplo; ligado ao banco, vêm do extrato. */
import { CONFIG } from '../config.js'

const NOMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
/* Este mês e o anterior, mais novo primeiro. */
export function meses(hoje = new Date()) {
  if (CONFIG.DEMO) return [{ mes: 9, ano: 2026, nome: 'setembro' }, { mes: 8, ano: 2026, nome: 'agosto' }]
  return [0, 1].map(n => { const d = new Date(hoje.getFullYear(), hoje.getMonth() - n, 1); return { mes: d.getMonth() + 1, ano: d.getFullYear(), nome: NOMES[d.getMonth()] } })
}
const soma = (l, f) => +l.reduce((a, x) => a + f(x), 0).toFixed(2)
export function totaisMes(s, { mes, ano }) {
  const doMes = x => x.mes === mes && (CONFIG.DEMO || x.ano === ano)
  const entregas = s.entregas.filter(e => doMes(e) && e.status === 'validada')
  const kg = soma(entregas, e => e.kg)
  if (CONFIG.DEMO) return { entregas, kg, trabalho: soma(entregas, e => e.valor), bonus: s.bonusMes?.[mes] || 0, saques: s.saquesMes?.[mes] || 0, movimentos: [] }
  const movimentos = s.movimentos.filter(doMes)
  const de = t => soma(movimentos.filter(m => m.tipo === t), m => Math.abs(m.valor))
  return { entregas, kg, trabalho: de('entrega'), bonus: de('bonus'), saques: de('saque'), movimentos }
}
export const resumo = s => {
  const t = totaisMes(s, meses()[0])
  return { coleta: t.trabalho, bonus: t.bonus, kgMes: t.kg, guardado: CONFIG.DEMO ? s.filhos.reduce((a, f) => a + f.reservado, 0) : s.bonusGuardado || 0 }
}
/* O painel marca a condição em cinco passos; para a família importam três. */
export const situacao = status =>
  ['liberada', 'validada-aguardando', 'aguardando-assinaturas'].includes(status) ? 'ok' : status === 'comprovada' ? 'conferindo' : 'pendente'
