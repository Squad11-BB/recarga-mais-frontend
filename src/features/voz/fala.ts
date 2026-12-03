import { lerPreferenciasSom } from './preferenciasSom'

const suportado = () => typeof window !== 'undefined' && 'speechSynthesis' in window

/** Escolhe uma voz em português do Brasil, se o aparelho tiver. */
function vozPtBr(): SpeechSynthesisVoice | null {
  const vozes = window.speechSynthesis.getVoices()
  return (
    vozes.find((v) => v.lang === 'pt-BR' && v.localService) ??
    vozes.find((v) => v.lang === 'pt-BR') ??
    vozes.find((v) => v.lang.startsWith('pt')) ??
    null
  )
}

/**
 * Fala um texto em voz alta com a síntese de voz do próprio navegador (Web Speech API).
 * Não fala se o som estiver silenciado; o texto continua aparecendo na tela.
 */
export function falar(texto: string): void {
  if (!suportado() || !texto.trim() || !lerPreferenciasSom().som) return
  const sintese = window.speechSynthesis
  // Uma frase por vez: a nova interrompe a anterior.
  sintese.cancel()
  const fala = new SpeechSynthesisUtterance(texto)
  fala.lang = 'pt-BR'
  fala.rate = 1.05
  const voz = vozPtBr()
  if (voz) fala.voice = voz
  sintese.speak(fala)
}

/** Algumas plataformas só carregam a lista de vozes depois do primeiro pedido. */
export function prepararVozes(): void {
  if (suportado()) window.speechSynthesis.getVoices()
}

export function pararDeFalar(): void {
  if (suportado()) window.speechSynthesis.cancel()
}
