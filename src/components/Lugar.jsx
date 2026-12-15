import Icon from './Icon.jsx'
import { CONFIG } from '../config.js'

const PONTOS = ['Praia da Cueira', 'Tassimirim', 'Moreré', 'Boca da Barra', 'Bainema', 'Ponto de coleta da vila']
/* Os mesmos nomes do painel. */
export const MATERIAIS = CONFIG.DEMO ? ['PET', 'Alumínio', 'Vidro', 'Misto', 'Rejeito de praia'] : ['Plástico PET', 'Plástico misto', 'Vidro', 'Alumínio', 'Papel/Papelão', 'Rejeito de praia']

/* Onde foi a coleta. Pode ser qualquer lugar do Brasil: a pessoa escreve, ou toca num lugar que já usou. */
export default function Lugar({ value, onChange, usados = [] }) {
  const atalhos = CONFIG.DEMO ? PONTOS : [...new Set(usados.filter(Boolean))].slice(0, 6)
  return (
    <>
      {atalhos.length > 0 && <div className="chipsl">{atalhos.map(l => <button key={l} className={'chip' + (value === l ? ' on' : '')} onClick={() => onChange(l)} aria-pressed={value === l}><Icon n="pin" size={14} /> {l}</button>)}</div>}
      <input className="in" style={{ marginTop: atalhos.length ? 10 : 0 }} maxLength={120} value={atalhos.includes(value) ? '' : value} onChange={e => onChange(e.target.value)} placeholder={atalhos.length ? 'Outro lugar e cidade' : 'Praia, rua ou bairro, e cidade'} aria-label="Lugar da coleta" />
    </>
  )
}
