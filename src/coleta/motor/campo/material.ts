/* Como cada material aparece na tela do catador.

   Ícone antes de palavra: quem usa o app pode ter pouca familiaridade com
   leitura em tela pequena, e o desenho da garrafa é reconhecido mais rápido que
   a palavra "PET" debaixo de sol forte. A palavra continua ali, porque ícone
   sozinho é adivinhação.

   Os rótulos repetem os de `modelo/raizes_modelo/classes.py`. Repetem de
   propósito: o app não pode depender de um arquivo Python em tempo de execução,
   e há teste conferindo que os dois não divergiram. */
import { CLASSES_MATERIAL } from '../dominio/tipos.js';
import type { ClasseMaterial } from '../dominio/tipos.js';

export const ROTULOS_MATERIAL: Record<ClasseMaterial, string> = {
  PET: 'Plástico PET',
  plastico: 'Plástico',
  aluminio: 'Alumínio',
  vidro: 'Vidro',
  papelao: 'Papelão',
  outros: 'Outros',
};

/** Nome do desenho de cada material, em icones.tsx (traço da marca, sem emoji). */
export type NomeIconeMaterial = 'garrafa' | 'pote' | 'lata' | 'vidro' | 'caixa' | 'saco';

export const ICONES_MATERIAL: Record<ClasseMaterial, NomeIconeMaterial> = {
  PET: 'garrafa',
  plastico: 'pote',
  aluminio: 'lata',
  vidro: 'vidro',
  papelao: 'caixa',
  outros: 'saco',
};

/** Exemplo curto embaixo do nome, só onde o nome sozinho deixa dúvida: "Plástico
 *  PET" e "Plástico" ficam lado a lado, e a garrafa é dos dois no senso comum. */
export const EXEMPLOS_MATERIAL: Partial<Record<ClasseMaterial, string>> = {
  PET: 'garrafa de bebida',
  plastico: 'sacola, pote, tampa',
};

export const MATERIAIS = CLASSES_MATERIAL.map(classe => ({
  classe,
  rotulo: ROTULOS_MATERIAL[classe],
  icone: ICONES_MATERIAL[classe],
  exemplo: EXEMPLOS_MATERIAL[classe],
}));
