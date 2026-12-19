import { useRef, useState } from 'react'
import Icon from './Icon.jsx'
import { lerFoto, impressao } from '../lib/core.js'

/* Botões "Tirar foto" e "Escolher da galeria". Funciona no navegador e no app Android (câmera nativa). */
export default function FotoInput({ value, onChange, rotulo = 'Foto da sacola' }) {
  const cam = useRef(null), gal = useRef(null)
  const [busy, setBusy] = useState(false)
  const pick = async ev => {
    const f = ev.target.files && ev.target.files[0]; ev.target.value = ''
    if (!f) return
    setBusy(true)
    try { const data = await lerFoto(f); const hash = await impressao(data); onChange({ data, hash, arquivo: f }) } catch (e) { onChange(null) }
    setBusy(false)
  }
  return (
    <div>
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
      {/* Tipos explícitos, e não image/*: assim o Android abre a galeria de fotos, e não a câmera. */}
      <input ref={gal} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" hidden onChange={pick} />
      {value ? (
        <div className="fotoprev">
          <img src={value.data} alt={rotulo} />
          <span className="fotohash"><Icon n="shield" size={14} />Prova {value.hash}</span>
          <button className="fotox" onClick={() => onChange(null)} aria-label="Tirar outra foto"><Icon n="close" size={16} /></button>
        </div>
      ) : null}
      {value ? (
        <div className="fotobtns" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 10 }}>
          <button className="chip" onClick={() => cam.current.click()} disabled={busy}><Icon n="camera" size={16} /> Tirar outra</button>
          <button className="chip" onClick={() => gal.current.click()} disabled={busy}><Icon n="image" size={16} /> Escolher da galeria</button>
        </div>
      ) : (
        <div className="fotobtns">
          <button className="fotobig" onClick={() => cam.current.click()} disabled={busy}><Icon n="camera" size={30} /><b>{busy ? 'Preparando a foto...' : 'Tirar foto'}</b><small>{rotulo}</small></button>
          <button className="chip" onClick={() => gal.current.click()} disabled={busy}><Icon n="image" size={16} /> Escolher da galeria</button>
        </div>
      )}
    </div>
  )
}
