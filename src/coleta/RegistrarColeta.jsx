import { useEffect, useRef, useState } from 'react'
import Icon from '../components/Icon.jsx'
import FotoInput from '../components/FotoInput.jsx'
import Lugar from '../components/Lugar.jsx'
import { useOnline } from '../lib/core.js'
import { MATERIAIS_IA, analisarFoto, buscarLocal, estadoIA, montarColeta, prepararColeta } from './coleta.js'
import { fotosLigadas } from '../lib/api.js'
import { enfileirar } from '../lib/extras.js'
import { TERMO_LIBERADO, aceiteVale, novoAceite } from './termo.js'
import TermoColeta from './TermoColeta.jsx'

const pct = v => Math.round(v * 100) + '%'

/*
 * Registrar coleta: foto, IA, material, peso e local. A mesma tela para a família
 * (coleta dela) e para a equipe (coleta de uma família escolhida antes, em `antes`).
 * `aoTerminar` recebe a coleta assinada e o que a tela mostrou, e põe na fila.
 */
export default function RegistrarColeta({ s, set, passoInicial = 1, antes = null, pronto: prontoFora = true, familia, usados = [], aoTerminar, rotuloBotao = 'Enviar para conferência' }) {
  const online = useOnline()
  const [foto, setFoto] = useState(null)
  const [analise, setAnalise] = useState(null)
  const [analisando, setAnalisando] = useState(false)
  const [material, setMaterial] = useState('')
  const [peso, setPeso] = useState('')
  const [lugar, setLugar] = useState('')
  const [gps, setGps] = useState('buscando') // 'buscando' | null | { posicao, texto }
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const vez = useRef(0)
  const [ligadas, setLigadas] = useState(null) // o envio de fotos para a coordenação está ligado?
  useEffect(() => { fotosLigadas().then(setLigadas) }, [])
  /* Com o envio ligado e o termo liberado, a foto faz parte do registro: sem a autorização, não há coleta. */
  const exigeTermo = ligadas === true && TERMO_LIBERADO
  const comFoto = exigeTermo && aceiteVale(s.aceiteTermo)

  useEffect(() => {
    prepararColeta().catch(() => setErro('Este celular não conseguiu abrir o espaço de guardar coletas. Feche e abra o app de novo.'))
    let vivo = true
    buscarLocal().then(g => vivo && setGps(g)).catch(() => vivo && setGps(null))
    return () => { vivo = false }
  }, [])

  const trocarFoto = async f => {
    setFoto(f); setAnalise(null); setErro('')
    if (!f?.arquivo) return
    const minha = ++vez.current
    setAnalisando(true)
    try {
      const a = await analisarFoto(f.arquivo)
      if (minha !== vez.current) return
      setAnalise(a)
      if (a.sugestao) setMaterial(a.sugestao.classe)
    } catch (e) {
      if (minha === vez.current) setAnalise({ pHash: null, ocupacao: null, sugestao: null, falhou: true })
    } finally { if (minha === vez.current) setAnalisando(false) }
  }

  const p = parseFloat(String(peso).replace(',', '.')) || 0
  const step = d => setPeso(String(Math.max(0, +(p + d).toFixed(1))).replace('.', ','))
  const local = lugar.trim() || (gps && gps !== 'buscando' ? gps.texto : '')
  const pronto = prontoFora && foto?.arquivo && analise?.pHash && material && p > 0 && p <= 500 && local.length > 1 && !salvando
  /* O botão travado diz o que falta, na ordem da tela. */
  const falta = !prontoFora ? 'Escolha a família' : !foto?.arquivo ? 'Tire a foto' : !analise?.pHash ? 'Lendo a foto...' : !material ? 'Escolha o material'
    : !(p > 0) ? 'Informe o peso' : p > 500 ? 'Peso acima de 500 kg' : local.length <= 1 ? 'Diga onde foi a coleta' : 'Complete os passos'
  const n = i => passoInicial + i
  const sug = analise?.sugestao
  const ia = estadoIA()
  const segunda = sug?.todas?.[1]

  const enviar = async () => {
    setSalvando(true); setErro('')
    try {
      const posicao = gps && gps !== 'buscando' ? gps.posicao : null
      const coleta = await montarColeta({ arquivo: foto.arquivo, analise, material, pesoKg: p, posicao, codigoFamilia: familia?.codigo, familiaId: familia?.id })
      const nome = MATERIAIS_IA.find(m => m.classe === material)?.rotulo || material
      aoTerminar({ coleta, material, nome, kg: p, local, foto, comFoto })
    } catch (e) {
      setErro('Não deu para guardar a coleta neste celular. Tente de novo.')
    } finally { setSalvando(false) }
  }

  if (exigeTermo && !comFoto) return <TermoColeta agente={s.papel === 'agente'} aoAceitar={async () => {
    const a = await novoAceite()
    set(cur => ({ aceiteTermo: a, outbox: enfileirar(cur, 'aceite', a, 'ACE').outbox }))
  }} />

  return (
    <>
      {antes}
      <span className="lbl">{n(0)}. Foto do material</span>
      <FotoInput value={foto} onChange={trocarFoto} rotulo="Mostre o material inteiro, de perto" />
      {foto && analise?.falhou && <div className="box red">Não deu para ler esta foto. Tire outra.</div>}

      <span className="lbl">{n(1)}. Material</span>
      {foto && (analisando
        ? <div className="box nota"><Icon n="clock" size={16} /> A IA está olhando a foto...</div>
        : sug && sug.confiavel
          ? <div className="box green">A IA acha que é <b>{sug.todas[0].rotulo}</b> ({pct(sug.confianca)} de certeza). Confira e troque se estiver errado.</div>
          : sug
            ? <div className="box aviso">A IA ficou em dúvida{segunda ? <> entre <b>{sug.todas[0].rotulo}</b> e <b>{segunda.rotulo}</b></> : ''}. Escolha o material certo.</div>
            : analise && <div className="box nota">{ia.estado === 'indisponivel' ? 'A IA não está disponível neste celular. Escolha o material.' : 'Escolha o material.'}</div>)}
      <div className="chipsl">
        {MATERIAIS_IA.map(m => (
          <button key={m.classe} className={'chip' + (material === m.classe ? ' on' : '')} onClick={() => setMaterial(m.classe)} aria-pressed={material === m.classe}>
            {m.rotulo}{m.exemplo && <small style={{ opacity: .75 }}>&nbsp;· {m.exemplo}</small>}
          </button>
        ))}
      </div>

      <span className="lbl">{n(2)}. Peso na balança (kg)</span>
      <div className="numin"><button onClick={() => step(-0.5)} aria-label="Menos meio quilo">−</button><input inputMode="decimal" value={peso} onChange={e => setPeso(e.target.value.replace(/[^0-9,.]/g, ''))} placeholder="0,0" aria-label="Peso em quilos" /><button onClick={() => step(0.5)} aria-label="Mais meio quilo">+</button></div>
      {p > 500 && <div className="box red">O máximo por coleta é 500 kg.</div>}

      <span className="lbl">{n(3)}. Onde foi a coleta</span>
      {gps === 'buscando' && <p className="c-muted" style={{ fontSize: 'calc(13px * var(--z))' }}><Icon n="pin" size={14} /> Procurando sua localização...</p>}
      {gps && gps !== 'buscando' && <div className="box nota"><Icon n="pin" size={16} /> Pelo GPS: <b>{gps.texto}</b>. Se quiser, escreva o ponto exato abaixo.</div>}
      {gps === null && <p className="c-muted" style={{ fontSize: 'calc(13px * var(--z))' }}>Sem GPS. Escreva onde foi a coleta.</p>}
      <Lugar value={lugar} onChange={setLugar} usados={usados} />

      {!online && <div className="box aviso">Sem internet agora. Pode registrar: a coleta fica guardada e vai sozinha quando o sinal voltar.</div>}
      {erro && <div className="box red">{erro}</div>}
      <button className="cta" disabled={!pronto} onClick={enviar}>{salvando ? 'Guardando...' : pronto ? rotuloBotao : falta}</button>
      <p className="c-muted" style={{ fontSize: 'calc(12.5px * var(--z))', marginTop: 8 }}>{comFoto ? 'Uma cópia da foto vai para a coordenação, para conferir a coleta e ensinar o app. A coordenação confere a coleta antes de ela contar.' : 'A foto fica no celular. A coordenação confere a coleta antes de ela contar.'}</p>
    </>
  )
}
