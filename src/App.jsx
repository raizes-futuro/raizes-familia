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
import { avisarNoCelular, useSync } from './lib/extras.js'
import { atualizarRevisoes, carregarEquipe, carregarFamilia, sairDaConta } from './lib/api.js'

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

  const set = useCallback(p => setS(prev => { const n = { ...prev, ...(typeof p === 'function' ? p(prev) : p) }; saveState(n); return n }), [])
  const toast = t => { setMsg(t); clearTimeout(toast.t); toast.t = setTimeout(() => setMsg(null), 3600) }
  const go = t => { setTab(t); setView(null); setSheet(null); bodyRef.current && (bodyRef.current.scrollTop = 0) }
  const open = v => { setView(v); setSheet(null); bodyRef.current && (bodyRef.current.scrollTop = 0) }
  const sair = async () => {
    if ((s.outbox || []).length && !confirm('Há envios que ainda não chegaram ao servidor. Se você sair agora, eles se perdem. Sair mesmo assim?')) return
    resetState(); await sairDaConta(); location.reload()
  }

  useEffect(() => { document.documentElement.style.setProperty('--z', s.letra || 1) }, [s.letra])

  /* Ligado ao banco: busca os dados ao abrir, ao voltar para o app, depois de cada envio e a cada 2 minutos. */
  const atual = useRef(s); atual.current = s
  const buscando = useRef(false)
  const buscar = useCallback(async () => {
    const c = atual.current
    if (!backendAtivo() || !c.onboarded || buscando.current || !navigator.onLine) return
    buscando.current = true
    try {
      if (c.papel === 'agente') { const d = await carregarEquipe(c); set(cur => ({ agenteDados: { ...d.agenteDados, apelidos: cur.agenteDados.apelidos, registradas: cur.agenteDados.registradas, codigos: cur.agenteDados.codigos }, falhaLeitura: false, sincronizadoEm: new Date().toISOString() })) }
      else {
        const d = await carregarFamilia(atual.current)
        const antes = new Map(c.entregas.map(e => [e.id, e.status]))
        const novas = d.entregas.filter(e => e.status === 'validada' && antes.get(e.id) === 'conferindo')
        const chegou = new Set(d.entregas.map(e => e.idLocal))
        /* o que ainda está na fila continua na tela */
        set(cur => ({ ...d, entregas: [...cur.entregas.filter(e => e.fila && !chegou.has(e.id)), ...d.entregas], familia: { ...cur.familia, id: d.familia?.id || cur.familia.id, criancas: d.familia?.criancas ?? cur.familia.criancas }, falhaLeitura: false, sincronizadoEm: new Date().toISOString() }))
        if (novas.length && c.canais.app) avisarNoCelular('Entrega validada', novas.length === 1 ? `${novas[0].kg} kg de ${novas[0].material} conferidos pela equipe.` : `${novas.length} entregas foram conferidas pela equipe.`)
        if (c.contestacoes.length) { const l = await atualizarRevisoes(c.contestacoes); set(cur => ({ contestacoes: cur.contestacoes.map(r => l.find(n => n.id === r.id && n.status === 'decidida') || r) })) }
      }
    } catch (e) { set({ falhaLeitura: true }) } finally { buscando.current = false }
  }, [set])
  useEffect(() => {
    buscar()
    const ver = () => document.visibilityState === 'visible' && buscar()
    document.addEventListener('visibilitychange', ver); const t = setInterval(buscar, 120000)
    return () => { document.removeEventListener('visibilitychange', ver); clearInterval(t) }
  }, [s.onboarded, s.papel, online, buscar])
  useSync(s, set, online, buscar)
  const hora = s.sincronizadoEm && new Date(s.sincronizadoEm).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  const estado = !online ? 'Sem internet: mostrando o último saldo salvo' : CONFIG.DEMO ? 'Atualizado agora' : s.falhaLeitura ? `Não conseguimos atualizar. ${hora ? 'Dados de ' + hora : 'Se continuar, saia e entre de novo com um código'}` : hora ? `Atualizado em ${hora}` : 'Buscando seus dados...'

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
        <h1 className="center" style={{ fontSize: 'calc(26px * var(--z))' }}>Olá, {s.papel === 'agente' ? (CONFIG.DEMO ? CONFIG.agente.nome : 'equipe') : s.familia.apelido || 'tudo bem?'}</h1>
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
        {!V && <div className={'net' + (online && !s.falhaLeitura ? '' : ' off')}><Icon n={online ? 'wifi' : 'wifioff'} size={14} />{estado}</div>}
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
