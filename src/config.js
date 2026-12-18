/*
 * Configuração do piloto.
 *
 * Padrão: ligado ao banco de verdade (o mesmo Supabase do painel). A coleta vai para a Conferência.
 * DEMO só com VITE_DEMO=sim: dados de exemplo no celular, para demonstração. Nenhum dinheiro se move. Ver BACKEND.md.
 *
 * Carteira real e saque Pix (CARTEIRA_REAL) só podem ser ligados depois que o app estiver
 * numa conta de desenvolvedor de Organização na Play Store e a integração com a Decaf estiver pronta.
 */
const env = import.meta.env || {}
export const CONFIG = {
  DEMO: env.VITE_DEMO === 'sim',

  /* Backend (Supabase) */
  /* Vazio = usa o mesmo banco do painel (supabaseJson). Preencha as variáveis para apontar para o banco de teste. */
  supabaseUrl: env.VITE_SUPABASE_URL || '',
  supabaseAnonKey: env.VITE_SUPABASE_ANON_KEY || '',
  supabaseJson: 'https://raizes-do-futuro-mvp.vercel.app/supabase.json',
  /* Fotos para a coordenação: com o supabase.json do painel, quem liga é VITE_ENVIAR_FOTOS=sim no painel.
     Com as variáveis de teste acima, é VITE_ENVIAR_FOTOS=sim aqui. */
  enviarFotosTeste: env.VITE_ENVIAR_FOTOS === 'sim',

  /* Dinheiro */
  SAQUE_NO_APP: false,     // true mostra o saque simulado no app (use só em conta de Organização)
  CARTEIRA_REAL: false,    // NÃO LIGAR antes da conta de Organização e da integração Decaf (src/lib/wallet.js)
  limiteConfirmacaoSaque: 300,

  /* Pessoas e canais */
  agente: { nome: 'Rose', papel: 'agente do Raízes do Futuro' },   // troque pelo nome real
  whatsappAgente: '',      // ex.: '5575999999999'
  telefoneSuporte: '',     // ex.: '(75) 3000-0000'
  ouvidoria: { nome: 'Ouvidoria do Raízes do Futuro', email: '', whatsapp: '' }, // canal que NÃO passa pela agente
  politicaUrl: 'https://raizesfamilia-uniwork.vercel.app/privacidade', // public/privacidade.html (cópia de loja/privacidade.html)

  /* Entrada */
  /* false = só entra com o código da agente (de graça). true = mostra também "Código por SMS",
     só no modo de teste: o SMS de verdade exigiria guardar o telefone, e o banco não guarda. */
  SMS_LOGIN: false,

  /* Modo demonstração */
  codigoDemo: '1234',      // código da agente aceito para famílias no teste
  codigoAgenteDemo: '9999',// código que abre o modo agente no teste

  versao: '0.2.0 (piloto)'
}
export const backendAtivo = () => !CONFIG.DEMO
