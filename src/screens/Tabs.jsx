import { useState } from 'react'
import Icon from '../components/Icon.jsx'
import { CONFIG } from '../config.js'
import { brl, kg, falar, pararFala } from '../lib/core.js'
import { meses, resumo, situacao } from '../lib/periodo.js'
import Recusados from '../components/Recusados.jsx'

const Ring = ({ p }) => {
  const r = 23, c = 2 * Math.PI * r
  return (
    <svg width="56" height="56" viewBox="0 0 56 56" style={{ flex: '0 0 56px' }} aria-label={`${Math.round(p * 100)} por cento`}>
      <circle cx="28" cy="28" r={r} fill="none" stroke="var(--apagado)" strokeWidth="6" />
      <circle cx="28" cy="28" r={r} fill="none" stroke="var(--broto)" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${c * p} ${c}`} transform="rotate(-90 28 28)" />
      <text x="28" y="32" textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--ink)">{Math.round(p * 100)}%</text>
    </svg>
  )
}
const money = (s, v) => s.esconder ? 'R$ ••••' : brl(v)
export function Home({ s, set, go, open }) {
  const [fala, setFala] = useState(false)
  const r = resumo(s); const tot = r.coleta + r.bonus
  const mesNome = meses()[0].nome
  const h = new Date().getHours()
  const ola = CONFIG.DEMO || h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
  const cond = s.condicoesMes || []
  const emDia = cond.filter(c => situacao(c.status) === 'ok').length
  const naoLidos = s.avisos.filter(a => !a.lido).length
  const falta = s.filhos.filter(f => f.freq < f.dias)
  const ouvir = async () => {
    if (fala) { await pararFala(); setFala(false); return }
    setFala(true)
    await falar(`${s.familia.apelido ? s.familia.apelido + ', você' : 'Você'} tem ${Math.floor(s.saldo)} reais na sua conta. Em ${mesNome}, você recebeu ${Math.round(r.coleta)} reais pelo seu trabalho e ${Math.round(r.bonus)} reais de bônus dos filhos. ${!CONFIG.DEMO ? '' : falta.length ? falta.map(f => `${f.nome} precisa de mais ${f.dias - f.freq} dias de aula para o bônus voltar.`).join(' ') : 'Os bônus estão todos em dia.'}`)
    setFala(false)
  }
  return (
    <>
      {s.semAcesso && <div className="box aviso"><b>Seu cadastro não está ativo neste celular.</b> Isso acontece quando a autorização vence ou é retirada. Procure a agente do Raízes para renovar.</div>}
      <div className="top">
        <div className="hi">{ola},<b>{s.familia.nome || s.familia.id || 'família'}</b></div>
        <button className="round" onClick={() => open('avisos')} aria-label={`Avisos, ${naoLidos} novos`}><Icon n="bell" />{naoLidos > 0 && <span className="dot" />}</button>
      </div>
      {CONFIG.DEMO && <span className="demo" style={{ marginTop: 10 }}><Icon n="info" size={14} />Teste: valores de exemplo, nenhum dinheiro real</span>}
      {(s.outbox || []).length > 0 && <div className="box aviso queue"><Icon n="clock" size={18} /><span><b>{s.outbox.length} {s.outbox.length === 1 ? 'envio esperando' : 'envios esperando'} internet.</b> Vão sozinhos quando o sinal voltar.</span></div>}
      <Recusados s={s} set={set} />
      <section className="bal" aria-label="Seu dinheiro">
        <div className="bal-h">Seu dinheiro<button className="pill-w" onClick={() => set({ esconder: !s.esconder })}><Icon n={s.esconder ? 'eye' : 'eyeoff'} size={14} />{s.esconder ? 'Mostrar' : 'Esconder'}</button></div>
        <div className="v">{money(s, s.saldo)}</div>
        <div className="u">A conta é sua. Ninguém mexe nela sem você.</div>
        <div className="acts">
          <button className="p" onClick={() => CONFIG.SAQUE_NO_APP ? open('saque') : open('agente')}><Icon n="pix" size={18} />{CONFIG.SAQUE_NO_APP ? 'Sacar' : 'Sacar com a agente'}</button>
          <button className={'s' + (fala ? ' speaking' : '')} onClick={ouvir}><Icon n={fala ? 'stop' : 'sound'} size={18} />{fala ? 'Parar' : 'Ouvir'}</button>
        </div>
      </section>

      <div className="sec">Você recebeu em {mesNome}</div>
      <div className="card">
        <div className="row2" style={{ alignItems: 'baseline' }}><b className="num" style={{ fontSize: 'calc(26px * var(--z))' }}>{money(s, tot)}</b><span className="c-muted" style={{ fontSize: 'calc(12.5px * var(--z))' }}>{kg(r.kgMes)} entregues</span></div>
        {tot > 0 && <div className="split"><i className="trab" style={{ width: `${r.coleta / tot * 100}%` }} /><i className="bon" style={{ width: `${r.bonus / tot * 100}%` }} /></div>}
        <div className="leg"><span><i className="dotc trab" />Pelo seu trabalho</span><b>{money(s, r.coleta)}</b></div>
        <div className="leg"><span><i className="dotc bon" />Bônus dos filhos</span><b>{money(s, r.bonus)}</b></div>
        {r.guardado > 0 && <div className="leg"><span><i className="dotc guar" />Guardado para depois</span><b className="c-bonus">{money(s, r.guardado)}</b></div>}
        <button className="why" onClick={() => open('porque')}><Icon n="info" size={16} />Por que recebi esses valores?</button>
      </div>

      {!s.semAcesso && !(s.pesquisa.respondida && (CONFIG.DEMO || s.pesquisa.mes === mesNome)) && <button className="card tap next" onClick={() => open('pesquisa')} style={{ background: 'var(--green-s)' }}><span className="icb g-green" style={{ background: 'var(--card)' }}><Icon n="chat" /></span><div><b>{CONFIG.DEMO ? 'Como foi' : 'Como está sendo'} {mesNome}?</b><p>3 perguntas rápidas para melhorar o projeto.</p></div></button>}
      <div className="sec">Próximo bônus <button onClick={() => go('filhos')}>Ver filhos</button></div>
      {!CONFIG.DEMO ? <button className="card tap next" onClick={() => go('filhos')}>
        {cond.length > 0 && <Ring p={emDia / cond.length} />}
        <div><b>{cond.length ? `${emDia} de ${cond.length} ${cond.length === 1 ? 'compromisso' : 'compromissos'} em dia` : 'Sem compromissos registrados'}</b><p>{cond.length ? cond.filter(c => situacao(c.status) !== 'ok').map(c => c.nome).join(', ') || 'Tudo certo este mês.' : 'A equipe ainda não registrou os deste mês.'}</p></div>
      </button> : <button className="card tap next" onClick={() => go('filhos')}>
        <Ring p={s.filhos.reduce((a, f) => a + f.freq, 0) / s.filhos.reduce((a, f) => a + f.dias, 0)} />
        <div><b>{brl(s.filhos.length * 30)} em 21/10</b><p>{falta.length ? `${s.filhos.filter(f => f.freq >= f.dias).map(f => f.nome).join(' e ')} com tudo em dia. ${falta.map(f => `${f.nome} precisa de mais ${f.dias - f.freq} dias de aula.`).join(' ')}` : 'Todos os filhos em dia.'}</p></div>
      </button>}

      {s.agenda[0] && <><div className="sec">Na agenda <button onClick={() => go('agenda')}>Ver agenda</button></div>
      <button className="card tap ev" onClick={() => go('agenda')}><div className="date"><b>{s.agenda[0].dia}</b><small>{s.agenda[0].mes}</small></div><div><b>{s.agenda[0].titulo}</b><p className="lead" style={{ marginTop: 2 }}>{[s.agenda[0].semana, s.agenda[0].hora].filter(Boolean).join(', ')}{s.agenda[0].local && ' · ' + s.agenda[0].local}</p></div></button></>}
      <div className="sec">Últimas movimentações <button onClick={() => open('extrato')}>Ver extrato</button></div>
      <div className="card" style={{ padding: '4px 16px' }}>
        {!s.movimentos.length && <p className="lead" style={{ padding: '10px 0' }}>Nenhuma movimentação ainda.</p>}
        {s.movimentos.slice(0, 8).map(m => (
          <div className="li" key={m.id}>
            <span className={'icb ' + (m.tipo === 'entrega' ? 'g-green' : m.tipo === 'saque' ? 'g-gray' : m.guardado ? 'g-espera' : 'g-bonus')}><Icon n={m.tipo === 'entrega' ? 'bag' : m.tipo === 'saque' ? 'out' : m.guardado ? 'clock' : 'gift'} /></span>
            <span className="t">{m.titulo}<small>{m.detalhe}</small></span>
            <span className={'m ' + (m.valor < 0 ? '' : m.guardado ? 'c-bonus' : m.tipo === 'entrega' ? 'c-work' : 'c-bonus')}>{m.valor < 0 ? '−' : m.guardado ? '' : '+'}{money(s, m.valor)}{m.guardado && <small>guardado</small>}</span>
          </div>
        ))}
      </div>
      <div className="box aviso" style={{ display: 'flex', gap: 10 }}><Icon n="shield" size={20} /><span><b>Ninguém do projeto pede seu PIN.</b> Se alguém pedir, desconfie e fale com a agente{CONFIG.DEMO && ' ' + CONFIG.agente.nome}.</span></div>
    </>
  )
}

export function Entregas({ s, sheet, open }) {
  const r = resumo(s)
  const st = { validada: ['g-green', 'c-work'], conferindo: ['g-espera', 'c-muted'], recusada: ['g-red', 'c-red'] }
  return (
    <>
      <h1 className="h1">Suas entregas</h1>
      <p className="lead">{CONFIG.DEMO ? 'Cada entrega validada vira dinheiro na sua conta. Isso depende só do seu trabalho.' : 'Depois de validada, sua parte entra na conta quando o material é vendido.'}</p>
      <button className="fab" onClick={() => open('nova')}><Icon n="camera" size={22} />Registrar entrega com foto</button>
      <div className="card row2">
        <div className="kpi"><small>Em {meses()[0].nome}</small><b>{kg(r.kgMes)}</b></div>
        <div className="kpi" style={{ textAlign: 'right' }}><small>Você recebeu</small><b className="c-work">{money(s, r.coleta)}</b></div>
      </div>
      <div className="card" style={{ padding: '4px 16px' }}>
        {!s.entregas.length && <p className="lead" style={{ padding: '10px 0' }}>Nenhuma entrega ainda.</p>}
        {s.entregas.map(e => {
          const c = s.contestacoes.find(x => x.entrega === e.id)
          return (
            <button className="li" key={e.id} onClick={() => sheet({ t: 'entrega', id: e.id })}>
              <span className={'icb ' + st[e.status][0]}><Icon n="bag" /></span>
              <span className="t">{kg(e.kg)} de {e.material}<small>{e.data} · {e.local}</small></span>
              <span className={'m ' + st[e.status][1]}>{e.naoFoi ? 'Não enviada' : c && c.status !== 'decidida' && !CONFIG.DEMO ? 'Em revisão' : e.status === 'validada' ? (e.valor == null ? 'Validada' : '+' + money(s, e.valor)) : e.status === 'conferindo' ? 'Conferindo' : c ? 'Em revisão' : 'Recusada'}</span>
            </button>
          )
        })}
      </div>
      <div className="box nota">Toque numa entrega para ver a prova: foto, peso e quem validou. Se não concordar com algo, você pode pedir revisão.</div>
    </>
  )
}

export function Filhos({ s, open }) {
  return (
    <>
      <h1 className="h1">Seus filhos</h1>
      <p className="lead">Quando vacina, matrícula e frequência estão em dia, cada filho garante R$ 30 por mês de bônus.</p>
      {!CONFIG.DEMO && (
        <div className="card kid">
          <h3>Compromissos do mês<span className={'tag ' + (s.condicoesMes.length && s.condicoesMes.every(c => situacao(c.status) === 'ok') ? 'g-green' : 'g-espera')}>{s.familia.criancas || 0} {s.familia.criancas === 1 ? 'criança' : 'crianças'}</span></h3>
          {s.condicoesMes.length === 0 && <p className="lead">A equipe ainda não registrou os compromissos deste mês.</p>}
          {s.condicoesMes.map(c => {
            const st = situacao(c.status), ok = st === 'ok'
            return <div className="cm" key={c.id}><span className={'icb ' + (ok ? 'g-green' : 'g-espera')} style={{ width: 28, height: 28, flex: '0 0 28px', borderRadius: '50%' }}><Icon n={ok ? 'check' : 'clock'} size={15} /></span><span className="x">{c.nome}</span><em>{ok ? 'em dia' : st === 'conferindo' ? 'em conferência' : 'pendente'}</em></div>
          })}
          {s.bonusGuardado > 0 && <div className="box green"><b>{brl(s.bonusGuardado)} guardados.</b> O valor não se perde: é liberado depois das assinaturas do cofre.</div>}
        </div>
      )}
      {s.filhos.map(f => {
        const ok = f.vacina && f.matricula && f.freq >= f.dias
        const Ok = () => <span className="icb g-green" style={{ width: 28, height: 28, flex: '0 0 28px', borderRadius: '50%' }}><Icon n="check" size={15} /></span>
        const Wait = () => <span className="icb g-espera" style={{ width: 28, height: 28, flex: '0 0 28px', borderRadius: '50%' }}><Icon n="clock" size={15} /></span>
        return (
          <div className="card kid" key={f.id}>
            <h3><span className="av">{f.ini}</span>{f.nome}<span className={'tag ' + (ok ? 'g-green' : 'g-espera')}>{ok ? 'Tudo em dia' : 'Falta pouco'}</span></h3>
            <div className="cm">{f.vacina ? <Ok /> : <Wait />}<span className="x">Vacinação</span><em>{f.vacina ? 'em dia' : 'pendente'}</em></div>
            <div className="cm">{f.matricula ? <Ok /> : <Wait />}<span className="x">Matrícula</span><em>{f.matricula ? 'confirmada' : 'pendente'}</em></div>
            <div className="cm">{f.freq >= f.dias ? <Ok /> : <Wait />}<span className="x">Frequência na escola<div className="bar"><i style={{ width: `${f.freq / f.dias * 100}%`, background: f.freq >= f.dias ? 'var(--mata)' : 'var(--broto)' }} /></div></span><em>{f.freq} de {f.dias} dias</em></div>
            {!ok && <div className="box aviso">Faltam {f.dias - f.freq} dias de aula até 15/10 para o bônus de {f.nome} voltar.</div>}
            {f.reservado > 0 && <div className="box green"><b>{brl(f.reservado)} guardados para {f.nome}.</b> O valor não se perde: é liberado quando a frequência voltar.</div>}
          </div>
        )
      })}
      <div className="box nota"><b>Seu pagamento da coleta está garantido.</b> O bônus é um extra para os filhos e não mexe no que você ganha trabalhando.</div>
      <div className="box green">Quem confere é a equipe do Raízes, pessoalmente. Os documentos dos seus filhos não ficam no aplicativo.</div>
      <button className="cta ghost" onClick={() => open('agente')}><Icon n="chat" size={18} />Tenho dúvida sobre o bônus</button>
    </>
  )
}

export function Ajuda({ s, set, open, sair }) {
  const [q, setQ] = useState(null)
  const faq = [
    ['Quando cai o dinheiro da entrega?', CONFIG.DEMO ? 'Assim que a entrega é validada, em até 2 dias. Você recebe um aviso.' : 'A equipe confere a entrega e, quando o material é vendido, sua parte entra na conta. Você vê tudo no extrato.'],
    ['E se eu não tiver internet?', 'O app mostra o último saldo salvo e envia tudo quando o sinal voltar.'],
    ['Alguém pode mexer no meu dinheiro?', 'Não. A conta é sua e o dinheiro só sai com o seu PIN.'],
    ['Não tenho Pix. Como saco?', `A agente ${CONFIG.DEMO ? CONFIG.agente.nome + ' ' : ''}faz o saque assistido com você, em mãos, com comprovante.`],
    ['Esqueci meu PIN', 'Procure a agente do Raízes pessoalmente. Por segurança, o PIN não é recuperado por mensagem.'],
    ['Uma entrega foi recusada. E agora?', 'Abra a entrega em Entregas e toque em Não concordo. Uma pessoa da equipe revisa.']
  ]
  return (
    <>
      <h1 className="h1">Ajuda</h1>
      <p className="lead">Estamos aqui para você.</p>
      <button className="card li" style={{ padding: 16, display: "flex" }} onClick={() => open('agente')}><span className="icb g-green"><Icon n="chat" /></span><span className="t">Falar com a agente{CONFIG.DEMO && ' ' + CONFIG.agente.nome}<small>{CONFIG.agente.papel} · responde em até 1 dia</small></span><Icon n="arrow" size={18} /></button>
      <button className="card tap li" style={{ padding: 16, display: 'flex' }} onClick={() => open('ouvidoria')}><span className="icb g-espera"><Icon n="shield" /></span><span className="t">Ouvidoria<small>Relatar um problema com a equipe ou com a agente. Não passa pela agente.</small></span><Icon n="arrow" size={18} /></button>
      <div className="sec">Perguntas comuns</div>
      <div className="card" style={{ padding: '4px 16px' }}>
        {faq.map((f, i) => (
          <div className="faq" key={i}>
            <button className="li" onClick={() => setQ(q === i ? null : i)} aria-expanded={q === i}><span className="t">{f[0]}</span><Icon n="arrow" size={16} style={{ transform: q === i ? 'rotate(90deg)' : 'none', transition: 'transform .2s' }} /></button>
            {q === i && <p className="lead" style={{ margin: '0 0 14px' }}>{f[1]}</p>}
          </div>
        ))}
      </div>
      <div className="sec">Minha conta</div>
      <div className="card" style={{ padding: '4px 16px' }}>
        <button className="li" onClick={() => open('familia')}><span className="icb g-green"><Icon n="people" /></span><span className="t">Minha família<small>Responsáveis e quem recebe o bônus</small></span><Icon n="arrow" size={18} /></button>
        <button className="li" onClick={() => open('extrato')}><span className="icb g-green"><Icon n="out" /></span><span className="t">Extrato e comprovante<small>PDF ou em áudio, para comprovar renda</small></span><Icon n="arrow" size={18} /></button>
        <button className="li" onClick={() => open('revisoes')}><span className="icb g-green"><Icon n="flag" /></span><span className="t">Minhas revisões<small>{s.contestacoes.length} {s.contestacoes.length === 1 ? 'pedido' : 'pedidos'} e as respostas</small></span><Icon n="arrow" size={18} /></button>
        <button className="li" onClick={() => open('canais')}><span className="icb g-green"><Icon n="bell" /></span><span className="t">Como receber avisos<small>{CONFIG.DEMO ? 'Notificação, WhatsApp ou SMS' : 'Notificação no celular'}</small></span><Icon n="arrow" size={18} /></button>
        <button className="li" onClick={() => open('trocarpin')}><span className="icb g-gray"><Icon n="lock" /></span><span className="t">Trocar o PIN<small>Com um código da agente, pessoalmente</small></span><Icon n="arrow" size={18} /></button>
        <button className="li" onClick={() => open('privacidade')}><span className="icb g-green"><Icon n="lock" /></span><span className="t">Meus dados e autorizações<small>Veja e mude o que você autorizou</small></span><Icon n="arrow" size={18} /></button>
        <div className="li" style={{ display: 'block' }}><span className="t" style={{ display: 'flex', alignItems: 'center', gap: 12 }}><span className="icb g-gray"><Icon n="text" /></span>Tamanho da letra</span>
          <div className="zbtns">{[[1, 'A'], [1.15, 'A+'], [1.3, 'A++']].map(([z, l]) => <button key={z} className={s.letra === z ? 'on' : ''} onClick={() => set({ letra: z })}>{l}</button>)}</div></div>
        <button className="li" onClick={sair}><span className="icb g-gray"><Icon n="logout" /></span><span className="t">Sair deste celular<small>Seus dados continuam guardados na sua conta</small></span></button>
      </div>
      <p className="c-muted center" style={{ fontSize: 12, marginTop: 18 }}>Raízes Família · versão {CONFIG.versao}</p>
    </>
  )
}
