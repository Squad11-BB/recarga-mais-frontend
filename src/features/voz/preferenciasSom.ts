import { useSyncExternalStore } from 'react'
import { gravar, ler } from '../../lib/armazenamento'

export interface PreferenciasSom {
  som: boolean
  notificacoes: boolean
}

const CHAVE = 'recarga:som'
const PADRAO: PreferenciasSom = { som: true, notificacoes: true }

let atual: PreferenciasSom = ler(CHAVE, PADRAO)
const ouvintes = new Set<() => void>()

/** Preferências de som compartilhadas pelo painel do carro e pela voz do assistente. */
export function lerPreferenciasSom(): PreferenciasSom {
  return atual
}

export function alterarPreferenciasSom(novo: Partial<PreferenciasSom>): void {
  atual = { ...atual, ...novo }
  gravar(CHAVE, atual)
  ouvintes.forEach((avisar) => avisar())
}

export function usePreferenciasSom(): PreferenciasSom {
  return useSyncExternalStore(
    (avisar) => {
      ouvintes.add(avisar)
      return () => ouvintes.delete(avisar)
    },
    lerPreferenciasSom,
    () => PADRAO,
  )
}
