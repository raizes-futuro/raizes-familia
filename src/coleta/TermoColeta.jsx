import { useState } from 'react'
import Icon from '../components/Icon.jsx'
import { falar } from '../lib/core.js'
import { ABERTURA_TERMO, CONTATO_TERMO, ITENS_TERMO, TEXTO_TERMO_COLETOR } from './termo.js'

/* O termo de quem coleta, antes da primeira coleta com o envio de fotos ligado. */
export default function TermoColeta({ aoAceitar, agente = false }) {
  const [lido, setLido] = useState(false)
  const [salvando, setSalvando] = useState(false)
  return (
    <>
      <div className="card">
        <b>Autorização para as fotos</b>
        <p className="lead" style={{ marginTop: 8 }}>{ABERTURA_TERMO}</p>
        {/* O texto rola dentro da caixa: assim o "Li e autorizo" fica sempre à vista, em qualquer tela. */}
        <div tabIndex={0} aria-label="Texto da autorização" style={{ maxHeight: '34vh', overflowY: 'auto', margin: '10px 0 0', padding: '2px 10px 2px 0', borderTop: '1px solid var(--line, #dfe5dd)', borderBottom: '1px solid var(--line, #dfe5dd)' }}>
          <p style={{ margin: '10px 0 6px', fontWeight: 600 }}>Sei que:</p>
          <ul style={{ margin: 0, paddingLeft: 18 }}>{ITENS_TERMO.map(i => <li key={i} style={{ margin: '6px 0' }}>{i}</li>)}</ul>
          <p className="c-muted" style={{ fontSize: 'calc(13px * var(--z))', margin: '12px 0 10px' }}>{CONTATO_TERMO}</p>
        </div>
        <p className="c-muted" style={{ fontSize: 'calc(12.5px * var(--z))', margin: '6px 0 0' }}>Role a caixa para ler tudo, ou toque em Ouvir.</p>
        <button className="speak" onClick={() => falar(TEXTO_TERMO_COLETOR.replace(/·/g, ''))}><Icon n="sound" size={18} />Ouvir em voz alta</button>
      </div>
      <button className={'opt' + (lido ? ' on' : '')} onClick={() => setLido(!lido)} aria-pressed={lido}><span className="radio" />Li (ou ouvi) e entendi</button>
      <button className="cta" disabled={!lido || salvando} onClick={async () => { setSalvando(true); try { await aoAceitar() } finally { setSalvando(false) } }}>Li e autorizo</button>
      <p className="c-muted" style={{ fontSize: 'calc(12.5px * var(--z))', marginTop: 8 }}>{agente ? 'Para retirar a autorização, fale com a coordenação.' : 'Você pode retirar a autorização quando quiser, em Ajuda → Meus dados e autorizações.'}</p>
    </>
  )
}
