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
  inicios = 0
  constructor() {
    ReconhecedorFalso.ultimo = this
  }
  start() {
    this.inicios++
    this.parado = false
  }
  /** O navegador fecha o microfone por conta própria (pausa, ou depois da primeira frase). */
  encerrarSozinho() {
    this.onend?.()
  }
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

  it('o navegador fecha o microfone no meio da frase: o app religa e junta o texto', () => {
    const aoOuvir = vi.fn()
    const { result } = renderHook(() => useReconhecimentoVoz(aoOuvir))
    act(() => result.current.ouvir())
    const r = ReconhecedorFalso.ultimo
    act(() => r.ouvir([{ transcript: 'me leva para', final: true }]))
    act(() => r.encerrarSozinho())
    expect(r.inicios).toBe(2)
    expect(result.current.estado).toBe('ouvindo')
    expect(aoOuvir).not.toHaveBeenCalled()

    act(() => r.ouvir([{ transcript: 'o shopping recife', final: true }]))
    expect(result.current.parcial).toBe('me leva para o shopping recife')
    act(() => vi.advanceTimersByTime(TEMPOS_ESCUTA.SILENCIO_MS))
    expect(aoOuvir).toHaveBeenCalledWith('me leva para o shopping recife')
  })

  it('pausa de 3 s para pensar não encerra', () => {
    const aoOuvir = vi.fn()
    const { result } = renderHook(() => useReconhecimentoVoz(aoOuvir))
    act(() => result.current.ouvir())
    act(() => ReconhecedorFalso.ultimo.ouvir([{ transcript: 'me leva para', final: true }]))
    act(() => vi.advanceTimersByTime(3000))
    expect(ReconhecedorFalso.ultimo.parado).toBe(false)
    expect(aoOuvir).not.toHaveBeenCalled()
  })

  it('tocar no microfone depois de uma religada usa o texto todo', () => {
    const aoOuvir = vi.fn()
    const { result } = renderHook(() => useReconhecimentoVoz(aoOuvir))
    act(() => result.current.ouvir())
    const r = ReconhecedorFalso.ultimo
    act(() => r.ouvir([{ transcript: 'posto mais perto', final: true }]))
    act(() => r.encerrarSozinho())
    act(() => r.ouvir([{ transcript: 'com ccs2', final: false }]))
    act(() => result.current.concluir())
    expect(aoOuvir).toHaveBeenCalledWith('posto mais perto com ccs2')
  })

  it('navegador fechando sem parar e sem ouvir nada: desiste e avisa', () => {
    const aoOuvir = vi.fn()
    const { result } = renderHook(() => useReconhecimentoVoz(aoOuvir))
    act(() => result.current.ouvir())
    const r = ReconhecedorFalso.ultimo
    for (let i = 0; i <= TEMPOS_ESCUTA.MAXIMO_RELIGADAS_VAZIAS; i++) act(() => r.encerrarSozinho())
    expect(result.current.estado).toBe('nao-entendi')
    expect(aoOuvir).not.toHaveBeenCalled()
  })

  it('erro de rede do reconhecimento não fica religando', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { result } = renderHook(() => useReconhecimentoVoz(vi.fn()))
    act(() => result.current.ouvir())
    const r = ReconhecedorFalso.ultimo
    act(() => {
      r.onerror?.({ error: 'network' })
      r.encerrarSozinho()
    })
    expect(r.inicios).toBe(1)
    expect(result.current.estado).toBe('servico-indisponivel')
  })

  it('serviço de voz fora (erro "network", como no Brave): avisa isso, não "não entendi"', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { result } = renderHook(() => useReconhecimentoVoz(vi.fn()))
    act(() => result.current.ouvir())
    act(() => {
      ReconhecedorFalso.ultimo.onerror?.({ error: 'network' })
      ReconhecedorFalso.ultimo.encerrarSozinho()
    })
    expect(result.current.estado).toBe('servico-indisponivel')
  })

  it('sem microfone no aparelho', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { result } = renderHook(() => useReconhecimentoVoz(vi.fn()))
    act(() => result.current.ouvir())
    act(() => {
      ReconhecedorFalso.ultimo.onerror?.({ error: 'audio-capture' })
      ReconhecedorFalso.ultimo.encerrarSozinho()
    })
    expect(result.current.estado).toBe('sem-microfone')
  })
})
