/* A linha que vai para evidencias_coleta: a mesma do app de campo (linhaDoRegistro, no painel).
   As colunas de resumo têm de bater com o registro assinado: o banco confere. Sem foto. */
export function linhaDaColeta({ registro: r, dataLote }, familiaId) {
  return {
    id: r.conteudo.id, data_lote: dataLote, ponto_coleta: r.conteudo.pontoColetaId,
    material: r.conteudo.classificacao.classeFinal, peso_kg: r.conteudo.pesoKg, hash_conteudo: r.hashConteudo,
    // o carimbo do servidor é dado pelo servidor, e a decisão, por quem revisa
    registro: { ...r, timestampServidor: null, revisao: null },
    familia_id: familiaId
  }
}
