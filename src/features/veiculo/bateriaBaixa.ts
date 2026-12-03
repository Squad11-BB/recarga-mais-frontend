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

/** Abaixo disso, a bateria está crítica: vale avisar em voz de novo, mesmo já tendo avisado. */
export const BATERIA_CRITICA_PCT = 10

type Faixa = 'BAIXA' | 'CRITICA'
const GRAVIDADE: Record<Faixa, number> = { BAIXA: 1, CRITICA: 2 }
const CHAVE_FALADO = 'recarga:aviso-bateria-falado'

const faixaDe = (nivelPct: number): Faixa | null =>
  nivelPct <= BATERIA_CRITICA_PCT ? 'CRITICA' : bateriaBaixa(nivelPct) ? 'BAIXA' : null

/**
 * O aviso em voz sai uma vez por uso do app (sessão), e de novo só se a bateria piorar de faixa
 * (de baixa para crítica). Voltar ao mapa ou mudar o posto indicado não repete a fala.
 * Devolve true quando é para falar agora, e já marca como falado.
 */
export function deveFalarAvisoBateria(nivelPct: number, armazenamento: Pick<Storage, 'getItem' | 'setItem'> | null = sessao()): boolean {
  const faixa = faixaDe(nivelPct)
  if (!faixa) return false
  const falada = (armazenamento?.getItem(CHAVE_FALADO) ?? null) as Faixa | null
  if (falada && GRAVIDADE[falada] >= GRAVIDADE[faixa]) return false
  try {
    armazenamento?.setItem(CHAVE_FALADO, faixa)
  } catch {
    // Sem armazenamento: fala, e na próxima vez pode falar de novo.
  }
  return true
}

function sessao(): Storage | null {
  try {
    return sessionStorage
  } catch {
    return null
  }
}
