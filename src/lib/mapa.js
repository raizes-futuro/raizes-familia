/*
 * MAPA DO BANCO: o único arquivo do app que conhece nomes de tabela e coluna do Supabase do painel.
 * Conferido com a descrição das 6 migrações (papeis, familias, consentimentos, coletas, relatorios, vendas,
 * condicoes, propostas, assinaturas, ciclos, contestacoes, transacoes, movimentos, extrato e as views).
 *
 * Três regras do banco que o app respeita:
 *   1. A família existe só como código. Nome, telefone e nome dos filhos NÃO vão para o servidor:
 *      ficam no celular. O servidor conhece o código, a quantidade de crianças e as carteiras.
 *   2. Foto e documento ficam no celular. Para o banco vai só a impressão digital (evid_hash).
 *   3. Saldo nunca é campo editável: o app só lê saldo_familia e extrato.
 *
 * Marcado com  // CONFIRMAR  = não aparece na descrição recebida. Confira no Table Editor.
 */
export const MAPA = {
  supabaseJson: 'https://raizes-do-futuro-mvp.vercel.app/supabase.json',

  /* Papéis da equipe (tabela papeis). Quem tem um destes entra no modo agente do app. */
  papeis: { tabela: 'papeis', usuario: 'user_id', modoAgente: ['coletor', 'validador', 'gestor'] },

  coletas: {
    tabela: 'coletas',
    coletor: 'coletor', material: 'material', kg: 'kg', local: 'local', data: 'data',
    status: 'status', evidHash: 'evid_hash', familia: 'familia_id', idLocal: 'id_local', // id_local vem do complemento
    statusParaApp: { pendente: 'conferindo', validada: 'validada', recusada: 'recusada' /* CONFIRMAR se existe */ }
  },

  contestacoes: {
    tabela: 'contestacoes',
    tipo: 'tipo', motivo: 'motivo', status: 'status', resposta: 'resposta',
    chave: 'chave_leitura', statusAberta: 'aberta',
    referencia: 'coleta_id',   // CONFIRMAR: coluna que aponta a coleta ou o compromisso contestado
    rpcPorChave: 'contestacao_por_chave'
  },

  /* Funções criadas pelo schema-complemento.sql (security definer, só para a família logada). */
  rpc: {
    resumoFamilia: 'app_familia_resumo',   // código, crianças, saldo, extrato, coletas, condições, bônus
    registrarColeta: 'app_registrar_coleta' // grava em coletas como 'pendente', com o código da família
  },

  /* Tabelas novas (prefixo app_), só o que o painel não tem. */
  novas: {
    acesso: 'app_acesso_familia',
    codigos: 'app_codigos_acesso',
    ouvidoria: 'app_ouvidoria',
    pesquisa: 'app_pesquisa_respostas',
    agenda: 'app_agenda',
    preferencias: 'app_preferencias_aviso',
    avisos: 'app_avisos',
    pedidos: 'app_pedidos'
  },

  /* Nomes do app para os tipos de condicoes */
  condicoes: { vacinacao: 'Vacinação', matricula: 'Matrícula', frequencia: 'Frequência na escola' }
}
