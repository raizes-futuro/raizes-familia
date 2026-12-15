import { useRef, useState } from 'react'
import Icon from '../components/Icon.jsx'
import FotoInput from '../components/FotoInput.jsx'
import { CONFIG } from '../config.js'
import { brl, kg, falar } from '../lib/core.js'
import { enfileirar } from '../lib/extras.js'
import { gerarCodigoAcesso } from '../lib/api.js'
import Lugar, { MATERIAIS } from '../components/Lugar.jsx'
import Recusados from '../components/Recusados.jsx'

/* Quem pode gerar código de acesso: tem que bater com a função supabase/functions/gerar-codigo. */
const PAPEIS_QUE_GERAM_CODIGO = ['validador', 'gestor']

/* Ligado ao banco: famílias por código, pedidos reais. No teste: dados de exemplo. */
const REAL = !CONFIG.DEMO
const PAPEL = { coletor: 'coleta', validador: 'validação', gestor: 'gestão' }
const BUSCA = REAL ? 'Buscar por código ou apelido' : 'Buscar por nome, comunidade ou código'
const COMUNIDADES = ['Centro', 'Moreré', 'Cova da Onça', 'São Sebastião', 'Monte Alegre']
const TERMO = 'O Raízes do Futuro vai guardar seu nome, telefone e comunidade para pagar pelas suas entregas. Se você tem filhos no programa, a equipe do Raízes confere vacina, matrícula e frequência, e no aplicativo aparece só se estão em dia. Você pode pedir para sair e apagar seus dados quando quiser. Ninguém do projeto vai pedir sua senha ou dinheiro.'

export default function AgenteApp({ s, set, toast, msg, sair, online }) {
  const [tab, setTab] = useState('familias')
  const [view, setView] = useState(null) // { t: 'familia', id } | { t: 'cadastro' } | { t: 'saque', id }
  const bodyRef = useRef(null)
  const A = s.agenteDados
  const setA = p => set({ agenteDados: { ...A, ...p } })
  const go = t => { setTab(t); setView(null); bodyRef.current && (bodyRef.current.scrollTop = 0) }
  const open = v => { setView(v); bodyRef.current && (bodyRef.current.scrollTop = 0) }
  const props = { s, set, A, setA, toast, go, open, close: () => setView(null) }
  const pend = A.saques.filter(x => x.status === 'pendente').length + (A.outros || []).length
  const tabs = [['familias', 'Famílias', 'people'], ['entrega', 'Entrega', 'camera'], ['saques', REAL ? 'Pedidos' : 'Saques', 'pix'], ['codigos', 'Códigos', 'lock']]
  let body
  if (view?.t === 'familia') body = <FamiliaDet {...props} id={view.id} />
  else if (view?.t === 'cadastro' && REAL) body = <PedidoCadastro {...props} />
  else if (view?.t === 'cadastro') body = <Cadastro {...props} />
  else if (view?.t === 'saque') body = <ConfirmarSaque {...props} id={view.id} />
  else if (tab === 'familias') body = <Familias {...props} />
  else if (tab === 'entrega') body = <EntregaAgente {...props} />
  else if (tab === 'saques') body = <Saques {...props} />
  else body = <Codigos {...props} />
  return (
    <div className="app">
      <main className="body" ref={bodyRef}>
        <div className="hdr-ag"><span className="av">{REAL ? 'A' : CONFIG.agente.nome[0]}</span><span style={{ flex: 1 }}>Modo agente{!REAL && ` · ${CONFIG.agente.nome}`}<small style={{ display: 'block', fontWeight: 500, opacity: .75 }}>{REAL ? `Acesso de ${PAPEL[s.papelEquipe] || 'equipe'}` : CONFIG.agente.papel}</small></span><button onClick={sair} style={{ color: '#fff', display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}><Icon n="logout" size={16} />Sair</button></div>
        {CONFIG.DEMO && <span className="demo" style={{ marginBottom: 10 }}><Icon n="info" size={14} />Teste: famílias e valores de exemplo</span>}
        {(s.outbox || []).length > 0 && <div className="box aviso queue"><Icon n="clock" size={18} /><span><b>{s.outbox.length} {s.outbox.length === 1 ? 'registro esperando' : 'registros esperando'} internet.</b> Vão sozinhos quando o sinal voltar.</span></div>}
        <Recusados s={s} set={set} />
        {body}
        <div className={'net' + (online ? '' : ' off')}><Icon n={online ? 'wifi' : 'wifioff'} size={14} />{online ? (REAL && s.falhaLeitura ? 'Não conseguimos atualizar a lista. Se continuar, saia e entre de novo.' : 'Conectado') : 'Sem internet: os registros ficam guardados no celular'}</div>
      </main>
      <nav className="tabs" aria-label="Menu da agente">
        {tabs.map(([k, l, i]) => <button key={k} className={!view && tab === k ? 'on' : ''} onClick={() => go(k)} style={{ position: 'relative' }}><Icon n={i} size={22} />{l}{k === 'saques' && pend > 0 && <span className="dot" style={{ position: 'absolute', top: 8, right: '30%', width: 9, height: 9, borderRadius: '50%', background: 'var(--broto)' }} />}</button>)}
      </nav>
      {msg && <div className="toast" role="status"><Icon n="check" size={18} />{msg}</div>}
    </div>
  )
}

function Familias({ A, open }) {
  const [q, setQ] = useState('')
  const lista = A.familias.filter(f => (f.nome + f.comunidade + (f.codigo || f.id)).toLowerCase().includes(q.toLowerCase()))
  return (
    <>
      <h1 className="h1">Famílias</h1>
      <p className="lead">{A.familias.length} {A.familias.length === 1 ? 'família' : 'famílias'} no programa · {A.familias.filter(f => REAL ? !f.temApp : !f.celular).length} {REAL ? 'ainda sem o app' : 'sem celular, atendidas por você'}</p>
      {REAL && !A.familias.length && <div className="box nota">Nenhuma família com autorização ativa. O cadastro e a autorização são feitos no painel.</div>}
      <button className="fab" onClick={() => open({ t: 'cadastro' })}><Icon n="plus" size={22} />{REAL ? 'Pedir cadastro de família' : 'Cadastrar família'}</button>
      <div className="search"><Icon n="user" size={18} /><input value={q} onChange={e => setQ(e.target.value)} placeholder={BUSCA} aria-label="Buscar família" /></div>
      {lista.length > 0 && <div className="card" style={{ padding: '4px 16px' }}>
        {lista.map(f => (
          <button className="li" key={f.id} onClick={() => open({ t: 'familia', id: f.id })}>
            <span className="av">{f.nome === f.codigo ? <Icon n="people" size={18} /> : f.nome.split(' ').map(x => x[0]).slice(0, 2).join('')}</span>
            <span className="t">{f.nome}<small>{[f.codigo || f.id, f.comunidade].filter(x => x && x !== f.nome).map(x => x + ' · ')}{f.filhos} {f.filhos === 1 ? 'filho' : 'filhos'}</small>
              <span style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                {REAL && !f.temApp && <span className="tag g-gray" style={{ margin: 0 }}>sem o app</span>}
                {!f.celular && <span className="tag g-gray" style={{ margin: 0 }}>sem celular</span>}
                {!f.consentimento && <span className="tag g-red" style={{ margin: 0 }}>sem consentimento</span>}
                {f.nova && <span className="tag g-espera" style={{ margin: 0 }}>nova</span>}
              </span>
            </span>
            <Icon n="arrow" size={18} />
          </button>
        ))}
      </div>}
    </>
  )
}

function FamiliaDet({ s, set, A, setA, id, close, toast, go }) {
  const f = A.familias.find(x => x.id === id)
  const [troca, setTroca] = useState(false)
  const [chk, setChk] = useState({ presentes: false, doc: false })
  const [para, setPara] = useState('')
  const [code, setCode] = useState(null)
  const digitos = t => String(t || '').replace(/\D/g, '')
  const [tel, setTel] = useState(digitos(f.telefone).length >= 10 ? f.telefone : '')
  const [gerando, setGerando] = useState(false)
  const [erroCod, setErroCod] = useState('')
  const podeGerar = CONFIG.DEMO || PAPEIS_QUE_GERAM_CODIGO.includes(s.papelEquipe)
  const telOk = CONFIG.DEMO || digitos(tel).length >= 10
  const gerar = async fin => {
    setGerando(true); setErroCod('')
    try {
      const r = await gerarCodigoAcesso({ familiaId: f.id, telefone: tel, finalidade: fin })
      if (!r.ok) { setErroCod(r.erro); return }
      setCode({ c: r.codigo, fin })
      /* O histórico no celular não guarda o número do código: ele só vale para a família. */
      set({ agenteDados: { ...A, codigos: [{ familia: f.nome, fin, c: CONFIG.DEMO ? r.codigo : '••••••', quando: 'agora' }, ...A.codigos] } })
    } finally { setGerando(false) }
  }
  return (
    <>
      <button className="bk" onClick={close}><Icon n="back" size={18} />Famílias</button>
      <h1 className="h1">{f.nome}</h1>
      <p className="lead">{REAL ? `Código ${f.codigo}` : `${f.id} · ${f.comunidade} · ${f.telefone || 'sem celular'}`}</p>
      {REAL && <>
        <label className="lbl" htmlFor="ap">Como você chama esta família (fica só neste celular)</label>
        <input className="in" id="ap" maxLength={40} autoComplete="off" value={A.apelidos?.[f.id] || ''} onChange={e => { const v = e.target.value; setA({ apelidos: { ...A.apelidos, [f.id]: v }, familias: A.familias.map(x => x.id === id ? { ...x, nome: v.trim() || x.codigo } : x) }) }} />
      </>}
      <div className="card" style={{ padding: '4px 16px' }}>
        <div className="kv"><span>Saldo</span><b>{brl(f.saldo)}</b></div>
        <div className="kv"><span>Filhos no programa</span><b>{f.filhos}</b></div>
        <div className="kv"><span>Consentimento</span><b className={f.consentimento ? 'c-work' : 'c-red'}>{f.consentimento ? 'registrado' : 'pendente'}</b></div>
      </div>
      {!f.consentimento && <div className="box red">Sem consentimento, a família não entra na base e não recebe. Leia o termo com a pessoa e registre.</div>}
      {!f.consentimento && <button className="cta" onClick={() => { setA({ familias: A.familias.map(x => x.id === id ? { ...x, consentimento: true } : x) }); toast('Consentimento registrado.') }}>Registrar consentimento agora</button>}
      <button className="cta line" onClick={() => go('entrega')}><Icon n="camera" size={18} />Registrar entrega para esta família</button>
      <div className="sec">Acesso ao app</div>
      {code ? (
        <div className="card center">
          <b>{code.fin === 'entrar' ? 'Código para entrar no app' : 'Código para trocar o PIN'}</b>
          <div className="big-code">{code.c}</div>
          <p className="lead">Mostre ou dite para {REAL ? 'a pessoa' : f.nome.split(' ')[0]}. Vale por 30 minutos e só uma vez. Não envie por mensagem.</p>
          <button className="cta ghost" onClick={() => setCode(null)}>Pronto</button>
        </div>
      ) : (
        <>
          {!podeGerar && <div className="box aviso">Só validadora ou gestora gera código de acesso. Peça a uma delas.</div>}
          {podeGerar && f.celular && !CONFIG.DEMO && <>
            <label className="lbl" htmlFor="tf">Telefone da família (o mesmo que ela vai digitar no app)</label>
            <input className="in" id="tf" inputMode="tel" autoComplete="off" placeholder="(75) 9 0000-0000" value={tel} onChange={e => { setTel(e.target.value); setErroCod('') }} />
          </>}
          <div className="acts" style={{ marginTop: 10 }}>
            <button disabled={!f.celular || !podeGerar || !telOk || gerando} onClick={() => gerar('entrar')}><Icon n="phone" size={18} />{gerando ? 'Gerando...' : 'Código de entrada'}</button>
            <button disabled={!f.celular || !podeGerar || !telOk || gerando} onClick={() => gerar('trocar_pin')}><Icon n="lock" size={18} />Trocar PIN</button>
          </div>
          {erroCod && <div className="box red">{erroCod}</div>}
        </>
      )}
      <div className="sec">Responsável pelas crianças</div>
      {!troca ? <button className="cta line" onClick={() => setTroca(true)} disabled={!f.filhos}><Icon n="people" size={18} />Trocar quem recebe o bônus</button> : (
        <div className="card">
          <b>Confirmação presencial</b>
          <p className="lead">A mudança protege as crianças: só registre com as duas pessoas presentes.</p>
          {!REAL && <><label className="lbl" htmlFor="np">Nome de quem passa a cuidar</label>
          <input id="np" className="in" value={para} onChange={e => setPara(e.target.value)} /></>}
          {[['presentes', 'A pessoa atual e a nova estão aqui comigo'], ['doc', 'Conferi o documento da nova pessoa']].map(([k, t]) => <button key={k} className={'opt' + (chk[k] ? ' on' : '')} onClick={() => setChk({ ...chk, [k]: !chk[k] })}><span className="radio" />{t}</button>)}
          <div className="box aviso">Depois da sua confirmação, a equipe aprova. O bônus do mês fica guardado até lá.</div>
          <button className="cta" disabled={(!REAL && !para) || !chk.presentes || !chk.doc} onClick={() => { const { outbox, item } = enfileirar(s, 'mudanca_responsavel', { familiaId: f.id, para, validada_agente: true }, 'MUD'); set({ outbox, agenteDados: { ...A, mudancas: [...A.mudancas, { familia: f.nome, para, protocolo: item.protocolo }] } }); setTroca(false); toast(`Mudança enviada para aprovação. Protocolo ${item.protocolo}.`) }}>Confirmar e enviar</button>
        </div>
      )}
    </>
  )
}

/* Ligado ao banco, quem cadastra é a validadora, no painel, colhendo a autorização primeiro. Daqui vai só o aviso. */
function PedidoCadastro({ s, set, close, toast }) {
  const [onde, setOnde] = useState('')
  const [n, setN] = useState(1)
  const [cel, setCel] = useState(true)
  return (
    <>
      <button className="bk" onClick={close}><Icon n="back" size={18} />Famílias</button>
      <h1 className="h1">Pedir cadastro</h1>
      <p className="lead">A validadora cadastra a família no painel e colhe a autorização. Não escreva nomes aqui.</p>
      <label className="lbl" htmlFor="on">Comunidade e cidade</label>
      <input id="on" className="in" maxLength={80} value={onde} onChange={e => setOnde(e.target.value)} />
      <span className="lbl">Quantas crianças</span>
      <div className="numin"><button onClick={() => setN(Math.max(1, n - 1))} aria-label="Menos uma">−</button><input readOnly value={n} aria-label="Quantidade de crianças" /><button onClick={() => setN(Math.min(15, n + 1))} aria-label="Mais uma">+</button></div>
      <button className={'opt' + (cel ? ' on' : '')} onClick={() => setCel(!cel)} aria-pressed={cel}><span className="radio" />A família tem celular</button>
      <button className="cta" disabled={onde.trim().length < 3} onClick={() => {
        const { outbox, item } = enfileirar(s, 'familia_nova', { comunidade: onde.trim(), criancas: n, tem_celular: cel }, 'FAM')
        set({ outbox }); toast(`Pedido registrado. Protocolo ${item.protocolo}.`); close()
      }}>Enviar pedido</button>
    </>
  )
}

function Cadastro({ s, set, A, close, toast }) {
  const [d, setD] = useState({ nome: '', comunidade: '', telefone: '', semCelular: false, resp2: '', filhos: [] })
  const [filho, setFilho] = useState('')
  const [ouviu, setOuviu] = useState(false)
  const [termoFoto, setTermoFoto] = useState(null)
  const ok = d.nome.trim().length > 3 && d.comunidade && (d.semCelular || d.telefone.replace(/\D/g, '').length >= 10) && ouviu
  return (
    <>
      <button className="bk" onClick={close}><Icon n="back" size={18} />Famílias</button>
      <h1 className="h1">Cadastrar família</h1>
      <label className="lbl" htmlFor="cn">Nome de quem é titular</label>
      <input id="cn" className="in" value={d.nome} onChange={e => setD({ ...d, nome: e.target.value })} autoComplete="off" />
      <span className="lbl">Comunidade</span>
      <div className="chipsl">{COMUNIDADES.map(c => <button key={c} className={'chip' + (d.comunidade === c ? ' on' : '')} onClick={() => setD({ ...d, comunidade: c })}>{c}</button>)}</div>
      <label className="lbl" htmlFor="ct">Celular</label>
      <input id="ct" className="in" inputMode="tel" value={d.telefone} disabled={d.semCelular} onChange={e => setD({ ...d, telefone: e.target.value })} placeholder="(75) 9 0000-0000" />
      <button className={'opt' + (d.semCelular ? ' on' : '')} onClick={() => setD({ ...d, semCelular: !d.semCelular, telefone: '' })}><span className="radio" />Não tem celular (eu atendo pessoalmente)</button>
      <label className="lbl" htmlFor="c2">Outra pessoa responsável (opcional)</label>
      <input id="c2" className="in" value={d.resp2} onChange={e => setD({ ...d, resp2: e.target.value })} placeholder="Nome" />
      <span className="lbl">Filhos (só o primeiro nome)</span>
      <div className="numin"><input value={filho} onChange={e => setFilho(e.target.value)} placeholder="Primeiro nome" style={{ fontFamily: 'inherit', fontSize: 16, textAlign: 'left' }} /><button onClick={() => { if (filho.trim()) { setD({ ...d, filhos: [...d.filhos, filho.trim().split(' ')[0]] }); setFilho('') } }} aria-label="Adicionar filho"><Icon n="plus" size={22} /></button></div>
      {d.filhos.length > 0 && <div className="chipsl">{d.filhos.map((n, i) => <span key={i} className="chip on">{n}</span>)}</div>}
      <div className="box nota">Documentos das crianças ficam com a equipe do Raízes. Não fotografe documentos no app.</div>
      <div className="sec">Consentimento</div>
      <div className="card"><p className="lead" style={{ marginTop: 0 }}>{TERMO}</p><button className="speak" onClick={() => falar(TERMO)}><Icon n="sound" size={18} />Ler em voz alta para a pessoa</button></div>
      <button className={'opt' + (ouviu ? ' on' : '')} onClick={() => setOuviu(!ouviu)}><span className="radio" />A pessoa ouviu o termo e concordou</button>
      <span className="lbl">Foto do termo assinado (opcional)</span>
      <FotoInput value={termoFoto} onChange={setTermoFoto} rotulo="Se a pessoa assinou no papel" />
      <button className="cta" disabled={!ok} onClick={() => {
        const id = 'F-' + String(30 + A.familias.length).padStart(3, '0')
        const nova = { id, nome: d.nome.trim(), comunidade: d.comunidade, telefone: d.telefone, celular: !d.semCelular, filhos: d.filhos.length, consentimento: true, saldo: 0, nova: true }
        const { outbox } = enfileirar(s, 'familia_nova', { ...nova, responsavel2: d.resp2, filhos: d.filhos, termoFoto: termoFoto && termoFoto.data }, 'FAM')
        set({ outbox, agenteDados: { ...A, familias: [nova, ...A.familias] } })
        toast(`${nova.nome} cadastrada (${id}).`); close()
      }}>{ok ? 'Salvar cadastro' : 'Preencha os dados e o consentimento'}</button>
    </>
  )
}

function EntregaAgente({ s, set, A, toast }) {
  const [fam, setFam] = useState('')
  const [q, setQ] = useState('')
  const [foto, setFoto] = useState(null)
  const [mat, setMat] = useState('')
  const [peso, setPeso] = useState('')
  const [local, setLocal] = useState('')
  const p = parseFloat(String(peso).replace(',', '.')) || 0
  const pronto = fam && foto && mat && p > 0 && p <= 500 && local.trim().length > 1
  const reset = () => { setFam(''); setFoto(null); setMat(''); setPeso(''); setLocal('') }
  return (
    <>
      <h1 className="h1">Registrar entrega</h1>
      <p className="lead">Para quem não tem celular ou precisa de ajuda. A renda vai para a família escolhida.</p>
      <span className="lbl">1. De quem é a entrega</span>
      {REAL && A.familias.length > 12 && <input className="in" style={{ marginBottom: 10 }} value={q} onChange={e => setQ(e.target.value)} placeholder={BUSCA} aria-label="Buscar família" />}
      <div className="chipsl">{A.familias.filter(f => f.consentimento && (f.id === fam || (f.nome + (f.codigo || '')).toLowerCase().includes(q.toLowerCase()))).map(f => <button key={f.id} className={'chip' + (fam === f.id ? ' on' : '')} onClick={() => setFam(f.id)}>{f.nome}{!f.celular ? ' · sem celular' : ''}</button>)}</div>
      <span className="lbl">2. Foto da sacola</span>
      <FotoInput value={foto} onChange={setFoto} />
      <span className="lbl">3. Material</span>
      <div className="chipsl">{MATERIAIS.map(m => <button key={m} className={'chip' + (mat === m ? ' on' : '')} onClick={() => setMat(m)}>{m}</button>)}</div>
      <span className="lbl">4. Peso na balança (kg)</span>
      <div className="numin"><button onClick={() => setPeso(String(Math.max(0, +(p - 0.5).toFixed(1))).replace('.', ','))}>−</button><input inputMode="decimal" value={peso} onChange={e => setPeso(e.target.value.replace(/[^0-9,.]/g, ''))} placeholder="0,0" aria-label="Peso em quilos" /><button onClick={() => setPeso(String(+(p + 0.5).toFixed(1)).replace('.', ','))}>+</button></div>
      <span className="lbl">5. Local</span>
      <Lugar value={local} onChange={setLocal} usados={A.registradas.map(r => r.local)} />
      <button className="cta" disabled={!pronto} onClick={() => {
        const f = A.familias.find(x => x.id === fam)
        const { outbox } = enfileirar(s, 'entrega', { familiaId: fam, material: mat, kg: p, local: local.trim(), hash: foto.hash, foto: foto.data, porAgente: true }, 'ENT')
        set({ outbox, agenteDados: { ...A, registradas: [{ familia: f.nome, material: mat, kg: p, local: local.trim(), quando: 'agora' }, ...A.registradas].slice(0, 30) } })
        toast(`Entrega de ${kg(p)} registrada para ${f.nome}.`); reset()
      }}>{pronto ? 'Registrar entrega' : 'Complete os 5 passos'}</button>
      {A.registradas.length > 0 && <><div className="sec">{REAL ? 'Últimas que você registrou' : 'Registradas por você hoje'}</div><div className="card" style={{ padding: '4px 16px' }}>{A.registradas.map((r, i) => <div className="li" key={i}><span className="icb g-espera"><Icon n="bag" /></span><span className="t">{kg(r.kg)} de {r.material}<small>{r.familia} · {r.local}</small></span><span className="m c-bonus">{REAL ? 'Registrada' : 'Conferindo'}</span></div>)}</div></>}
    </>
  )
}

const OUTRO = { contato_agente: 'Quer falar com a equipe', incluir_responsavel: 'Incluir outra pessoa responsável', mudanca_responsavel: 'Mudança de quem cuida das crianças', exclusao: 'Pediu para apagar os dados', familia_nova: 'Família nova para cadastrar no painel' }
const AUT = { filhos: 'comprovações dos filhos', avisos: 'avisos', fotos: 'fotos das entregas' }
const oQue = x => x.dados.tipo === 'autorizacao' ? `${x.dados.ligada ? 'Ligou' : 'Desligou'} a autorização: ${AUT[x.dados.autorizacao] || x.dados.autorizacao}` : OUTRO[x.dados.tipo || x.tipo] || 'Pedido'

function Saques({ s, set, A, open, toast }) {
  const pend = A.saques.filter(x => x.status === 'pendente'), feitos = A.saques.filter(x => x.status !== 'pendente')
  return (
    <>
      <h1 className="h1">{REAL ? 'Pedidos das famílias' : 'Saques assistidos'}</h1>
      <p className="lead">{REAL ? 'No saque assistido, você entrega o valor e registra a confirmação da pessoa.' : 'Para quem não tem Pix. Você entrega o valor e registra a confirmação da pessoa.'}</p>
      {REAL && s.papelEquipe === 'coletor' ? <div className="box aviso">Só validadora e gestora veem os pedidos das famílias.</div> : !pend.length && <div className="box nota">Nenhum saque esperando.</div>}
      {pend.length > 0 && <div className="card" style={{ padding: '4px 16px' }}>{pend.map(x => <button className="li" key={x.id} onClick={() => open({ t: 'saque', id: x.id })}><span className="icb g-espera"><Icon n="pix" /></span><span className="t">{x.familia}<small>pedido em {x.pedido}</small></span><span className="m">{x.valor ? brl(x.valor) : 'a combinar'}</span></button>)}</div>}
      {feitos.length > 0 && <><div className="sec">Confirmados</div><div className="card" style={{ padding: '4px 16px' }}>{feitos.map(x => <div className="li" key={x.id}><span className="icb g-green"><Icon n="check" /></span><span className="t">{x.familia}<small>comprovante {x.comprovante}</small></span><span className="m c-work">{brl(x.valor)}</span></div>)}</div></>}
      {!CONFIG.CARTEIRA_REAL && <div className="box aviso">{REAL ? <><b>O saldo da família não baixa sozinho.</b> Depois de entregar o dinheiro, registre a retirada no painel, para ninguém pagar duas vezes.</> : 'Nesta versão, o saque assistido é só registrado. A baixa no saldo acontece quando a carteira real for ligada.'}</div>}
      {(A.outros || []).length > 0 && <><div className="sec">Outros pedidos</div>{A.outros.map(x => <div className="card" key={x.id}><b>{oQue(x)}</b><p className="lead">{[x.familia, x.tipo === 'familia_nova' && `${x.dados.comunidade}, ${x.dados.criancas} ${x.dados.criancas === 1 ? 'criança' : 'crianças'}`, x.pedido, x.protocolo].filter(Boolean).join(' · ')}</p><button className="cta line" onClick={() => { const { outbox } = enfileirar(s, 'concluir', { pedidoId: x.id }, 'CON'); set({ outbox, agenteDados: { ...A, outros: A.outros.filter(q => q.id !== x.id) } }); toast('Marcado como resolvido.') }}>Já resolvi</button></div>)}</>}
    </>
  )
}

function ConfirmarSaque({ s, set, A, id, close, toast }) {
  const x = A.saques.find(q => q.id === id)
  const [chk, setChk] = useState({ doc: false, contou: false })
  const [foto, setFoto] = useState(null)
  const [txt, setTxt] = useState('')
  const valor = x?.valor || parseFloat(txt.replace(/\./g, '').replace(',', '.')) || 0
  const saldo = A.familias.find(f => f.id === x?.familiaId)?.saldo
  const demais = REAL && saldo !== undefined && valor > saldo
  if (!x) return <><button className="bk" onClick={close}><Icon n="back" size={18} />Pedidos</button><div className="box nota">Este pedido já foi resolvido por outra pessoa da equipe.</div></>
  return (
    <>
      <button className="bk" onClick={close}><Icon n="back" size={18} />{REAL ? 'Pedidos' : 'Saques'}</button>
      <h1 className="h1">Confirmar saque</h1>
      <div className="amt"><small>{x.familia}</small><div className="v">{brl(valor)}</div><small>pedido em {x.pedido}</small></div>
      {!x.valor && <><label className="lbl" htmlFor="vs">Quanto a pessoa vai sacar (R$)</label><input className="in" id="vs" inputMode="decimal" value={txt} onChange={e => setTxt(e.target.value.replace(/[^0-9,.]/g, ''))} placeholder="0,00" /></>}
      {demais && <div className="box red">O valor é maior que o saldo da família, que é {brl(saldo)}.</div>}
      {[['doc', 'Conferi o documento da pessoa'], ['contou', 'A pessoa contou e recebeu o valor']].map(([k, t]) => <button key={k} className={'opt' + (chk[k] ? ' on' : '')} onClick={() => setChk({ ...chk, [k]: !chk[k] })}><span className="radio" />{t}</button>)}
      <span className="lbl">Foto do recibo assinado</span>
      <FotoInput value={foto} onChange={setFoto} rotulo="Recibo com a assinatura ou digital da pessoa" />
      <div className="box aviso"><b>Nunca</b> peça o PIN da família. A confirmação é pelo documento e pelo recibo.</div>
      <button className="cta" disabled={!chk.doc || !chk.contou || !foto || !valor || demais} onClick={() => {
        const comp = 'SA-' + Date.now().toString().slice(-6)
        const { outbox } = enfileirar(s, 'saque_confirmado', { saque: id, familiaId: x.familiaId, valor, comprovante: comp, recibo: foto.data }, 'SAQ')
        set({ outbox, agenteDados: { ...A, saques: A.saques.map(q => q.id === id ? { ...q, valor, status: 'confirmado', comprovante: comp } : q) } })
        toast(`Saque confirmado. Comprovante ${comp}.`); close()
      }}>Confirmar entrega do dinheiro</button>
    </>
  )
}

function Codigos({ A, go }) {
  return (
    <>
      <h1 className="h1">Códigos de acesso</h1>
      <p className="lead">Gere na frente da pessoa, pela ficha da família. Cada código vale 30 minutos e só uma vez.</p>
      <button className="cta" onClick={() => go('familias')}><Icon n="people" size={18} />Escolher a família</button>
      <div className="box nota">Use o código de entrada para quem vai começar a usar o app ou trocou de celular, e o de troca de PIN para quem esqueceu o PIN. Nunca envie o código por mensagem.</div>
      {A.codigos.length > 0 && <><div className="sec">Gerados agora</div><div className="card" style={{ padding: '4px 16px' }}>{A.codigos.map((c, i) => <div className="li" key={i}><span className="icb g-gray"><Icon n="lock" /></span><span className="t">{c.familia}<small>{c.fin === 'entrar' ? 'entrada no app' : 'troca de PIN'} · {c.quando}</small></span><span className="m" style={{ letterSpacing: '.1em' }}>{c.c}</span></div>)}</div></>}
    </>
  )
}
