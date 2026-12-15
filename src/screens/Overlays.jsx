import { useState } from 'react'
import Icon from '../components/Icon.jsx'
import Pin from '../components/Pin.jsx'
import FotoInput from '../components/FotoInput.jsx'
import { CONFIG } from '../config.js'
import { brl, kg, useOnline } from '../lib/core.js'
import { enfileirar } from '../lib/extras.js'
import { novaChave, novoIdBanco } from '../lib/api.js'
import { meses, resumo } from '../lib/periodo.js'
import Lugar, { MATERIAIS } from '../components/Lugar.jsx'

const Back = ({ onClick, label = 'Voltar' }) => <button className="bk" onClick={onClick}><Icon n="back" size={18} />{label}</button>

/* ---------- Saque ---------- */
export function Saque({ s, set, close, toast }) {
  const [valor, setValor] = useState(s.saldo)
  const [etapa, setEtapa] = useState('valor') // valor | confirma | pin | ok
  const [comp] = useState('PX-' + Date.now().toString().slice(-8))
  if (etapa === 'ok') return (
    <div className="center">
      <div className="ok"><Icon n="check" size={40} /></div>
      <h1 className="h1" style={{ marginTop: 18 }}>Pronto, {s.familia.apelido}!</h1>
      <p className="lead">{brl(valor)} {CONFIG.DEMO ? 'seriam enviados' : 'foram enviados'} para a sua conta pelo Pix.</p>
      {CONFIG.DEMO && <div className="box aviso">Isto é um teste. Nenhum dinheiro de verdade foi movimentado.</div>}
      <div className="card" style={{ textAlign: 'left', padding: '4px 16px' }}>
        <div className="kv"><span>Para</span><b>Chave {s.familia.chavePix}</b></div>
        <div className="kv"><span>Quando</span><b>Agora</b></div>
        <div className="kv"><span>Comprovante</span><b className="mono">{comp}</b></div>
      </div>
      <button className="cta" onClick={close}>Voltar ao início</button>
    </div>
  )
  if (etapa === 'pin') return (
    <>
      <Back onClick={() => setEtapa('valor')} />
      <h1 className="h1">Confirme com seu PIN</h1>
      <p className="lead">Sacar {brl(valor)} para {s.familia.chavePix}.</p>
      <Pin onDone={v => {
        if (v !== s.pin) return false
        set({ saldo: +(s.saldo - valor).toFixed(2), movimentos: [{ id: 'm' + Date.now(), tipo: 'saque', titulo: 'Saque no Pix', detalhe: 'agora · para sua conta', valor: -valor }, ...s.movimentos] })
        setEtapa('ok')
      }} />
    </>
  )
  if (etapa === 'confirma') return (
    <>
      <Back onClick={() => setEtapa('valor')} />
      <div className="ok"><Icon n="shield" size={38} /></div>
      <h1 className="h1 center" style={{ marginTop: 16 }}>É você mesma fazendo este saque?</h1>
      <p className="lead center">Saques acima de {brl(CONFIG.limiteConfirmacaoSaque)} pedem uma confirmação a mais.</p>
      <div className="box aviso"><b>Alguém está pedindo para você sacar ou passar o PIN?</b> Pare agora e fale com a agente {CONFIG.agente.nome}. O projeto nunca pede isso.</div>
      <button className="cta" onClick={() => setEtapa('pin')}>Sim, sou eu</button>
      <button className="cta line" onClick={() => { close(); toast('Saque cancelado. Seu dinheiro continua na conta.') }}>Não, cancelar</button>
    </>
  )
  const opts = [[s.saldo, 'Tudo'], [Math.floor(s.saldo / 2), 'Metade'], [100, 'R$ 100'], [50, 'R$ 50']].filter(o => o[0] > 0 && o[0] <= s.saldo)
  return (
    <>
      <Back onClick={close} />
      <h1 className="h1">Sacar no Pix</h1>
      <div className="amt"><small>Quanto você quer sacar</small><div className="v">{brl(valor)}</div><small>Você tem {brl(s.saldo)}</small></div>
      <div className="chips">{opts.map(([v, l]) => <button key={l} className={'chip' + (valor === v ? ' on' : '')} onClick={() => setValor(v)}>{l}</button>)}</div>
      <div className="card" style={{ padding: '4px 16px' }}>
        <div className="kv"><span>Chave Pix</span><b>{s.familia.chavePix}</b></div>
        <div className="kv"><span>Taxa</span><b>Grátis</b></div>
      </div>
      <button className="cta" disabled={valor <= 0} onClick={() => setEtapa(valor > CONFIG.limiteConfirmacaoSaque ? 'confirma' : 'pin')}>Continuar</button>
      <button className="cta ghost" onClick={() => { const { outbox } = enfileirar(s, 'pedido', { tipo: 'saque_assistido', valor }, 'SAQ'); set({ outbox }); close(); toast(`Pedido enviado. A agente ${CONFIG.agente.nome} vai combinar o saque assistido com você.`) }}><Icon n="people" size={18} />Não tenho Pix: sacar com a agente</button>
    </>
  )
}

/* ---------- Detalhe da entrega + contestação ---------- */
export function EntregaSheet({ s, set, id, close, toast }) {
  const e = s.entregas.find(x => x.id === id)
  const c = s.contestacoes.find(x => x.entrega === id)
  const [modo, setModo] = useState('ver')
  const [motivo, setMotivo] = useState('')
  const [txt, setTxt] = useState('')
  const [foto, setFoto] = useState(null)
  const pill = { validada: ['g-green', 'Validada'], conferindo: ['g-espera', 'Conferindo'], recusada: ['g-red', c ? 'Em revisão' : 'Recusada'] }[e.status]
  if (modo === 'contestar') {
    const motivos = e.status === 'recusada'
      ? ['A foto é desta entrega, não é repetida', 'O peso estava certo', 'Entreguei em outro ponto', 'Outro motivo']
      : ['O peso está diferente do que entreguei', 'O material está errado', 'O valor está errado', 'Outro motivo']
    return (
      <>
        <h2 className="h1" style={{ fontSize: 'calc(24px * var(--z))' }}>Pedir revisão</h2>
        <p className="lead">Uma pessoa da equipe olha de novo, com calma. Nada muda na sua conta enquanto isso.</p>
        {motivos.map(m => <button key={m} className={'opt' + (motivo === m ? ' on' : '')} onClick={() => setMotivo(m)} aria-pressed={motivo === m}><span className="radio" />{m}</button>)}
        <label className="lbl" htmlFor="ct">Quer contar mais? (opcional)</label>
        <textarea id="ct" className="in" value={txt} onChange={ev => setTxt(ev.target.value)} maxLength={300} placeholder="Ex.: entreguei junto com minha vizinha às 9h" />
        <span className="lbl">Tem uma foto que ajuda? (opcional)</span>
        <FotoInput value={foto} onChange={setFoto} rotulo="Ex.: a sacola, a balança ou o recibo do ponto" />
        <button className="cta" disabled={!motivo} onClick={() => {
          const { item, outbox } = enfileirar(s, 'revisao', { entrega: id, motivo, texto: txt, foto: foto && foto.data, chave: novaChave(), idBanco: novoIdBanco(), desc: `${kg(e.kg)} de ${e.material}, ${e.data}` }, 'REV')
          set({ outbox, contestacoes: [...s.contestacoes, { id: item.id, entrega: id, protocolo: item.protocolo, chave: item.payload.chave, motivo, texto: txt, quando: 'agora', status: 'em análise', linha: [{ quando: 'agora', txt: 'Pedido enviado' }] }] })
          close(); toast(`Pedido enviado. Protocolo ${item.protocolo}. Resposta em até 3 dias.`)
        }}>Enviar pedido</button>
        <button className="cta line" onClick={() => setModo('ver')}>Voltar</button>
      </>
    )
  }
  return (
    <>
      <div className="row2" style={{ alignItems: 'center' }}><b style={{ fontSize: 'calc(18px * var(--z))' }}>{kg(e.kg)} de {e.material}</b><span className={'tag ' + pill[0]}>{pill[1]}</span></div>
      <p className="lead">{e.data} · {e.local}</p>
      {e.foto ? <div className="photo real"><img src={e.foto} alt="Foto da sua sacola" /></div> : <div className="photo">Foto da sua sacola · prova {e.hash}</div>}
      {e.fila && <div className="box aviso">Esta entrega está guardada no celular e vai ser enviada quando tiver internet.</div>}
      {e.status === 'recusada' && !c && <div className="box red"><b>Por que foi recusada:</b> {e.motivo}</div>}
      {c && c.status !== 'decidida' && <div className="box aviso"><b>Revisão pedida:</b> {c.motivo}. A equipe responde em até 3 dias. Protocolo {c.protocolo}.</div>}
      {c && c.status === 'decidida' && <div className={'box ' + (c.resultado === 'aceita' ? 'green' : 'nota')}><b>{c.resultado === 'respondida' ? 'Resposta da equipe' : c.resultado === 'aceita' ? 'Revisão aceita' : 'Revisão não aceita'}:</b> {c.decisao} <br /><small>Quem decidiu: {c.quem}</small></div>}
      {e.status === 'conferindo' && <div className="box aviso">A equipe está conferindo esta entrega. Costuma levar até 2 dias.</div>}
      <div className="kv"><span>Peso conferido</span><b>{kg(e.kg)}</b></div>
      <div className="kv"><span>Validado por</span><b>{e.validador || 'em andamento'}</b></div>
      <div className="kv"><span>Você recebeu</span><b className={e.status === 'validada' ? 'c-work' : ''}>{e.status !== 'validada' ? 'ainda não' : e.valor == null ? 'veja no extrato' : '+' + brl(e.valor)}</b></div>
      {e.status === 'validada' && <div className="box nota">Sua parte é 60% do que esta entrega gerou quando o relatório foi vendido. Os outros 40% vão para o bônus das crianças e para a operação.</div>}
      {e.naoFoi && <div className="box red">O servidor não aceitou esta entrega. Veja o aviso na tela Início.</div>}
      {!c && e.status !== 'conferindo' && <button className="cta line" onClick={() => setModo('contestar')}><Icon n="flag" size={18} />Não concordo</button>}
      <button className="cta ghost" onClick={close}>Fechar</button>
    </>
  )
}

/* ---------- Avisos ---------- */
export function Avisos({ s, set, close }) {
  const cor = { ok: 'g-green', atencao: 'g-espera', bonus: 'g-bonus', agenda: 'g-gray' }
  const ic = { ok: 'check', atencao: 'clock', bonus: 'gift', agenda: 'pin' }
  return (
    <>
      <Back onClick={() => { set({ avisos: s.avisos.map(a => ({ ...a, lido: true })), avisosLidos: Object.fromEntries(s.avisos.map(a => [a.id, true])) }); close() }} />
      <h1 className="h1">Avisos</h1>
      <p className="lead">{CONFIG.DEMO ? 'Também chegam por mensagem no seu celular, se você autorizou.' : 'Recados da equipe para a sua família.'}</p>
      <div className="card" style={{ padding: '4px 16px' }}>
        {!s.avisos.length && <p className="lead" style={{ padding: '10px 0' }}>Nenhum aviso por enquanto.</p>}
        {s.avisos.map(a => (
          <div className="li" key={a.id} style={{ alignItems: 'flex-start' }}>
            <span className={'icb ' + (cor[a.tipo] || 'g-gray')}><Icon n={ic[a.tipo] || 'bell'} /></span>
            <span className="t">{a.titulo}{!a.lido && <span className="demo" style={{ marginLeft: 8, padding: '2px 7px' }}>novo</span>}<small style={{ fontSize: 'calc(13.5px * var(--z))' }}>{a.texto}</small><small>{a.quando}</small></span>
          </div>
        ))}
      </div>
    </>
  )
}

/* ---------- Privacidade e autorizações ---------- */
export function Privacidade({ s, set, close, toast }) {
  const [confirma, setConfirma] = useState(null)
  /* A equipe precisa saber: a mudança vai como pedido, e é ela que aplica no painel. */
  const mudar = (k, on) => {
    const { outbox } = enfileirar(s, 'pedido', { tipo: 'autorizacao', autorizacao: k, ligada: on }, 'AUT')
    set({ outbox, consentimentos: { ...s.consentimentos, [k]: { ...s.consentimentos[k], on } } })
  }
  const tog = k => {
    const c = s.consentimentos[k]
    if (c.obrigatorio) { toast('Este é necessário para você receber. Para sair do programa, fale com a agente.'); return }
    if (c.on) { setConfirma(k); return }
    mudar(k, true)
  }
  return (
    <>
      <Back onClick={close} />
      <h1 className="h1">Meus dados e autorizações</h1>
      <p className="lead">Você decide. Desligar não apaga o que já foi pago.</p>
      <div className="card" style={{ padding: '4px 16px' }}>
        {Object.entries(s.consentimentos).map(([k, c]) => (
          <button className="li" key={k} onClick={() => tog(k)} role="switch" aria-checked={c.on}>
            <span className="t">{c.titulo}<small>{c.texto}</small></span>
            <span className={'sw' + (c.on ? ' on' : '') + (c.obrigatorio ? ' lock' : '')} />
          </button>
        ))}
      </div>
      {confirma && (
        <div className="box aviso">
          <b>Desligar "{s.consentimentos[confirma].titulo}"?</b>
          {confirma === 'filhos' && ' Sem essa autorização, a equipe do Raízes não confere as comprovações e o bônus dos filhos para de ser liberado. O que já está guardado não se perde.'}
          {confirma === 'avisos' && ' Você deixa de receber mensagens. Continua vendo tudo no app.'}
          {confirma === 'fotos' && ' Sem a foto, as próximas entregas precisam ser conferidas pessoalmente pela agente.'}
          <div className="acts" style={{ marginTop: 12 }}>
            <button onClick={() => setConfirma(null)}>Manter</button>
            <button className="sair" onClick={() => { mudar(confirma, false); setConfirma(null); toast('Autorização desligada. A equipe vai ser avisada.') }}>Desligar</button>
          </div>
        </div>
      )}
      <div className="sec">Quem vê o quê</div>
      <div className="card" style={{ padding: '4px 16px' }}>
        <div className="kv"><span>Você</span><b>tudo da sua conta</b></div>
        <div className="kv"><span>Agente do Raízes</span><b>seu cadastro e se os filhos estão em dia</b></div>
        <div className="kv"><span>Equipe do projeto</span><b>suas entregas por um código, sem seu nome</b></div>
        <div className="kv"><span>Público na blockchain</span><b>só totais, nunca dados pessoais</b></div>
      </div>
      <button className="cta line" onClick={() => window.open(CONFIG.politicaUrl, '_blank')}>Ler a política de privacidade</button>
      <button className="cta danger" onClick={() => { if (!confirm('Enviar o pedido para apagar seus dados? A equipe fala com você antes de apagar.')) return; const { outbox, item } = enfileirar(s, 'exclusao', {}, 'EXC'); set({ outbox }); toast(`Pedido registrado. Protocolo ${item.protocolo}.`) }}>Pedir para apagar meus dados</button>
    </>
  )
}

/* ---------- Por que recebi ---------- */
export function Porque({ s, close }) {
  const r = resumo(s)
  return (
    <>
      <Back onClick={close} />
      <h1 className="h1">Como seu dinheiro é calculado</h1>
      <p className="lead">{CONFIG.DEMO ? 'Sem letra miúda.' : `Valores de ${meses()[0].nome}.`}</p>
      <div className="card">
        <b>Pelo seu trabalho: {brl(r.coleta)}</b>
        <p className="lead">Quando o material que você entregou é validado, ele vira um relatório vendido para empresas e turistas. De cada venda, <b>60% vai direto para quem coletou</b>, sem condição nenhuma.</p>
      </div>
      <div className="card">
        <b>Bônus dos filhos: {brl(r.bonus)}</b>
        <p className="lead">Outros 25% formam o Fundo Infância. Cada filho com vacina, matrícula e frequência em dia garante <b>R$ 30 por mês</b>. Se faltar algo, o valor fica guardado até ficar em dia.</p>
      </div>
      <div className="card">
        <b>Os 15% restantes</b>
        <p className="lead">Pagam a conferência das entregas, a logística da coleta e o sistema que deixa tudo registrado.</p>
      </div>
      <div className="box green">Nenhuma pessoa decide sozinha: a divisão é feita automaticamente, e a liberação do bônus precisa de duas de três assinaturas, uma delas da comunidade.</div>
    </>
  )
}

/* ---------- Falar com a agente ---------- */
export function Agente({ s, set, close, toast }) {
  const wa = CONFIG.whatsappAgente
  return (
    <>
      <Back onClick={close} />
      <div className="av" style={{ width: 64, height: 64, fontSize: 22, marginTop: 8 }}>{CONFIG.DEMO ? CONFIG.agente.nome[0] : 'A'}</div>
      <h1 className="h1">Falar com a {CONFIG.DEMO ? CONFIG.agente.nome : 'agente'}</h1>
      <p className="lead">{CONFIG.DEMO ? CONFIG.agente.papel : 'Agente do Raízes do Futuro'}. Ela ajuda com entregas, bônus, saque e acesso ao app.</p>
      {wa && <button className="cta" onClick={() => window.open(`https://wa.me/${wa}`, '_blank')}><Icon n="chat" size={18} />Mandar mensagem no WhatsApp</button>}
      {CONFIG.telefoneSuporte && <button className="cta line" onClick={() => window.open(`tel:${CONFIG.telefoneSuporte.replace(/\D/g, '')}`)}><Icon n="phone" size={18} />Ligar {CONFIG.telefoneSuporte}</button>}
      <button className="cta line" onClick={() => { const { outbox } = enfileirar(s, 'pedido', { tipo: 'saque_assistido' }, 'SAQ'); set({ outbox }); close(); toast('Pedido de saque assistido enviado.') }}><Icon n="pix" size={18} />Quero sacar com a ajuda dela</button>
      <button className={'cta ' + (wa ? 'ghost' : '')} onClick={() => { const { outbox } = enfileirar(s, 'pedido', { tipo: 'contato_agente' }, 'AGE'); set({ outbox }); close(); toast(`Pedido enviado. A ${CONFIG.DEMO ? CONFIG.agente.nome : 'agente'} vai te procurar em até 1 dia.`) }}><Icon n="people" size={18} />Pedir que ela me procure</button>
      <div className="box aviso" style={{ marginTop: 18 }}><b>Cuidado com golpes.</b> A agente nunca pede seu PIN nem pede para você transferir dinheiro.</div>
    </>
  )
}

/* ---------- Registrar entrega com foto ---------- */
export function NovaEntrega({ s, set, close, go, toast }) {
  const online = useOnline()
  const [foto, setFoto] = useState(null)
  const [mat, setMat] = useState('')
  const [peso, setPeso] = useState('')
  const [local, setLocal] = useState('')
  const [ok, setOk] = useState(false)
  const p = parseFloat(String(peso).replace(',', '.')) || 0
  const pronto = foto && mat && p > 0 && p <= 500 && local.trim().length > 1
  const step = d => setPeso(String(Math.max(0, +(p + d).toFixed(1))).replace('.', ','))
  if (ok) return (
    <div className="center">
      <div className="ok"><Icon n="check" size={40} /></div>
      <h1 className="h1" style={{ marginTop: 18 }}>Entrega registrada!</h1>
      <p className="lead">{online ? 'Agora a equipe confere a foto e o peso. Costuma levar até 2 dias. Você recebe um aviso quando for validada.' : 'Você está sem internet. A entrega ficou guardada no celular e vai sozinha quando o sinal voltar.'}</p>
      <div className="card" style={{ textAlign: 'left', padding: '4px 16px' }}>
        <div className="kv"><span>Material</span><b>{mat}</b></div>
        <div className="kv"><span>Peso</span><b>{kg(p)}</b></div>
        <div className="kv"><span>Local</span><b>{local}</b></div>
        <div className="kv"><span>Prova da foto</span><b className="mono">{foto.hash}</b></div>
      </div>
      <button className="cta" onClick={() => go('entregas')}>Ver minhas entregas</button>
    </div>
  )
  return (
    <>
      <button className="bk" onClick={close}><Icon n="back" size={18} />Voltar</button>
      <h1 className="h1">Registrar entrega</h1>
      <p className="lead">Faça na hora, com a sacola na mão. Leva menos de um minuto.</p>
      <span className="lbl">1. Foto da sacola</span>
      <FotoInput value={foto} onChange={setFoto} rotulo="Mostre a sacola inteira, de perto" />
      <span className="lbl">2. Material</span>
      <div className="chipsl">{MATERIAIS.map(m => <button key={m} className={'chip' + (mat === m ? ' on' : '')} onClick={() => setMat(m)} aria-pressed={mat === m}>{m}</button>)}</div>
      <span className="lbl">3. Peso (kg)</span>
      <div className="numin"><button onClick={() => step(-0.5)} aria-label="Menos meio quilo">−</button><input inputMode="decimal" value={peso} onChange={e => setPeso(e.target.value.replace(/[^0-9,.]/g, ''))} placeholder="0,0" aria-label="Peso em quilos" /><button onClick={() => step(0.5)} aria-label="Mais meio quilo">+</button></div>
      <p className="c-muted" style={{ fontSize: 'calc(12.5px * var(--z))', marginTop: 8 }}>Use o peso da balança do ponto. A equipe confere depois.</p>
      <span className="lbl">4. Onde você coletou</span>
      <Lugar value={local} onChange={setLocal} usados={s.entregas.map(e => e.local)} />
      {!online && <div className="box aviso">Sem internet agora. Pode registrar: a entrega fica guardada e é enviada depois.</div>}
      <button className="cta" disabled={!pronto} onClick={() => {
        const hoje = new Date(); const d = String(hoje.getDate()).padStart(2, '0') + '/' + String(hoje.getMonth() + 1).padStart(2, '0')
        const { item, outbox } = enfileirar(s, 'entrega', { material: mat, kg: p, local: local.trim(), hash: foto.hash, foto: foto.data }, 'ENT')
        set({ outbox, entregas: [{ id: item.id, data: d, mes: hoje.getMonth() + 1, ano: hoje.getFullYear(), material: mat, kg: p, local: local.trim(), valor: 0, status: 'conferindo', validador: '', hash: foto.hash, foto: foto.data, fila: true }, ...s.entregas] })
        setOk(true)
      }}>{pronto ? 'Enviar entrega' : 'Complete os 4 passos'}</button>
    </>
  )
}
