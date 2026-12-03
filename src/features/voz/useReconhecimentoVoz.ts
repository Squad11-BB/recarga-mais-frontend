import { useCallback, useEffect, useRef, useState } from 'react'
import { pararDeFalar } from './fala'

// Tipos mínimos da Web Speech API (ainda fora do lib.dom padrão).
interface ResultadoFala {
  resultIndex: number
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>
}
interface ErroFala {
  error: string
}
interface Reconhecedor {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((e: ResultadoFala) => void) | null
  onerror: ((e: ErroFala) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
type ConstrutorReconhecedor = new () => Reconhecedor

function construtor(): ConstrutorReconhecedor | null {
  const w = window as unknown as {
    SpeechRecognition?: ConstrutorReconhecedor
    webkitSpeechRecognition?: ConstrutorReconhecedor
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export type EstadoVoz = 'parado' | 'ouvindo' | 'nao-entendi' | 'sem-permissao' | 'nao-suportado'

/**
 * Tempos da escuta. O navegador, sozinho, encerra na primeira pausa e corta frases como
 * "me leva para... o Marco Zero". Por isso a escuta é contínua e quem decide o fim é o app:
 */
export const TEMPOS_ESCUTA = {
  /** Sem ouvir nada desde que o microfone abriu. */
  SEM_FALA_MS: 8000,
  /** Silêncio depois da última palavra: a pessoa terminou de falar. */
  SILENCIO_MS: 2000,
  /** Limite total, para o microfone não ficar aberto esquecido. */
  MAXIMO_MS: 20000,
}

/**
 * Reconhecimento de voz do próprio navegador, em português do Brasil.
 * `parcial` mostra o que está sendo entendido enquanto a pessoa fala;
 * `aoOuvir` recebe o texto final. `concluir` encerra na hora e usa o que já foi ouvido.
 */
export function useReconhecimentoVoz(aoOuvir: (texto: string) => void) {
  const [estado, setEstado] = useState<EstadoVoz>('parado')
  const [parcial, setParcial] = useState('')
  const reconhecedor = useRef<Reconhecedor | null>(null)
  const callback = useRef(aoOuvir)

  useEffect(() => {
    callback.current = aoOuvir
  }, [aoOuvir])

  useEffect(
    () => () => {
      if (reconhecedor.current) reconhecedor.current.onend = null
      reconhecedor.current?.abort()
    },
    [],
  )

  const ouvir = useCallback(() => {
    const Construtor = construtor()
    if (!Construtor) {
      setEstado('nao-suportado')
      return
    }
    // Se o app estiver falando, para: senão o microfone ouve a própria voz do app.
    pararDeFalar()
    if (reconhecedor.current) reconhecedor.current.onend = null
    reconhecedor.current?.abort()

    const r = new Construtor()
    r.lang = 'pt-BR'
    r.continuous = true
    r.interimResults = true
    r.maxAlternatives = 1
    let final = ''
    let provisorio = ''
    let erro: EstadoVoz | null = null

    const relogios: ReturnType<typeof setTimeout>[] = []
    const limparRelogios = () => relogios.splice(0).forEach(clearTimeout)
    let silencio: ReturnType<typeof setTimeout> | undefined
    const encerrar = () => r.stop()
    relogios.push(setTimeout(() => !final && !provisorio && encerrar(), TEMPOS_ESCUTA.SEM_FALA_MS))
    relogios.push(setTimeout(encerrar, TEMPOS_ESCUTA.MAXIMO_MS))

    r.onresult = (e) => {
      // Remonta o texto inteiro a cada evento: alguns navegadores reenviam trechos já entregues.
      final = ''
      provisorio = ''
      for (let i = 0; i < e.results.length; i++) {
        const trecho = e.results[i][0]?.transcript ?? ''
        if (e.results[i].isFinal) final += trecho
        else provisorio += trecho
      }
      setParcial((final + provisorio).trim())
      clearTimeout(silencio)
      silencio = setTimeout(encerrar, TEMPOS_ESCUTA.SILENCIO_MS)
      relogios.push(silencio)
    }
    r.onerror = (e) => {
      if (e.error === 'aborted') return
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') erro = 'sem-permissao'
      // "no-speech": o onend decide com o que já foi ouvido.
      else if (e.error !== 'no-speech') erro = 'nao-entendi'
    }
    r.onend = () => {
      limparRelogios()
      reconhecedor.current = null
      // Se o navegador encerrar antes de fechar a última frase, vale o texto provisório.
      const texto = (final || provisorio).trim()
      if (erro === 'sem-permissao') setEstado('sem-permissao')
      else if (texto) {
        setEstado('parado')
        callback.current(texto)
      } else setEstado('nao-entendi')
    }
    reconhecedor.current = r
    setParcial('')
    setEstado('ouvindo')
    r.start()
  }, [])

  /** Encerra a escuta agora e usa o que já foi ouvido (a pessoa tocou de novo no microfone). */
  const concluir = useCallback(() => {
    if (reconhecedor.current) reconhecedor.current.stop()
    else setEstado('parado')
  }, [])

  /** Cancela sem usar o que foi ouvido. */
  const cancelar = useCallback(() => {
    if (reconhecedor.current) reconhecedor.current.onend = null
    reconhecedor.current?.abort()
    reconhecedor.current = null
    setEstado('parado')
  }, [])

  return { estado, parcial, ouvir, concluir, cancelar, definirEstado: setEstado }
}
