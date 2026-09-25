/*
 * Carteira real e saque Pix: DESLIGADO.
 *
 * Só ligue (CONFIG.CARTEIRA_REAL = true) quando as três condições forem verdadeiras:
 *   1. O app estiver publicado numa conta de desenvolvedor de ORGANIZAÇÃO na Play Store
 *      (exigência do Google para apps de produtos e serviços financeiros).
 *   2. A integração com a carteira da família (Decaf, na Solana) estiver feita no backend,
 *      numa função do servidor que nunca expõe chaves no aplicativo.
 *   3. A declaração de recursos financeiros e a seção de segurança dos dados do Play Console
 *      tiverem sido refeitas para refletir o dinheiro real.
 *
 * O app nunca guarda chave privada. O PIN do celular só destrava a tela; a autorização do saque
 * acontece no servidor (função "sacar-pix"), com limite diário e confirmação extra acima do limite.
 */
import { CONFIG, backendAtivo } from '../config.js'

export function carteiraDisponivel() { return CONFIG.CARTEIRA_REAL && backendAtivo() }

export async function consultarSaldo() {
  if (!carteiraDisponivel()) return null
  throw new Error('Integração com a carteira ainda não implementada (supabase/functions/saldo).')
}
export async function sacarPix(/* valor, pinConfirmado */) {
  if (!carteiraDisponivel()) throw new Error('Saque real desligado nesta versão.')
  throw new Error('Integração com o Pix ainda não implementada (supabase/functions/sacar-pix).')
}
