import { useState } from 'react'
import Icon from '../components/Icon.jsx'
import { falar } from '../lib/core.js'
import { ABERTURA_TERMO, CONTATO_TERMO, ITENS_TERMO, TEXTO_TERMO_COLETOR } from './termo.js'

/* O termo de quem coleta, antes da primeira coleta com o envio de fotos ligado. */
export default function TermoColeta({ aoAceitar }) {
  const [lido, setLido] = useState(false)
  const [salvando, setSalvando] = useState(false)
  return (
    <>
      <div className="card">
        <b>Autorização para as fotos</b>
        <p className="lead" style={{ marginTop: 8 }}>{ABERTURA_TERMO}</p>
        <p style={{ margin: '10px 0 6px', fontWeight: 600 }}>Sei que:</p>
        <ul style={{ margin: 0, paddingLeft: 18 }}>{ITENS_TERMO.map(i => <li key={i} style={{ margin: '6px 0' }}>{i}</li>)}</ul>
        <p className="c-muted" style={{ fontSize: 'calc(13px * var(--z))', marginTop: 12 }}>{CONTATO_TERMO}</p>
        <button className="speak" onClick={() => falar(TEXTO_TERMO_COLETOR.replace(/·/g, ''))}><Icon n="sound" size={18} />Ouvir em voz alta</button>
      </div>
      <button className={'opt' + (lido ? ' on' : '')} onClick={() => setLido(!lido)} aria-pressed={lido}><span className="radio" />Li (ou ouvi) e entendi</button>
      <button className="cta" disabled={!lido || salvando} onClick={async () => { setSalvando(true); try { await aoAceitar() } finally { setSalvando(false) } }}>Li e autorizo</button>
      <p className="c-muted" style={{ fontSize: 'calc(12.5px * var(--z))', marginTop: 8 }}>Você pode retirar a autorização quando quiser, em Ajuda → Meus dados e autorizações.</p>
    </>
  )
}
