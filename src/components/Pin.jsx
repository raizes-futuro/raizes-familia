import { useState } from 'react'
import Icon from './Icon.jsx'
import { vibrar } from '../lib/core.js'

/* Teclado de PIN com 4 dígitos. onDone recebe o PIN; se devolver false, mostra "PIN errado" e limpa;
   se devolver um texto, mostra esse texto (ex.: PIN fácil demais). */
export default function Pin({ onDone, label = 'Digite seu PIN de 4 números' }) {
  const [v, setV] = useState('')
  const [err, setErr] = useState(false)
  const press = k => {
    vibrar()
    if (k === 'del') { setV(v.slice(0, -1)); return }
    if (v.length >= 4) return
    const nv = v + k; setV(nv); setErr(false)
    if (nv.length === 4) setTimeout(() => { const r = onDone(nv); if (r === false || typeof r === 'string') { setErr(r || true); setV('') } }, 180)
  }
  return (
    <div>
      <p className="lead center" style={{ marginTop: 18 }}>{err === true ? 'PIN errado. Tente de novo.' : err || label}</p>
      <div className={'pin' + (err ? ' err' : '')} aria-label={`${v.length} de 4 números digitados`}>
        {[0, 1, 2, 3].map(i => <i key={i} className={i < v.length ? 'f' : ''} />)}
      </div>
      <div className="keys">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((k, i) => k === '' ? <span key={i} /> :
          <button key={i} onClick={() => press(k)} aria-label={k === 'del' ? 'Apagar' : k}>{k === 'del' ? <Icon n="back" size={22} /> : k}</button>)}
      </div>
    </div>
  )
}
