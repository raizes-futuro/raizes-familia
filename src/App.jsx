import logo from './assets/icon.svg'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import Icon from './components/Icon.jsx'
import Pin from './components/Pin.jsx'
import Onboarding from './screens/Onboarding.jsx'
import { CONFIG, backendAtivo } from './config.js'
import { Home, Entregas, Filhos, Ajuda } from './screens/Tabs.jsx'
import { Saque, EntregaSheet, Avisos, Privacidade, Porque, Agente, NovaEntrega } from './screens/Overlays.jsx'
import { Agenda, MinhaFamilia, Extrato, Revisoes, Ouvidoria, Pesquisa, Canais, TrocarPin } from './screens/Mais.jsx'
import AgenteApp from './screens/Agente.jsx'
import { loadState, saveState, resetState, useOnline } from './lib/core.js'
import { useSync } from './lib/extras.js'
import { carregarDoServidor } from './lib/api.js'

export default function App() {
  const [s, setS] = useState(loadState)
  const [tab, setTab] = useState('home')
  const [view, setView] = useState(null)   // tela cheia por cima das abas
  const [sheet, setSheet] = useState(null) // folha inferior
  const [locked, setLocked] = useState(() => !!loadState().pin)
  const [msg, setMsg] = useState(null)
  const bodyRef = useRef(null)
  const online = useOnline()
  const [esqueci, setEsqueci] = useState(false)

  const set = useCallback(p => setS(prev => { const n = { ...prev, ...p }; saveState(n); return n }), [])
  const toast = t => { setMsg(t); clearTimeout(toast.t); toast.t = setTimeout(() => setMsg(null), 3600) }
  const go = t => { setTab(t); setView(null); setSheet(null); bodyRef.current && (bodyRef.current.scrollTop = 0) }
  const open = v => { setView(v); setSheet(null); bodyRef.current && (bodyRef.current.scrollTop = 0) }
  const sair = () => { resetState(); location.reload() }

  useEffect(() => { document.documentElement.style.setProperty('--z', s.letra || 1) }, [s.letra])
  useSync(s, set, online)

  /* Com o backend ligado, troca os dados de exemplo pelos dados reais da família (tabelas do painel). */
  useEffect(() => {
    if (!backendAtivo() || s.papel !== 'familia' || !online) return
    if (!s.familiaId) { set({ semAcesso: true }); return } // login ainda não ligado a uma família: primeira entrada é com a agente
    carregarDoServidor().then(d => d && set({ ...d, familia: { ...s.familia, ...d.familia }, sincronizadoEm: new Date().toISOString() })).catch(() => {})
  }, [s.familiaId, online])

  /* Botão voltar do Android: fecha folha, depois tela, depois volta ao Início, depois minimiza. */
  const stateRef = useRef({}); stateRef.current = { sheet, view, tab }
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    let h
    import('@capacitor/app').then(({ App: CapApp }) => {
      h = CapApp.addListener('backButton', () => {
        const st = stateRef.current
        if (st.sheet) setSheet(null)
        else if (st.view) setView(null)
        else if (st.tab !== 'home') setTab('home')
        else CapApp.minimizeApp()
      })
      CapApp.addListener('pause', () => { if (loadState().pin) setLocked(true) })
    })
    return () => { h && h.then(x => x.remove()) }
  }, [])

  if (!s.onboarded) return <div className="app"><Onboarding s={s} set={set} /></div>

  if (locked && esqueci) return <div className="app"><main className="body"><TrocarPin set={set} toast={toast} close={() => { setEsqueci(false) }} /></main>{msg && <div className="toast"><Icon n="check" size={18} />{msg}</div>}</div>

  if (locked) return (
    <div className="app"><div className="onb">
      <div className="hero" style={{ justifyContent: 'flex-start', paddingTop: 30 }}>
        <img className="logo" src={logo} alt="" style={{ width: 60, height: 60, margin: '0 auto' }} />
        <h1 className="center" style={{ fontSize: 'calc(26px * var(--z))' }}>Olá, {s.papel === 'agente' ? CONFIG.agente.nome : s.familia.apelido}</h1>
        <Pin label="Digite seu PIN para entrar" onDone={v => { if (v !== s.pin) return false; setLocked(false) }} />
      </div>
      <button className="why" style={{ alignSelf: 'center' }} onClick={() => setEsqueci(true)}>Esqueci meu PIN</button>
      {msg && <div className="toast"><Icon n="info" size={18} />{msg}</div>}
    </div></div>
  )

  const props = { s, set, go, open, toast, sheet: setSheet, sair, close: () => setView(null), online }
  if (s.papel === 'agente') return <AgenteApp {...props} msg={msg} />

  const V = { saque: Saque, avisos: Avisos, privacidade: Privacidade, porque: Porque, agente: Agente, nova: NovaEntrega, familia: MinhaFamilia, extrato: Extrato, revisoes: Revisoes, ouvidoria: Ouvidoria, pesquisa: Pesquisa, canais: Canais, trocarpin: TrocarPin }[view]
  const tabs = [['home', 'Início', 'home'], ['entregas', 'Entregas', 'bag'], ['filhos', 'Filhos', 'kids'], ['agenda', 'Agenda', 'clock'], ['ajuda', 'Ajuda', 'help']]

  return (
    <div className="app">
      <main className="body" ref={bodyRef}>
        {V ? <V {...props} /> :
          tab === 'home' ? <Home {...props} /> :
          tab === 'entregas' ? <Entregas {...props} /> :
          tab === 'filhos' ? <Filhos {...props} /> :
          tab === 'agenda' ? <Agenda {...props} /> : <Ajuda {...props} />}
        {!V && <div className={'net' + (online ? '' : ' off')}><Icon n={online ? 'wifi' : 'wifioff'} size={14} />{online ? 'Atualizado agora' : 'Sem internet: mostrando o último saldo salvo'}</div>}
      </main>
      {!['saque', 'nova', 'ouvidoria', 'pesquisa', 'trocarpin'].includes(view) && (
        <nav className="tabs five" aria-label="Menu">
          {tabs.map(([k, l, i]) => <button key={k} className={!view && tab === k ? 'on' : ''} onClick={() => go(k)} aria-current={!view && tab === k ? 'page' : undefined}><Icon n={i} size={22} />{l}</button>)}
        </nav>
      )}
      {sheet && <>
        <div className="shade" onClick={() => setSheet(null)} />
        <div className="sheet" role="dialog" aria-modal="true">{sheet.t === 'entrega' && <EntregaSheet {...props} id={sheet.id} close={() => setSheet(null)} />}</div>
      </>}
      {msg && <div className="toast" role="status"><Icon n="check" size={18} />{msg}</div>}
    </div>
  )
}
