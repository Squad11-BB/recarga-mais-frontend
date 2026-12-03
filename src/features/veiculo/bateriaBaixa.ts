// US44: com a bateria baixa, o app sugere o carregador sem o motorista precisar pedir.

import type { ItemRecomendacao } from '../../services/contratos'

/** A partir de quanto a bateria conta como baixa. */
export const BATERIA_BAIXA_PCT = 20

export const bateriaBaixa = (nivelPct: number) => nivelPct <= BATERIA_BAIXA_PCT

export interface AvisoBateriaBaixa {
  /** Frase curta para a tela, junto do posto indicado. */
  texto: string
  /** Frase para falar em voz alta (respeita o botão de silenciar). */
  fala: string
}

/**
 * Aviso de bateria baixa com o posto indicado. Sem posto (nenhum alcançável), não há o que sugerir
 * aqui: a tela já mostra o motivo e a opção de aumentar a busca.
 */
export function avisoBateriaBaixa(nivelPct: number, melhor: ItemRecomendacao | null): AvisoBateriaBaixa | null {
  if (!bateriaBaixa(nivelPct) || !melhor) return null
  const minutos = melhor.tempoTotalMin
  return {
    texto: `Bateria em ${nivelPct}%. Carregue agora: este é o posto indicado para o seu carro.`,
    fala: `Bateria baixa, ${nivelPct} por cento. Sugestão: carregar em ${melhor.ponto.nome}, ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'} no total.`,
  }
}
