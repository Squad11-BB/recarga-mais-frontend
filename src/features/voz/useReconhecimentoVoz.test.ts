import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TEMPOS_ESCUTA, useReconhecimentoVoz } from './useReconhecimentoVoz'

type Resultado = { transcript: string; final: boolean }

/** Reconhecedor falso: o teste decide o que foi "ouvido" e quando. */
class ReconhecedorFalso {
  static ultimo: ReconhecedorFalso
  lang = ''
  continuous = false
  interimResults = false
  maxAlternatives = 1
  onresult: ((e: unknown) => void) | null = null
  onerror: ((e: unknown) => void) | null = null
  onend: (() => void) | null = null
  parado = false
  constructor() {
    ReconhecedorFalso.ultimo = this
  }
  start() {}
  stop() {
    this.parado = true
    this.onend?.()
  }
  abort() {
    this.parado = true
  }
  ouvir(resultados: Resultado[]) {
    const lista = resultados.map((r) => Object.assign([{ transcript: r.transcript }], { isFinal: r.final }))
    this.onresult?.({ resultIndex: 0, results: lista })
  }
}

describe('useReconhecimentoVoz', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    Object.assign(window, { SpeechRecognition: ReconhecedorFalso })
    Object.assign(window, { speechSynthesis: { cancel: () => {}, speak: () => {}, getVoices: () => [] } })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('escuta contínua: uma pausa no meio da frase não corta o pedido', () => {
    const aoOuvir = vi.fn()
    const { result } = renderHook(() => useReconhecimentoVoz(aoOuvir))
    act(() => result.current.ouvir())
    const r = ReconhecedorFalso.ultimo
    expect(r.continuous).toBe(true)

    act(() => r.ouvir([{ transcript: 'me leva para', final: true }]))
    // Pausa de 1,5 s (menor que o silêncio que encerra): continua ouvindo.
    act(() => vi.advanceTimersByTime(1500))
    expect(r.parado).toBe(false)
    act(() => r.ouvir([{ transcript: 'me leva para', final: true }, { transcript: ' o marco zero', final: true }]))
    expect(result.current.parcial).toBe('me leva para o marco zero')

    // Silêncio depois da última palavra: encerra e entrega a frase inteira.
    act(() => vi.advanceTimersByTime(TEMPOS_ESCUTA.SILENCIO_MS))
    expect(aoOuvir).toHaveBeenCalledWith('me leva para o marco zero')
    expect(result.current.estado).toBe('parado')
  })

  it('tocar no microfone de novo encerra e usa o que já foi ouvido, mesmo provisório', () => {
    const aoOuvir = vi.fn()
    const { result } = renderHook(() => useReconhecimentoVoz(aoOuvir))
    act(() => result.current.ouvir())
    act(() => ReconhecedorFalso.ultimo.ouvir([{ transcript: 'parque da jaqueira', final: false }]))
    act(() => result.current.concluir())
    expect(aoOuvir).toHaveBeenCalledWith('parque da jaqueira')
  })

  it('sem ouvir nada: encerra sozinho e avisa que não entendeu', () => {
    const aoOuvir = vi.fn()
    const { result } = renderHook(() => useReconhecimentoVoz(aoOuvir))
    act(() => result.current.ouvir())
    act(() => vi.advanceTimersByTime(TEMPOS_ESCUTA.SEM_FALA_MS))
    expect(aoOuvir).not.toHaveBeenCalled()
    expect(result.current.estado).toBe('nao-entendi')
  })

  it('microfone bloqueado: sem permissão', () => {
    const { result } = renderHook(() => useReconhecimentoVoz(vi.fn()))
    act(() => result.current.ouvir())
    act(() => {
      ReconhecedorFalso.ultimo.onerror?.({ error: 'not-allowed' })
      ReconhecedorFalso.ultimo.onend?.()
    })
    expect(result.current.estado).toBe('sem-permissao')
  })
})
