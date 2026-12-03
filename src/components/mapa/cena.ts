import { createContext, useContext, useEffect } from 'react'
import type { Coordenada } from '../../services/contratos'

export interface Marcador {
  id: string
  posicao: Coordenada
  nome: string
  /** Rótulo da etiqueta sobre o pin, por exemplo "Posto A · 35 min". */
  etiqueta?: string
  destaque?: boolean
  aoTocar?: () => void
}

/**
 * REAL: rota pelas ruas (linha contínua). CALCULANDO: a rota ainda não chegou.
 * APROXIMADO: o serviço de rotas falhou e vale a estimativa. Nos dois últimos, a linha é tracejada.
 */
export type EstadoTrajeto = 'REAL' | 'CALCULANDO' | 'APROXIMADO'

export interface CenaMapa {
  marcadores: Marcador[]
  usuario: Coordenada | null
  /**
   * Trajeto até o posto. Com `geometria` (rota pelas ruas, vinda do serviço de rotas), o mapa
   * desenha o caminho real; sem ela, uma curva ilustrativa entre `de` e `para`.
   */
  rota: {
    de: Coordenada
    para: Coordenada
    geometria?: [number, number][]
    /** Sem ele: REAL com geometria, CALCULANDO sem. */
    estado?: EstadoTrajeto
    /** Etiqueta "Rota aproximada" no mapa. Desligue quando a tela já avisa em outro lugar. */
    avisoNoMapa?: boolean
  } | null
  /** Etiqueta no canto superior esquerdo do mapa (painel do carro). */
  rotulo?: string
  /** Mapa acinzentado atrás de uma folha (consentimento, veículo). */
  esmaecido?: boolean
  /** Descrição em texto para leitores de tela. */
  descricao: string
}

export const CENA_VAZIA: CenaMapa = { marcadores: [], usuario: null, rota: null, descricao: 'Mapa da cidade' }

export interface ContextoCenaValor {
  definirCena(cena: CenaMapa): void
}

export const ContextoCena = createContext<ContextoCenaValor | null>(null)

/** Cada tela descreve o que o mapa deve mostrar. */
export function useCenaMapa(cena: CenaMapa) {
  const contexto = useContext(ContextoCena)
  // aoTocar fica fora da chave: funções mudam a cada renderização.
  const chave = JSON.stringify(cena, (campo, valor) => (campo === 'aoTocar' ? undefined : valor))
  useEffect(() => {
    contexto?.definirCena(cena)
    // A cena é comparada pelo conteúdo (chave), não pela referência.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contexto, chave])
}
