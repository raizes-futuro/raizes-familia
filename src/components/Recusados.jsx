/* Envios que o servidor não aceitou. A pessoa precisa saber, e poder tentar de novo. */
const NOME = { entrega: 'entrega', revisao: 'pedido de revisão', ouvidoria: 'relato da ouvidoria', pesquisa: 'pesquisa' }
export default function Recusados({ s, set }) {
  const l = s.recusados || []
  if (!l.length) return null
  return (
    <div className="box red">
      <b>{l.length === 1 ? `Um envio não foi aceito: ${NOME[l[0].tipo] || 'pedido'} ${l[0].protocolo}.` : `${l.length} envios não foram aceitos.`}</b> {s.papel === 'agente' ? 'A autorização da família pode ter vencido, ou seu papel não permite isso.' : 'Fale com a agente do Raízes e mostre esta tela.'}
      <div className="acts" style={{ marginTop: 12 }}>
        <button onClick={() => set({ outbox: [...(s.outbox || []), ...l], recusados: [] })}>Tentar de novo</button>
        <button onClick={() => confirm('Apagar deste celular o que não foi aceito?') && set({ recusados: [] })}>Apagar</button>
      </div>
    </div>
  )
}
