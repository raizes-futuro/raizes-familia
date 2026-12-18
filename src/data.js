/* Dados de demonstração. Com o banco ligado o app começa com VAZIO e enche com os dados do servidor (veja src/lib/api.js). */
export const SEED = {
  papel: null, // 'familia' | 'agente'
  familia: {
    id: 'F-007', nome: 'Maria de Lourdes', apelido: 'Maria', iniciais: 'ML', chavePix: '(75) 9 ••••-3311', comunidade: 'Centro',
    responsaveis: [
      { id: 'r1', nome: 'Maria de Lourdes', telefone: '(75) 9 ••••-3311', papel: 'titular', cuidaCriancas: true, voce: true },
      { id: 'r2', nome: 'Antônio Carlos', telefone: '(75) 9 ••••-8120', papel: 'responsável', cuidaCriancas: false }
    ],
    pedidoMudanca: null
  },
  saldo: 388,
  mes: 'setembro',
  entregas: [
    { id: 'e1', data: '24/09', mes: 9, material: 'PET', kg: 18.6, local: 'Praia da Cueira', valor: 98.4, status: 'validada', validador: 'Equipe do Raízes', hash: '9f3a…c21e' },
    { id: 'e2', data: '23/09', mes: 9, material: 'Misto', kg: 7.2, local: 'Cueira', valor: 0, status: 'conferindo', validador: '', hash: 'b71d…0a93' },
    { id: 'e3', data: '19/09', mes: 9, material: 'Vidro', kg: 21.0, local: 'Moreré', valor: 84, status: 'validada', validador: 'Equipe do Raízes', hash: 'c02e…8f11' },
    { id: 'e4', data: '15/09', mes: 9, material: 'Alumínio', kg: 3.1, local: 'Tassimirim', valor: 0, status: 'recusada', motivo: 'A foto parece igual à de uma entrega anterior.', validador: 'Conferência da equipe', hash: 'a41c…77d0' },
    { id: 'e5', data: '12/09', mes: 9, material: 'Alumínio', kg: 9.4, local: 'Tassimirim', valor: 75.6, status: 'validada', validador: 'Equipe do Raízes', hash: 'd8e2…41b7' },
    { id: 'e6', data: '05/09', mes: 9, material: 'PET', kg: 13.0, local: 'Boca da Barra', valor: 70, status: 'validada', validador: 'Equipe do Raízes', hash: 'e5a0…9c34' },
    { id: 'e7', data: '28/08', mes: 8, material: 'PET', kg: 16.2, local: 'Cueira', valor: 85.2, status: 'validada', validador: 'Equipe do Raízes', hash: 'f1b3…2d90', revisada: true },
    { id: 'e8', data: '20/08', mes: 8, material: 'Vidro', kg: 25.4, local: 'Moreré', valor: 101.6, status: 'validada', validador: 'Equipe do Raízes', hash: '07ac…e412' },
    { id: 'e9', data: '09/08', mes: 8, material: 'Alumínio', kg: 8.8, local: 'Tassimirim', valor: 70.4, status: 'validada', validador: 'Equipe do Raízes', hash: '3c5d…18aa' }
  ],
  filhos: [
    { id: 'f1', nome: 'Joana', ini: 'J', vacina: true, matricula: true, freq: 20, dias: 20, reservado: 0 },
    { id: 'f2', nome: 'Pedro', ini: 'P', vacina: true, matricula: true, freq: 18, dias: 20, reservado: 30 }
  ],
  bonusMes: { 9: 30, 8: 60 },
  saquesMes: { 9: 310, 8: 250 },
  movimentos: [
    { id: 'm1', tipo: 'entrega', titulo: 'Entrega validada', detalhe: '24/09 · 18,6 kg de PET', valor: 98.4 },
    { id: 'm2', tipo: 'bonus', titulo: 'Bônus de setembro', detalhe: '21/09 · Joana', valor: 30 },
    { id: 'm3', tipo: 'reservado', titulo: 'Bônus guardado de Pedro', detalhe: '21/09 · libera quando a frequência voltar', valor: 30, guardado: true },
    { id: 'm4', tipo: 'saque', titulo: 'Saque no Pix', detalhe: '02/09 · para sua conta', valor: -310 }
  ],
  avisos: [
    { id: 'a1', quando: 'hoje', titulo: 'Sua entrega foi validada', texto: '18,6 kg de PET na Cueira. R$ 98,40 já estão na sua conta.', lido: false, tipo: 'ok' },
    { id: 'a4', quando: 'hoje', titulo: 'Mutirão no sábado', texto: 'Praia da Cueira, 27/09 às 7h. Leve boné e água.', lido: false, tipo: 'agenda' },
    { id: 'a2', quando: 'ontem', titulo: 'Pedro faltou 2 dias', texto: 'Ainda dá tempo: com mais 2 dias de aula até 15/10, o bônus dele volta.', lido: false, tipo: 'atencao' },
    { id: 'a5', quando: '02/09', titulo: 'Sua revisão foi respondida', texto: 'A entrega de 28/08 foi revista e o valor foi corrigido para R$ 85,20.', lido: true, tipo: 'ok' },
    { id: 'a3', quando: '21/09', titulo: 'Bônus liberado', texto: 'R$ 30 de Joana entraram na sua conta. O de Pedro ficou guardado.', lido: true, tipo: 'bonus' }
  ],
  canais: { app: true, whatsapp: false, sms: true },
  consentimentos: {
    dados: { on: true, titulo: 'Meus dados de cadastro', texto: 'Nome, telefone e comunidade, para receber pelas minhas entregas.', obrigatorio: true },
    filhos: { on: true, titulo: 'Comprovações dos meus filhos', texto: 'A equipe do Raízes confere vacina, matrícula e frequência. No app fica só se está em dia, nunca o documento.' },
    avisos: { on: true, titulo: 'Receber avisos', texto: 'Entrega validada, bônus liberado e o que falta para o próximo.' },
    fotos: { on: true, titulo: 'Fotos das coletas', texto: 'Servem para conferir a coleta e ensinar o app a reconhecer os materiais. Só a coordenação vê.' }
  },
  contestacoes: [
    {
      id: 'c0', entrega: 'e7', protocolo: 'REV-0829-014', motivo: 'O peso está diferente do que entreguei', texto: 'Pesaram 12 kg mas eram 16.', quando: '29/08',
      status: 'decidida', resultado: 'aceita',
      linha: [
        { quando: '29/08', txt: 'Pedido enviado' },
        { quando: '30/08', txt: 'Em análise pela equipe de conferência' },
        { quando: '02/09', txt: 'Decidido: pedido aceito' }
      ],
      decisao: 'Conferimos a foto e o registro da balança do ponto. O peso certo era 16,2 kg. A diferença de R$ 21,20 foi paga.',
      quem: 'Equipe de conferência do Raízes do Futuro', credito: 21.2
    }
  ],
  ouvidoria: [],
  pesquisa: { mes: 'setembro', respondida: false, respostas: null },
  agenda: [
    { id: 'g1', dia: '27', mes: 'SET', semana: 'sábado', hora: '7h às 10h', titulo: 'Mutirão de coleta', local: 'Praia da Cueira', tipo: 'mutirao', vou: false },
    { id: 'g2', dia: '28', mes: 'SET', semana: 'domingo', hora: '9h às 13h', titulo: 'Feira da comunidade', local: 'Moreré', tipo: 'feira', vou: false },
    { id: 'g3', dia: '04', mes: 'OUT', semana: 'sábado', hora: '7h às 10h', titulo: 'Mutirão de coleta', local: 'Tassimirim', tipo: 'mutirao', vou: false },
    { id: 'g4', dia: '10', mes: 'OUT', semana: 'sexta', hora: '14h às 16h', titulo: 'Roda com a equipe do Raízes', local: 'Sede do projeto', tipo: 'roda', vou: false }
  ],
  pontos: [
    { nome: 'Ponto de coleta da vila', onde: 'Perto do cais', horario: 'segunda a sábado, 7h às 12h' },
    { nome: 'Ponto de Moreré', onde: 'Ao lado da feira', horario: 'terça, quinta e sábado, 8h às 11h' },
    { nome: 'Ponto de Cova da Onça', onde: 'Escola municipal', horario: 'quarta e sexta, 8h às 11h' }
  ],
  outbox: [],
  pedidos: [],

  /* ---------- Modo agente ---------- */
  agenteDados: {
    familias: [
      { id: 'F-007', nome: 'Maria de Lourdes', comunidade: 'Centro', telefone: '(75) 9 ••••-3311', celular: true, filhos: 2, consentimento: true, saldo: 388 },
      { id: 'F-012', nome: 'José Raimundo', comunidade: 'Moreré', telefone: '(75) 9 ••••-2270', celular: true, filhos: 3, consentimento: true, saldo: 512 },
      { id: 'F-015', nome: 'Ana Cláudia', comunidade: 'Cova da Onça', telefone: '', celular: false, filhos: 1, consentimento: false, saldo: 0 },
      { id: 'F-021', nome: 'Dona Cida', comunidade: 'São Sebastião', telefone: '', celular: false, filhos: 0, consentimento: true, saldo: 245 },
      { id: 'F-024', nome: 'Raimunda Souza', comunidade: 'Centro', telefone: '(75) 9 ••••-9054', celular: true, filhos: 2, consentimento: true, saldo: 301 }
    ],
    saques: [
      { id: 's1', familia: 'Dona Cida', familiaId: 'F-021', valor: 200, pedido: '23/09', status: 'pendente' },
      { id: 's2', familia: 'José Raimundo', familiaId: 'F-012', valor: 150, pedido: '24/09', status: 'pendente' }
    ],
    registradas: [],
    codigos: [],
    mudancas: []
  }
}

/* Ponto de partida do app ligado ao banco. Nada de exemplo aqui. */
export const VAZIO = {
  papel: null,
  familia: { id: '', nome: '', apelido: '', comunidade: '', criancas: 0, responsaveis: [], pedidoMudanca: null },
  saldo: 0,
  entregas: [], filhos: [], movimentos: [], avisos: [], agenda: [], pontos: [],
  condicoesMes: [], bonusGuardado: 0, presencas: {}, avisosLidos: {},
  canais: { app: true },
  consentimentos: SEED.consentimentos,
  contestacoes: [], ouvidoria: [],
  pesquisa: { mes: '', respondida: false, respostas: null },
  outbox: [], recusados: [], pedidos: [],
  agenteDados: { familias: [], saques: [], outros: [], registradas: [], codigos: [], mudancas: [], apelidos: {} }
}

/* O texto de cada autorização vem sempre daqui, e não do que ficou guardado no celular:
   assim, quando um texto muda, quem já tinha o app vê o novo. */
export const TEXTOS_CONSENTIMENTO = Object.fromEntries(Object.entries(SEED.consentimentos).map(([k, c]) => [k, { titulo: c.titulo, texto: c.texto }]))
