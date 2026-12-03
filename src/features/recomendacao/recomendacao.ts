import { createContext, useContext } from 'react'
import type { Coordenada, Destino, ItemRecomendacao, Recomendacao } from '../../services/contratos'
import type { FalhaApi } from '../../services/http'

export type EstadoRecomendacao = 'ocioso' | 'carregando' | 'pronto' | 'erro'

export interface ContextoRecomendacaoValor {
  estado: EstadoRecomendacao
  recomendacao: Recomendacao | null
  erro: FalhaApi | null
  destino: Destino | null
  /** Escolhe o destino da viagem (e volta a considerá-lo, se o motorista tinha pedido só postos). */
  definirDestino(destino: Destino | null): void
  /**
   * Com destino, a recomendação é de viagem: segue direto se a bateria chega, ou indica a parada.
   * Se a bateria chega, o motorista pode carregar mesmo assim: aí as opções são os postos perto do
   * caminho (até 15 min de desvio), pelo menor tempo até o destino.
   */
  soPostosPerto: boolean
  verPostosPerto(): void
  /**
   * Onde o carro está para a viagem: a posição do GPS ou, logo depois de "Seguir viagem", o posto
   * onde carregou (até o GPS andar). Sem isso, numa demonstração parada o cálculo voltaria à origem.
   */
  posicaoNaViagem: Coordenada | null
  /** Depois de carregar numa parada: a próxima etapa da viagem sai deste posto. */
  partirDaParada(local: Coordenada): void
  raioKm: number
  /** Dobra a área de busca (até RAIO_MAXIMO_KM) quando nenhum posto serve. */
  ampliarBusca(): void
  /** Pede uma nova recomendação. Nunca é repetida sozinha em caso de erro. */
  carregar(): Promise<void>
  cancelar(): void
  itemDoPonto(pontoId: string): ItemRecomendacao | null
}

export const ContextoRecomendacao = createContext<ContextoRecomendacaoValor | null>(null)

export function useRecomendacao(): ContextoRecomendacaoValor {
  const contexto = useContext(ContextoRecomendacao)
  if (!contexto) throw new Error('useRecomendacao precisa estar dentro de ProvedorRecomendacao')
  return contexto
}

/** Nível de bateria até onde o cálculo considera a recarga. */
export const NIVEL_ALVO_PCT = 80
export const RAIO_BUSCA_KM = 25
export const RAIO_MAXIMO_KM = 100
