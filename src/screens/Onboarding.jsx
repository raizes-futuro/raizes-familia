import logo from '../assets/icon.svg'
import { useState } from 'react'
import Icon from '../components/Icon.jsx'
import Pin from '../components/Pin.jsx'
import { CONFIG } from '../config.js'
import { falar } from '../lib/core.js'
import { pedirCodigoSMS, confirmarCodigoSMS, entrarComCodigoAgente, entrarEquipe } from '../lib/api.js'

export default function Onboarding({ s, set }) {
  const [step, setStep] = useState(0)
  const [tel, setTel] = useState('')
  const [cod, setCod] = useState('')
  const [codErr, setCodErr] = useState(false)
  const [aceito, setAceito] = useState(false)
  const [pin1, setPin1] = useState('')
  const [naoBateu, setNaoBateu] = useState(false)
  const [fala, setFala] = useState(false)
  const [metodo, setMetodo] = useState(CONFIG.SMS_LOGIN ? 'sms' : 'agente')
  const [enviado, setEnviado] = useState(false)
  const [busy, setBusy] = useState(false)
  const [equipe, setEquipe] = useState(false)
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const minimo = CONFIG.DEMO ? 4 : 6
  const ouvir = async t => { setFala(true); await falar(t); setFala(false) }
  const Steps = () => <div className="steps">{[1, 2, 3, 4].map(i => <i key={i} className={i <= step ? 'on' : ''} />)}</div>
  const Back = () => <button className="bk" onClick={() => setStep(step - 1)}><Icon n="back" size={18} />Voltar</button>

  if (step === 0) {
    const t = 'Bem-vinda ao Raízes Família. Aqui você acompanha o dinheiro das suas entregas, o bônus dos seus filhos e fala com a agente do Raízes do Futuro.'
    return (
      <div className="onb">
        {CONFIG.DEMO && <span className="demo" style={{ alignSelf: 'flex-start' }}><Icon n="info" size={14} />Versão de teste com valores de exemplo</span>}
        <div className="hero">
          <img className="logo" src={logo} alt="" />
          <h1>Seu trabalho cuida da ilha. A ilha cuida dos seus filhos.</h1>
          <p>{t.replace('Bem-vinda ao Raízes Família. ', '')}</p>
          <button className={'speak' + (fala ? ' speaking' : '')} onClick={() => ouvir(t)}><Icon n="sound" size={18} />Ouvir</button>
        </div>
        <button className="cta" onClick={() => setStep(1)}>Começar</button>
      </div>
    )
  }
  if (step === 1) {
    const valido = tel.replace(/\D/g, '').length >= 10
    const entrar = async () => {
      setBusy(true); setCodErr(false)
      try {
        const r = equipe ? await entrarEquipe(email, senha) : metodo === 'sms' ? await confirmarCodigoSMS(tel, cod) : await entrarComCodigoAgente(tel, cod)
        if (!r.ok) { setCodErr(r.erro || true); return }
        setSenha('')
        set({ papel: r.papel, familiaId: r.familiaId || null, papelEquipe: r.papelEquipe || null })
        setStep(r.papel === 'agente' ? 3 : 2)
      } finally { setBusy(false) }
    }
    if (equipe) return (
      <div className="onb">
        <button className="bk" onClick={() => { setEquipe(false); setCodErr(false) }}><Icon n="back" size={18} />Voltar</button><Steps />
        <h1 style={{ marginTop: 6 }}>Entrada da equipe</h1>
        <p>Use o mesmo e-mail e senha do painel.</p>
        <label className="lbl" htmlFor="em">E-mail</label>
        <input className="in" id="em" type="email" autoComplete="username" autoCapitalize="none" value={email} onChange={e => { setEmail(e.target.value); setCodErr(false) }} />
        <label className="lbl" htmlFor="se">Senha</label>
        <input className="in" id="se" type="password" autoComplete="current-password" value={senha} onChange={e => { setSenha(e.target.value); setCodErr(false) }} />
        {codErr && <div className="box red">{codErr}</div>}
        <div style={{ flex: 1 }} />
        <button className="cta" disabled={!email.includes('@') || !senha || busy} onClick={entrar}>{busy ? 'Conferindo...' : 'Entrar'}</button>
      </div>
    )
    return (
      <div className="onb">
        <Back /><Steps />
        <h1 style={{ marginTop: 6 }}>Entrar com seu telefone</h1>
        <p>{CONFIG.SMS_LOGIN ? 'A agente do Raízes cadastrou seu número. Escolha como quer receber o código.' : 'A agente do Raízes cadastrou seu número. Digite o telefone e o código que ela te passou.'}</p>
        {CONFIG.SMS_LOGIN && <div className="seg2" role="tablist">
          <button className={metodo === 'sms' ? 'on' : ''} onClick={() => { setMetodo('sms'); setCod(''); setEnviado(false) }}><Icon n="chat" size={16} />Código por SMS</button>
          <button className={metodo === 'agente' ? 'on' : ''} onClick={() => { setMetodo('agente'); setCod('') }}><Icon n="people" size={16} />Código da agente</button>
        </div>}
        <label className="lbl" htmlFor="tel">Telefone</label>
        <input className="in" id="tel" inputMode="tel" autoComplete="tel" placeholder="(75) 9 0000-0000" value={tel} onChange={e => setTel(e.target.value)} />
        {metodo === 'sms' && !enviado && <button className="cta line" disabled={!valido || busy} onClick={async () => { setBusy(true); try { await pedirCodigoSMS(tel); setEnviado(true) } catch (e) { setCodErr(e.message) } setBusy(false) }}>{busy ? 'Enviando...' : 'Mandar código por SMS'}</button>}
        {(metodo === 'agente' || enviado) && <>
          <label className="lbl" htmlFor="cod">{metodo === 'sms' ? 'Código que chegou por SMS' : 'Código que a agente te passou'}</label>
          <input className="in" id="cod" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder={CONFIG.DEMO ? '4 a 6 números' : '6 números'} value={cod} onChange={e => { setCod(e.target.value.replace(/\D/g, '')); setCodErr(false) }} />
          {metodo === 'sms' && <button className="why" onClick={() => { setEnviado(false); setCod('') }}>Não chegou? Mandar de novo</button>}
        </>}
        {codErr && <div className="box red">{typeof codErr === 'string' ? codErr : CONFIG.DEMO ? `Código não confere. Peça um novo para a agente ${CONFIG.agente.nome}.` : 'Código não confere ou já venceu. Confira o telefone e o código, ou peça um novo para a agente.'}</div>}
        {CONFIG.DEMO && <div className="box nota">No teste: família usa o código <b>{CONFIG.codigoDemo}</b>. Para ver o <b>modo agente</b>, use <b>{CONFIG.codigoAgenteDemo}</b>.</div>}
        <div style={{ flex: 1 }} />
        <button className="cta" disabled={!valido || cod.length < minimo || busy} onClick={entrar}>{busy ? 'Conferindo...' : 'Continuar'}</button>
        {!CONFIG.DEMO && <button className="cta ghost" onClick={() => { setEquipe(true); setCodErr(false) }}>Sou da equipe</button>}
      </div>
    )
  }
  if (step === 2) {
    return (
      <div className="onb">
        <Back /><Steps />
        <h1 style={{ marginTop: 6 }}>Antes de começar, combinado?</h1>
        <div className="card"><div className="li" style={{ minHeight: 0 }}><span className="icb g-green"><Icon n="shield" /></span><span className="t">A conta é sua<small>O dinheiro só sai com o seu PIN. Ninguém da equipe mexe nele.</small></span></div>
          <div className="li"><span className="icb g-green"><Icon n="kids" /></span><span className="t">Documentos dos filhos ficam com a equipe do Raízes<small>No app aparece só se está em dia. Nunca o documento.</small></span></div>
          <div className="li"><span className="icb g-green"><Icon n="lock" /></span><span className="t">Você pode mudar de ideia<small>Em Ajuda, Meus dados, você vê e desliga o que autorizou.</small></span></div></div>
        <button className={'opt' + (aceito ? ' on' : '')} onClick={() => setAceito(!aceito)} aria-pressed={aceito}><span className="radio" /><span>Li e autorizo o uso dos meus dados e das comprovações dos meus filhos para o programa.</span></button>
        <button className="why" onClick={() => window.open(CONFIG.politicaUrl, '_blank')}><Icon n="info" size={16} />Ler a política de privacidade</button>
        <div style={{ flex: 1 }} />
        <button className="cta" disabled={!aceito} onClick={() => setStep(3)}>Concordo</button>
      </div>
    )
  }
  if (step === 3) {
    return (
      <div className="onb">
        <button className="bk" onClick={() => { setPin1(''); setStep(s.papel === 'agente' ? 1 : 2) }}><Icon n="back" size={18} />Voltar</button><Steps />
        <h1 style={{ marginTop: 6 }}>{pin1 ? 'Repita o PIN' : 'Crie seu PIN'}</h1>
        <p>{pin1 ? 'Para ter certeza de que está certo.' : 'São 4 números que só você sabe. Não use sua data de nascimento.'}</p>
        <Pin key={pin1 ? 'b' : 'a'} label={pin1 ? 'Repita os 4 números' : naoBateu ? 'Não ficou igual. Crie o PIN de novo.' : 'Escolha 4 números'} onDone={v => {
          if (!pin1) { setNaoBateu(false); if (/^(\d)\1{3}$/.test(v) || '0123456789'.includes(v) || '9876543210'.includes(v)) return 'Esse é fácil de adivinhar. Escolha outros 4 números.'; setPin1(v); return }
          if (v !== pin1) { setNaoBateu(true); setPin1(''); return }
          set({ pin: v }); setStep(4)
        }} />
      </div>
    )
  }
  return (
    <div className="onb">
      <Steps />
      <h1 style={{ marginTop: 6 }}>Qual tamanho de letra fica melhor?</h1>
      <p>Você pode mudar depois, em Ajuda.</p>
      <div className="zbtns">{[[1, 'A'], [1.15, 'A+'], [1.3, 'A++']].map(([z, l]) => <button key={z} className={s.letra === z ? 'on' : ''} onClick={() => set({ letra: z })} style={{ fontSize: 14 * z }}>{l}</button>)}</div>
      <div className="card" style={{ marginTop: 18 }}><b>Exemplo</b><p className="lead">Sua entrega de 18,6 kg foi validada. R$ 98,40 já estão na sua conta.</p></div>
      {!CONFIG.DEMO && s.papel === 'familia' && <>
        <label className="lbl" htmlFor="ap">Como você quer ser chamada? (opcional)</label>
        <input className="in" id="ap" maxLength={30} autoComplete="off" value={s.familia.nome} onChange={e => set({ familia: { ...s.familia, nome: e.target.value, apelido: e.target.value.trim().split(' ')[0] } })} />
        <p className="lead">Fica só neste celular.</p>
      </>}
      <div style={{ flex: 1 }} />
      <button className="cta" onClick={() => set({ onboarded: true, papel: s.papel || 'familia' })}>Entrar no app</button>
    </div>
  )
}
