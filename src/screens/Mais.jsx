import { useState } from 'react'
import Icon from '../components/Icon.jsx'
import Pin from '../components/Pin.jsx'
import FotoInput from '../components/FotoInput.jsx'
import { CONFIG } from '../config.js'
import { brl, kg, falar, pararFala } from '../lib/core.js'
import { enfileirar, gerarExtratoPDF, avisarNoCelular, pedirPermissaoAvisos } from '../lib/extras.js'
import { validarCodigoTrocaPin } from '../lib/api.js'

const Back = ({ onClick }) => <button className="bk" onClick={onClick}><Icon n="back" size={18} />Voltar</button>

/* ---------- Agenda da ilha (aba) ---------- */
export function Agenda({ s, set, toast }) {
  const cor = { mutirao: 'g-green', feira: 'g-gold', roda: 'g-gray' }
  const marcar = async g => {
    const vou = !g.vou
    set({ agenda: s.agenda.map(x => x.id === g.id ? { ...x, vou } : x) })
    if (vou) { await avisarNoCelular('Lembrete marcado', `${g.titulo}, ${g.semana} ${g.dia}/${g.mes.toLowerCase()} às ${g.hora.split(' ')[0]}, ${g.local}.`); toast('Presença marcada. Você recebe um lembrete na véspera.') }
  }
  return (
    <>
      <h1 className="h1">Agenda da ilha</h1>
      <p className="lead">Mutirões, feira e encontros. Marque presença para receber um lembrete.</p>
      {s.agenda.map(g => (
        <div className="card ev" key={g.id}>
          <div className={'date ' + (cor[g.tipo] || '')}><b>{g.dia}</b><small>{g.mes}</small></div>
          <div style={{ flex: 1 }}>
            <b style={{ fontSize: 'calc(16px * var(--z))' }}>{g.titulo}</b>
            <p className="lead" style={{ marginTop: 2 }}>{g.semana}, {g.hora}</p>
            <p className="lead" style={{ marginTop: 2, display: 'flex', gap: 6, alignItems: 'center' }}><Icon n="pin" size={14} />{g.local}</p>
            <button className={'chip' + (g.vou ? ' on' : '')} style={{ marginTop: 10 }} onClick={() => marcar(g)} aria-pressed={g.vou}>{g.vou ? 'Vou participar' : 'Marcar presença'}</button>
          </div>
        </div>
      ))}
      <div className="sec">Pontos de coleta</div>
      <div className="card" style={{ padding: '4px 16px' }}>
        {s.pontos.map(p => <div className="li" key={p.nome}><span className="icb g-green"><Icon n="pin" /></span><span className="t">{p.nome}<small>{p.onde}</small><small>{p.horario}</small></span></div>)}
      </div>
    </>
  )
}

/* ---------- Minha família: mais de um responsável ---------- */
export function MinhaFamilia({ s, set, close, toast }) {
  const f = s.familia
  const [pedir, setPedir] = useState(false)
  const [para, setPara] = useState('')
  const [motivo, setMotivo] = useState('')
  const cuida = f.responsaveis.find(r => r.cuidaCriancas)
  return (
    <>
      <Back onClick={close} />
      <h1 className="h1">Minha família</h1>
      <p className="lead">Cadastro {f.id} · {f.comunidade}</p>
      <div className="card" style={{ padding: '4px 16px' }}>
        {f.responsaveis.map(r => (
          <div className="li" key={r.id}>
            <span className="av">{r.nome.split(' ').map(x => x[0]).slice(0, 2).join('')}</span>
            <span className="t">{r.nome}{r.voce && <span className="demo" style={{ marginLeft: 6, padding: '2px 7px' }}>você</span>}<small>{r.papel === 'titular' ? 'Titular da conta' : 'Responsável'} · {r.telefone}</small>{r.cuidaCriancas && <small className="c-gold" style={{ fontWeight: 700 }}>Recebe o bônus das crianças</small>}</span>
          </div>
        ))}
      </div>
      <div className="box sand"><b>Como funciona:</b> a renda da coleta vai para quem fez a entrega. O bônus do Fundo Infância vai para quem cuida das crianças no dia a dia, hoje <b>{cuida ? cuida.nome : 'ninguém definido'}</b>.</div>
      {f.pedidoMudanca ? (
        <div className="box gold"><b>Pedido de mudança em andamento.</b> {f.pedidoMudanca.para} passa a receber o bônus depois que a agente confirmar pessoalmente e a equipe aprovar. Protocolo {f.pedidoMudanca.protocolo}.</div>
      ) : !pedir ? (
        <>
          <button className="cta line" onClick={() => setPedir(true)}><Icon n="people" size={18} />As crianças mudaram de responsável</button>
          <button className="cta ghost" onClick={() => toast(`Pedido registrado. A agente ${CONFIG.agente.nome} vai cadastrar a nova pessoa com você.`)}><Icon n="plus" size={18} />Incluir outra pessoa responsável</button>
        </>
      ) : (
        <div className="card">
          <b>Quem passa a cuidar das crianças?</b>
          {f.responsaveis.filter(r => !r.cuidaCriancas).map(r => <button key={r.id} className={'opt' + (para === r.nome ? ' on' : '')} onClick={() => setPara(r.nome)}><span className="radio" />{r.nome}</button>)}
          <button className={'opt' + (para === 'outra' ? ' on' : '')} onClick={() => setPara('outra')}><span className="radio" />Outra pessoa (a agente cadastra)</button>
          <label className="lbl" htmlFor="mot">O que mudou? (opcional)</label>
          <textarea id="mot" className="in" value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Ex.: as crianças foram morar com a avó" />
          <div className="box gold">Para proteger as crianças, a mudança só vale depois que a agente confirmar pessoalmente com as duas partes e a equipe aprovar. O bônus deste mês fica guardado enquanto isso.</div>
          <button className="cta" disabled={!para} onClick={() => {
            const { item, outbox } = enfileirar(s, 'mudanca_responsavel', { de: cuida?.nome, para, motivo }, 'MUD')
            set({ outbox, familia: { ...f, pedidoMudanca: { para: para === 'outra' ? 'A nova pessoa' : para, protocolo: item.protocolo } } })
            setPedir(false); toast('Pedido enviado para a agente e a equipe.')
          }}>Enviar pedido</button>
          <button className="cta line" onClick={() => setPedir(false)}>Cancelar</button>
        </div>
      )}
    </>
  )
}

/* ---------- Extrato e comprovante ---------- */
export function Extrato({ s, close, toast }) {
  const meses = [[9, 'setembro'], [8, 'agosto']]
  const [m, setM] = useState(9)
  const [fala, setFala] = useState(false)
  const nome = meses.find(x => x[0] === m)[1]
  const ent = s.entregas.filter(e => e.mes === m && e.status === 'validada')
  const trab = ent.reduce((a, e) => a + e.valor, 0), bonus = (s.bonusMes || {})[m] || 0, saque = (s.saquesMes || {})[m] || 0
  const ouvir = async () => {
    if (fala) { await pararFala(); setFala(false); return }
    setFala(true); await falar(`Extrato de ${nome}. Você recebeu ${Math.round(trab)} reais pelo seu trabalho, em ${ent.length} entregas, e ${bonus} reais de bônus dos filhos. Total de ${Math.round(trab + bonus)} reais. Você sacou ${saque} reais no mês.`); setFala(false)
  }
  return (
    <>
      <Back onClick={close} />
      <h1 className="h1">Extrato e comprovante</h1>
      <p className="lead">Serve para você acompanhar e para comprovar sua renda.</p>
      <div className="chipsl">{meses.map(([n, l]) => <button key={n} className={'chip' + (m === n ? ' on' : '')} onClick={() => setM(n)}>{l[0].toUpperCase() + l.slice(1)}</button>)}</div>
      <div className="card" style={{ padding: '4px 16px' }}>
        <div className="kv"><span>Pelo seu trabalho ({ent.length} entregas)</span><b className="c-work">{brl(trab)}</b></div>
        <div className="kv"><span>Bônus dos filhos</span><b className="c-gold">{brl(bonus)}</b></div>
        <div className="kv"><span>Total recebido</span><b>{brl(trab + bonus)}</b></div>
        <div className="kv"><span>Saques no mês</span><b>−{brl(saque)}</b></div>
      </div>
      <div className="card" style={{ padding: '4px 16px' }}>
        {ent.map(e => <div className="li" key={e.id}><span className="icb g-green"><Icon n="bag" /></span><span className="t">{kg(e.kg)} de {e.material}<small>{e.data} · {e.local}</small></span><span className="m c-work">+{brl(e.valor)}</span></div>)}
      </div>
      <button className="cta" onClick={async () => { try { const n = await gerarExtratoPDF({ ...s, demo: CONFIG.DEMO }, m, nome); toast(`Extrato pronto: ${n}`) } catch (e) { toast('Não conseguimos gerar o PDF agora.') } }}><Icon n="out" size={18} />Baixar ou enviar em PDF</button>
      <button className={'cta ghost' + (fala ? ' speaking' : '')} onClick={ouvir}><Icon n={fala ? 'stop' : 'sound'} size={18} />{fala ? 'Parar' : 'Ouvir o extrato'}</button>
      {CONFIG.DEMO && <div className="box gold">Na versão de teste, o PDF sai marcado como exemplo e não vale como comprovante.</div>}
    </>
  )
}

/* ---------- Minhas revisões ---------- */
export function Revisoes({ s, close, open }) {
  return (
    <>
      <Back onClick={close} />
      <h1 className="h1">Minhas revisões</h1>
      <p className="lead">Os pedidos que você fez quando não concordou com uma entrega, e a resposta da equipe.</p>
      {!s.contestacoes.length && <div className="box sand">Você ainda não pediu nenhuma revisão.</div>}
      {s.contestacoes.slice().reverse().map(c => {
        const e = s.entregas.find(x => x.id === c.entrega)
        const dec = c.status === 'decidida'
        return (
          <div className="card" key={c.id || c.entrega}>
            <div className="row2" style={{ alignItems: 'center' }}><b>{e ? `${kg(e.kg)} de ${e.material}` : 'Entrega'}</b><span className={'tag ' + (dec ? (c.resultado === 'aceita' ? 'g-green' : 'g-red') : 'g-gold')}>{dec ? (c.resultado === 'aceita' ? 'Aceita' : 'Não aceita') : 'Em análise'}</span></div>
            <p className="lead" style={{ marginTop: 2 }}>Protocolo {c.protocolo || 'em envio'} · {c.motivo}</p>
            <div className="tl2">
              {(c.linha || [{ quando: c.quando, txt: 'Pedido enviado' }]).map((l, i) => <div key={i}>{l.txt}<small>{l.quando}</small></div>)}
              {!dec && <div className="pend">Resposta da equipe<small>em até 3 dias</small></div>}
            </div>
            {dec && <>
              <div className={'box ' + (c.resultado === 'aceita' ? 'green' : 'sand')}><b>Decisão:</b> {c.decisao}{c.credito ? <> <b>{brl(c.credito)} creditados.</b></> : null}</div>
              <p className="c-muted" style={{ fontSize: 'calc(12.5px * var(--z))', marginTop: 8 }}>Quem decidiu: {c.quem}</p>
              {c.resultado !== 'aceita' && <button className="why" onClick={() => open('ouvidoria')}><Icon n="flag" size={16} />Não concordo com a decisão</button>}
            </>}
          </div>
        )
      })}
    </>
  )
}

/* ---------- Ouvidoria independente ---------- */
export function Ouvidoria({ s, set, close, toast }) {
  const [tipo, setTipo] = useState('')
  const [txt, setTxt] = useState('')
  const [anon, setAnon] = useState(false)
  const [foto, setFoto] = useState(null)
  const [feito, setFeito] = useState(null)
  const tipos = ['Problema com a agente', 'Problema com a equipe do projeto', 'Pagamento errado ou atrasado', 'Alguém pediu meu PIN ou dinheiro', 'Outro assunto']
  if (feito) return (
    <div className="center">
      <div className="ok"><Icon n="check" size={40} /></div>
      <h1 className="h1" style={{ marginTop: 18 }}>Recebemos seu relato</h1>
      <p className="lead">Protocolo <b>{feito}</b>. {anon ? 'Como é anônimo, guarde o protocolo para acompanhar.' : 'A ouvidoria responde em até 5 dias úteis.'}</p>
      <div className="box green">Este relato vai direto para a {CONFIG.ouvidoria.nome}. A agente não vê o que você escreveu.</div>
      <button className="cta" onClick={close}>Voltar</button>
    </div>
  )
  return (
    <>
      <Back onClick={close} />
      <h1 className="h1">Ouvidoria</h1>
      <p className="lead">Para relatar um problema com a equipe ou com a agente. <b>Não passa pela agente</b>: vai direto para a {CONFIG.ouvidoria.nome}.</p>
      <span className="lbl">Sobre o que é?</span>
      {tipos.map(t => <button key={t} className={'opt' + (tipo === t ? ' on' : '')} onClick={() => setTipo(t)}><span className="radio" />{t}</button>)}
      <label className="lbl" htmlFor="ov">Conte o que aconteceu</label>
      <textarea id="ov" className="in" value={txt} onChange={e => setTxt(e.target.value)} placeholder="O que, quando e onde. Pode ser curto." />
      <span className="lbl">Foto (opcional)</span>
      <FotoInput value={foto} onChange={setFoto} rotulo="Um print ou uma foto que ajude a entender" />
      <button className={'opt' + (anon ? ' on' : '')} onClick={() => setAnon(!anon)} role="switch" aria-checked={anon} style={{ justifyContent: 'space-between' }}><span>Enviar sem me identificar</span><span className={'sw' + (anon ? ' on' : '')} /></button>
      {tipo === 'Alguém pediu meu PIN ou dinheiro' && <div className="box red"><b>Não passe o PIN para ninguém.</b> Se já passou, peça à agente para trocar seu PIN o quanto antes.</div>}
      <button className="cta" disabled={!tipo || txt.trim().length < 5} onClick={() => {
        const { item, outbox } = enfileirar(s, 'ouvidoria', { tipo, texto: txt, anonimo: anon, foto: foto && foto.data }, 'OUV')
        set({ outbox, ouvidoria: [...s.ouvidoria, { protocolo: item.protocolo, tipo, quando: 'agora', status: 'recebida' }] })
        setFeito(item.protocolo)
      }}>Enviar relato</button>
    </>
  )
}

/* ---------- Pesquisa do mês ---------- */
export function Pesquisa({ s, set, close, toast }) {
  const [r, setR] = useState({ prazo: null, ajuda: null, facil: null, texto: '' })
  const Sim = ({ k }) => <div className="acts" style={{ marginTop: 8 }}>{[['sim', 'Sim'], ['nao', 'Não']].map(([v, l]) => <button key={v} className={r[k] === v ? 'p' : 's'} style={r[k] === v ? { background: 'var(--green)', color: '#fff' } : { background: 'var(--card)', color: 'var(--ink)', boxShadow: '0 1px 2px var(--line)' }} onClick={() => setR({ ...r, [k]: v })}>{l}</button>)}</div>
  const Esc = ({ k, lab }) => <div className="scale">{[1, 2, 3, 4, 5].map(n => <button key={n} className={r[k] === n ? 'on' : ''} onClick={() => setR({ ...r, [k]: n })}>{n}<small>{n === 1 ? lab[0] : n === 5 ? lab[1] : ''}</small></button>)}</div>
  return (
    <>
      <Back onClick={close} />
      <h1 className="h1">Como foi {s.pesquisa.mes}?</h1>
      <p className="lead">3 perguntas rápidas. Suas respostas ajudam a melhorar o projeto e entram no relatório de impacto, sem seu nome.</p>
      <div className="card"><b>O dinheiro das entregas chegou no prazo?</b><Sim k="prazo" /></div>
      <div className="card"><b>Quanto o programa ajudou sua família este mês?</b><Esc k="ajuda" lab={['nada', 'muito']} /></div>
      <div className="card"><b>Foi fácil usar o app?</b><Esc k="facil" lab={['difícil', 'fácil']} /></div>
      <label className="lbl" htmlFor="ps">Quer sugerir alguma coisa? (opcional)</label>
      <textarea id="ps" className="in" value={r.texto} onChange={e => setR({ ...r, texto: e.target.value })} />
      <button className="cta" disabled={!r.prazo || !r.ajuda || !r.facil} onClick={() => {
        const { outbox } = enfileirar(s, 'pesquisa', { mes: s.pesquisa.mes, ...r }, 'PES')
        set({ outbox, pesquisa: { ...s.pesquisa, respondida: true, respostas: r } }); close(); toast('Obrigada! Sua resposta foi registrada.')
      }}>Enviar respostas</button>
    </>
  )
}

/* ---------- Como receber avisos ---------- */
export function Canais({ s, set, close, toast }) {
  const c = s.canais
  const tog = async k => {
    if (k === 'app' && !c.app) await pedirPermissaoAvisos()
    const n = { ...c, [k]: !c[k] }
    const { outbox } = enfileirar(s, 'canais', n, 'CAN')
    set({ canais: n, outbox })
  }
  const Row = ({ k, t, d, i }) => <button className="li" onClick={() => tog(k)} role="switch" aria-checked={c[k]}><span className="icb g-green"><Icon n={i} /></span><span className="t">{t}<small>{d}</small></span><span className={'sw' + (c[k] ? ' on' : '')} /></button>
  return (
    <>
      <Back onClick={close} />
      <h1 className="h1">Como quer receber avisos?</h1>
      <p className="lead">Entrega validada, bônus liberado, o que falta e lembretes da agenda.</p>
      <div className="card" style={{ padding: '4px 16px' }}>
        <Row k="app" t="Notificação no celular" d="Aparece mesmo com o app fechado" i="bell" />
        <Row k="whatsapp" t="WhatsApp" d={`No número ${s.familia.chavePix}`} i="chat" />
        <Row k="sms" t="SMS" d="Mensagem de texto comum, funciona em qualquer celular" i="phone" />
      </div>
      <button className="cta line" onClick={async () => { const ok = await avisarNoCelular('Teste de aviso', 'Se você está vendo isto, os avisos estão funcionando.'); toast(ok ? 'Aviso de teste enviado.' : 'Libere as notificações nas configurações do celular.') }}><Icon n="bell" size={18} />Mandar um aviso de teste</button>
      <div className="box sand">Nenhum aviso pede PIN, senha ou dinheiro. Se receber algo assim, é golpe.</div>
    </>
  )
}

/* ---------- Trocar PIN (presencial, com código da agente) ---------- */
export function TrocarPin({ set, close, toast }) {
  const [etapa, setEtapa] = useState('codigo')
  const [cod, setCod] = useState('')
  const [err, setErr] = useState(false)
  const [p1, setP1] = useState('')
  if (etapa === 'novo') return (
    <>
      <Back onClick={close} />
      <h1 className="h1">{p1 ? 'Repita o novo PIN' : 'Crie um PIN novo'}</h1>
      <Pin key={p1 ? 'b' : 'a'} label={p1 ? 'Repita os 4 números' : 'Escolha 4 números'} onDone={v => {
        if (!p1) { if (/^(\d)\1{3}$/.test(v) || v === '1234') return false; setP1(v); return }
        if (v !== p1) { setP1(''); return false }
        set({ pin: v }); toast('PIN trocado. Use o novo PIN a partir de agora.'); close()
      }} />
    </>
  )
  return (
    <>
      <Back onClick={close} />
      <h1 className="h1">Trocar o PIN</h1>
      <p className="lead">Por segurança, a troca é feita com a agente, pessoalmente. Ela gera um código na hora, na sua frente.</p>
      <label className="lbl" htmlFor="tp">Código da agente</label>
      <input id="tp" className="in" inputMode="numeric" maxLength={6} value={cod} onChange={e => { setCod(e.target.value.replace(/\D/g, '')); setErr(false) }} placeholder="4 a 6 números" />
      {err && <div className="box red">Código não confere ou já foi usado. Peça um novo à agente.</div>}
      {CONFIG.DEMO && <div className="box sand">No teste, use o código <b>{CONFIG.codigoDemo}</b>.</div>}
      <button className="cta" disabled={cod.length < 4} onClick={async () => (await validarCodigoTrocaPin(cod)) ? setEtapa('novo') : setErr(true)}>Continuar</button>
    </>
  )
}
