/*
 * O termo de quem coleta: o mesmo texto aprovado do app de campo
 * (raizes-futuro/Raizes-do-Futuro, src/validacao/termo/termo-coletor.ts).
 *
 * O TEXTO TEM DE SER IDÊNTICO, letra por letra: o hash gravado no aceite é o deste
 * texto, e há teste comparando os dois (testes/termo.test.mjs). Mudou lá? Mude aqui.
 *
 * Mesmo aprovado, o termo não libera com campo entre colchetes ou organização de
 * teste no texto. Enquanto não libera, nenhuma foto sai do celular.
 * O contato vem de VITE_TERMO_CONTATO (o repositório é público e o telefone é de uma pessoa).
 */
export const TERMO_APROVADO = true
export const VERSAO_TERMO_COLETOR = 'termo-coletor-v1'

export const ABERTURA_TERMO =
  'Autorizo o Raízes do Futuro a guardar as fotos e o local aproximado das coletas que eu registrar neste aplicativo.'

export const ITENS_TERMO = [
  'Uma cópia da foto vai do celular para um armazenamento fechado na internet, sem link público, em um servidor que fica no Brasil.',
  'Só a coordenação do projeto vê essas fotos e o local das coletas.',
  'As fotos servem para duas coisas: conferir a coleta e ensinar o aplicativo a reconhecer os materiais.',
  'O registro leva o peso, o material, a data e o local aproximado, com uns 150 metros de precisão. Não leva meu nome nem o ponto exato.',
  'Devo fotografar só o material, sem pessoas, crianças, casas ou placas de carro.',
  'A foto fica no celular por 30 dias e no armazenamento por 90 dias, contados da coleta, e depois é apagada na limpeza mensal. Se a coleta estiver em conferência, a foto fica até a decisão.',
  'Para ensinar o aplicativo, as fotos são copiadas por um tempo curto para um computador da coordenação e apagadas dele no fim.',
  'Depois que a foto é apagada, o aplicativo continua usando o que aprendeu com ela, mas não guarda a imagem.',
  'A foto e o local fazem parte do registro: sem esta autorização, não é possível registrar coletas no aplicativo.',
  'Posso retirar a autorização ou pedir para ver ou apagar minhas fotos a qualquer momento, sem custo. Se eu retirar, paro de registrar coletas, e o que já recebi continua sendo meu.'
]

/** Ainda não há organização nem CNPJ: número zerado, que não é de ninguém. */
export const ORGANIZACAO_TERMO = 'Organização de teste, CNPJ 00.000.000/0000-00'

const contato = (import.meta.env?.VITE_TERMO_CONTATO || '').trim() || '[nome e telefone]'
export const CONTATO_TERMO = `Responsável pelos dados: ${ORGANIZACAO_TERMO}. Para fazer um pedido: ${contato}.`

/** O texto exato que vira hash. */
export const TEXTO_TERMO_COLETOR = [ABERTURA_TERMO, '', 'Sei que:', ...ITENS_TERMO.map(i => `· ${i}`), '', CONTATO_TERMO].join('\n')

/** Texto com campo em aberto ou dado de teste não pode ser aceito por ninguém. */
export const textoPronto = texto => !/[[\]]|de teste|00\.000\.000\/0000-00/i.test(texto)
export const TERMO_LIBERADO = TERMO_APROVADO && textoPronto(TEXTO_TERMO_COLETOR)

/** O aceite vale para quem está usando o app agora? */
export const aceiteVale = a => !!a && a.versao === VERSAO_TERMO_COLETOR && !a.retiradoEm

export async function novoAceite(agora = new Date()) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(TEXTO_TERMO_COLETOR))
  return { id: crypto.randomUUID(), versao: VERSAO_TERMO_COLETOR, hash: [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join(''), aceitoEm: agora.toISOString(), retiradoEm: null }
}
