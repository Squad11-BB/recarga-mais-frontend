// US39: "A recomendação ajudou?". Pergunta uma vez por recomendação, sem travar quem está dirigindo.

import { ler, gravar } from '../../lib/armazenamento'
import { api } from '../../services/api'

const CHAVE = 'recarga:recomendacoes-avaliadas'
/** Guarda só as últimas: basta para não perguntar de novo a mesma recomendação. */
const MAXIMO = 30

export function jaAvaliada(recomendacaoId: string): boolean {
  return ler<string[]>(CHAVE, []).includes(recomendacaoId)
}

/**
 * Marca como respondida (ou dispensada) e envia em segundo plano. Uma falha de rede não incomoda o
 * motorista: a pergunta não volta e a métrica fica sem essa resposta.
 */
export function responderAvaliacao(recomendacaoId: string, pontoId: string, ajudou: boolean | null): void {
  gravar(CHAVE, [recomendacaoId, ...ler<string[]>(CHAVE, []).filter((id) => id !== recomendacaoId)].slice(0, MAXIMO))
  if (ajudou !== null) void api.avaliarRecomendacao(recomendacaoId, { pontoId, ajudou }).catch(() => {})
}
