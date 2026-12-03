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

/**
 * servico-indisponivel: o navegador tem o recurso, mas o serviço de voz dele não responde
 * (erro "network"; é o caso do Brave, que bloqueia o serviço do Google). sem-microfone: nenhum
 * microfone no aparelho.
 */
export type EstadoVoz =
  | 'parado'
  | 'ouvindo'
  | 'nao-entendi'
  | 'sem-permissao'
  | 'nao-suportado'
  | 'servico-indisponivel'
  | 'sem-microfone'

/** O Brave expõe o reconhecimento de voz, mas ele sempre falha: vale dizer isso na tela. */
export function navegadorEhBrave(): boolean {
  return typeof navigator !== 'undefined' && 'brave' in navigator
}

/**
 * Tempos da escuta. O navegador, sozinho, encerra na primeira pausa (no Android, às vezes logo
 * depois da primeira frase) e corta pedidos como "me leva para... é... o Marco Zero". Por isso
 * quem decide o fim é o app: quando o navegador fecha o microfone antes da hora, ele é religado
 * e o texto continua sendo juntado.
 */
export const TEMPOS_ESCUTA = {
  /** Sem ouvir nada desde que o microfone abriu. */
  SEM_FALA_MS: 10000,
  /** Silêncio depois da última palavra: a pessoa terminou de falar (quem dirige hesita). */
  SILENCIO_MS: 3500,
  /** Limite total, para o microfone não ficar aberto esquecido. */
  MAXIMO_MS: 30000,
  /** Religadas seguidas sem ouvir nada: o navegador está recusando o microfone. */
  MAXIMO_RELIGADAS_VAZIAS: 5,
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
  /** Encerra a escuta atual por decisão do app (silêncio, limite ou toque no microfone). */
  const encerrarAtual = useRef<(() => void) | null>(null)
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
    // Texto das sessões anteriores (quando o navegador fechou e o app religou o microfone).
    let anterior = ''
    let final = ''
    let provisorio = ''
    let erro: EstadoVoz | null = null
    let encerrando = false
    let religadasVazias = 0
    const juntar = (...partes: string[]) => partes.map((t) => t.trim()).filter(Boolean).join(' ')
    const ouvido = () => juntar(anterior, final || provisorio)

    const relogios: ReturnType<typeof setTimeout>[] = []
    const limparRelogios = () => relogios.splice(0).forEach(clearTimeout)
    let silencio: ReturnType<typeof setTimeout> | undefined
    const encerrar = () => {
      encerrando = true
      try {
        r.stop()
      } catch {
        // Já estava parado (entre uma religada e outra): o onend não vem, então encerra aqui.
        r.onend?.()
      }
    }
    encerrarAtual.current = encerrar
    relogios.push(setTimeout(() => !ouvido() && encerrar(), TEMPOS_ESCUTA.SEM_FALA_MS))
    relogios.push(setTimeout(encerrar, TEMPOS_ESCUTA.MAXIMO_MS))

    r.onresult = (e) => {
      // Remonta o texto da sessão a cada evento: alguns navegadores reenviam trechos já entregues.
      final = ''
      provisorio = ''
      for (let i = 0; i < e.results.length; i++) {
        const trecho = e.results[i][0]?.transcript ?? ''
        if (e.results[i].isFinal) final += trecho
        else provisorio += trecho
      }
      religadasVazias = 0
      setParcial(juntar(anterior, final + provisorio))
      clearTimeout(silencio)
      silencio = setTimeout(encerrar, TEMPOS_ESCUTA.SILENCIO_MS)
      relogios.push(silencio)
    }
    r.onerror = (e) => {
      if (e.error === 'aborted') return
      // "no-speech": o onend decide com o que já foi ouvido (e religa, se ainda houver tempo).
      if (e.error === 'no-speech') return
      console.warn('Reconhecimento de voz falhou:', e.error)
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') erro = 'sem-permissao'
      else if (e.error === 'network' || e.error === 'language-not-supported') erro = 'servico-indisponivel'
      else if (e.error === 'audio-capture') erro = 'sem-microfone'
      else erro = 'nao-entendi'
    }
    r.onend = () => {
      // O navegador fechou sozinho, antes da hora: religa e continua juntando o texto.
      const sessaoVazia = !(final || provisorio).trim()
      if (!encerrando && !erro && religadasVazias < TEMPOS_ESCUTA.MAXIMO_RELIGADAS_VAZIAS) {
        anterior = ouvido()
        final = ''
        provisorio = ''
        religadasVazias = sessaoVazia ? religadasVazias + 1 : 0
        try {
          r.start()
          return
        } catch {
          // Não deu para religar: encerra com o que já foi ouvido.
        }
      }
      limparRelogios()
      encerrarAtual.current = null
      reconhecedor.current = null
      // Se o navegador encerrar antes de fechar a última frase, vale o texto provisório.
      const texto = ouvido()
      if (erro && erro !== 'nao-entendi' && !texto) setEstado(erro)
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
    if (encerrarAtual.current) encerrarAtual.current()
    else setEstado('parado')
  }, [])

  /** Cancela sem usar o que foi ouvido. */
  const cancelar = useCallback(() => {
    if (reconhecedor.current) reconhecedor.current.onend = null
    reconhecedor.current?.abort()
    reconhecedor.current = null
    encerrarAtual.current = null
    setEstado('parado')
  }, [])

  return { estado, parcial, ouvir, concluir, cancelar, definirEstado: setEstado }
}
