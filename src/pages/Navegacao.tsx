import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowUp,
  ArrowUpLeft,
  ArrowUpRight,
  CornerUpLeft,
  CornerUpRight,
  MapPinCheck,
  RotateCw,
  Undo2,
} from 'lucide-react'
import { Botao, BotaoLink } from '../components/Botao'
import { PerguntaAjudou } from '../components/PerguntaAjudou'
import { jaAvaliada, responderAvaliacao } from '../features/recomendacao/avaliacao'
import { useCenaMapa } from '../components/mapa/cena'
import { useEmMovimento } from '../features/conducao/useEmMovimento'
import { useRecomendacao } from '../features/recomendacao/recomendacao'
import { useVeiculo } from '../features/veiculo/veiculo'
import { estadoDoTrajeto, progressoNaRota, useRota } from '../features/rota/rotas'
import { falar } from '../features/voz/fala'
import { distanciaKm } from '../lib/geo'
import { horaDaqui, km, minutos } from '../lib/formato'
import { usePainelDoCarro } from '../lib/useMediaQuery'
import type { Coordenada, Manobra } from '../services/contratos'
import estilos from './Navegacao.module.css'

/** Quantas manobras seguintes o painel do carro mostra, além da que está no topo. */
const PASSOS_SEGUINTES = 4

/** Distância que conta como "chegou". */
const CHEGADA_KM = 0.08
/** US39: ao encerrar, só pergunta se a viagem aconteceu (andou pelo menos isso desde o início). */
const VIAGEM_MINIMA_KM = 0.3
/** Mais longe que isso da linha da rota: o motorista saiu do caminho e a rota é recalculada. */
const FORA_DA_ROTA_M = 150

const ICONES: Record<Manobra, typeof ArrowUp> = {
  SIGA: ArrowUp,
  ESQUERDA: CornerUpLeft,
  DIREITA: CornerUpRight,
  LEVE_ESQUERDA: ArrowUpLeft,
  LEVE_DIREITA: ArrowUpRight,
  ROTATORIA: RotateCw,
  RETORNO: Undo2,
  CHEGADA: MapPinCheck,
}

function distanciaCurta(metros: number): string {
  if (metros >= 1000) return km(metros / 1000)
  return `${Math.max(10, Math.round(metros / 10) * 10)} m`
}

/**
 * Passo 5: rota, chegada e fila no posto.
 * /navegacao/destino: modo viagem, a bateria chega e o motorista segue direto para o destino.
 * Na parada de uma viagem, "Seguir viagem" registra a carga e calcula o próximo passo.
 * Com o serviço de rotas, segue o caminho pelas ruas e mostra a próxima curva.
 * Sem ele, mostra a distância restante estimada até o posto.
 */
export function Navegacao() {
  const { id = '' } = useParams()
  const navegar = useNavigate()
  // US39: estado da pergunta "A recomendação ajudou?" nesta navegação.
  const [avaliacao, setAvaliacao] = useState<'pendente' | 'respondeu' | 'pulou'>('pendente')
  const [encerrando, setEncerrando] = useState(false)
  const emMovimento = useEmMovimento()
  const painelDoCarro = usePainelDoCarro()
  // Posição do GPS ou, logo depois de uma parada da viagem, o posto onde o carro carregou.
  const { posicaoNaViagem: posicao, partirDaParada } = useRecomendacao()
  // Onde a navegação começou (a origem da rota muda quando o motorista sai do caminho; esta não).
  const [inicioViagem, setInicioViagem] = useState<Coordenada | null>(posicao)
  const { recomendacao, itemDoPonto, destino: destinoViagem } = useRecomendacao()
  const { atualizarBateria } = useVeiculo()
  const paraDestino = id === 'destino'
  const item = paraDestino ? null : itemDoPonto(id)
  // Para onde a navegação leva: o posto recomendado ou, seguindo direto, o destino da viagem.
  const alvo = paraDestino
    ? destinoViagem && {
        id: 'destino',
        nome: destinoViagem.nome,
        localizacao: destinoViagem.localizacao,
        distanciaKm: recomendacao?.viagem?.distanciaKm ?? 0,
        duracaoMin: recomendacao?.viagem?.duracaoMin ?? 0,
      }
    : item && {
        id: item.ponto.id,
        nome: item.ponto.nome,
        localizacao: item.ponto.localizacao,
        distanciaKm: item.distanciaKm,
        duracaoMin: item.tempoDeslocamentoMin,
      }
  const destino = alvo?.localizacao ?? null

  // A rota é pedida a partir de onde o motorista estava; só muda se ele sair do caminho.
  const [origemRota, setOrigemRota] = useState<Coordenada | null>(posicao)
  const origem = origemRota ?? posicao
  const rota = useRota(origem, destino)
  const real = rota?.fonte === 'SERVICO_ROTAS' && rota.geometria.length > 1 ? rota : null
  const progresso = real && posicao ? progressoNaRota(real, posicao) : null

  // Fixa a origem quando a primeira posição chega. Depois, só recalcula se o motorista saiu do
  // caminho e andou desde o último cálculo (GPS longe da rua não fica pedindo rota sem parar).
  // (Ajuste de estado durante a renderização: para assim que origemRota passa a ser a posição.)
  const foraDaRota = Boolean(progresso && progresso.foraDaRotaM > FORA_DA_ROTA_M)
  if (posicao && !inicioViagem) setInicioViagem(posicao)
  if (posicao && (!origemRota || (foraDaRota && distanciaKm(posicao, origemRota) * 1000 > FORA_DA_ROTA_M))) {
    setOrigemRota(posicao)
  }

  let restanteKm: number
  let restanteMin: number
  if (real && progresso) {
    restanteKm = progresso.restanteKm
    restanteMin = Math.max(1, Math.round(real.duracaoMin * Math.min(1, restanteKm / Math.max(real.distanciaKm, 0.1))))
  } else {
    restanteKm = alvo && posicao ? distanciaKm(posicao, alvo.localizacao) * 1.35 : (alvo?.distanciaKm ?? 0)
    const proporcao = alvo && alvo.distanciaKm > 0 ? Math.min(1, restanteKm / alvo.distanciaKm) : 1
    restanteMin = alvo ? Math.max(1, Math.round(alvo.duracaoMin * proporcao)) : 0
  }
  const chegou = Boolean(alvo && posicao && distanciaKm(posicao, alvo.localizacao) <= CHEGADA_KM)
  const passo = !chegou ? (progresso?.proximoPasso ?? null) : null

  // Fala a próxima instrução quando ela muda (e a chegada), respeitando o botão de silenciar.
  const ultimaFalada = useRef<string | null>(null)
  const falaDaVez = chegou ? `Você chegou a ${alvo?.nome ?? 'seu destino'}.` : passo?.instrucao
  useEffect(() => {
    if (!falaDaVez || falaDaVez === ultimaFalada.current) return
    ultimaFalada.current = falaDaVez
    falar(falaDaVez)
  }, [falaDaVez])

  // Desenha só o que falta: da posição atual até o fim da rota.
  const geometria =
    real && progresso && posicao
      ? ([[posicao.lat, posicao.lng], ...real.geometria.slice(progresso.trecho + 1)] as [number, number][])
      : undefined

  useCenaMapa({
    usuario: posicao,
    rota: alvo && posicao
      ? { de: posicao, para: alvo.localizacao, geometria, estado: estadoDoTrajeto(rota), avisoNoMapa: false }
      : null,
    marcadores: alvo
      ? [
          {
            id: alvo.id,
            posicao: alvo.localizacao,
            nome: alvo.nome,
            destaque: true,
            etiqueta: alvo.nome,
          },
        ]
      : [],
    descricao: alvo ? `Navegando até ${alvo.nome}. Faltam ${km(restanteKm)}.` : 'Mapa',
  })

  if (!alvo) return <Navigate to="/mapa" replace />

  // US39: pergunta ao chegar ou ao encerrar a rota, uma vez por recomendação.
  const viajou = Boolean(posicao && inicioViagem && distanciaKm(posicao, inicioViagem) >= VIAGEM_MINIMA_KM)
  const podePerguntar = Boolean(
    item && recomendacao && avaliacao === 'pendente' && !jaAvaliada(recomendacao.id) && (chegou || viajou),
  )
  // Depois de responder, o cartão fica para mostrar o "Obrigado".
  const mostrarPergunta = (chegou || encerrando) && (podePerguntar || avaliacao === 'respondeu')
  const responder = (ajudou: boolean | null) => {
    if (recomendacao && item) responderAvaliacao(recomendacao.id, item.ponto.id, ajudou)
    setAvaliacao(ajudou === null ? 'pulou' : 'respondeu')
    // Encerrando: depois da resposta, volta ao mapa (com tempo de ler o "Obrigado").
    if (encerrando) setTimeout(() => navegar('/mapa', { replace: true }), ajudou === null ? 0 : 1200)
  }
  // Parada de uma viagem: depois de carregar, a mesma conta roda de novo a partir daqui
  // (segue direto se a carga chega ao destino; senão, indica a próxima parada).
  const seguirViagem = item?.viagem
    ? () => {
        atualizarBateria(item.viagem!.cargaAtePct)
        partirDaParada(item.ponto.localizacao)
        navegar('/recomendacoes', { replace: true })
      }
    : null
  const encerrar = () => {
    if (podePerguntar) setEncerrando(true)
    else navegar('/mapa', { replace: true })
  }

  const Icone = chegou ? MapPinCheck : passo ? ICONES[passo.manobra] : CornerUpRight
  // As manobras depois da que está no topo.
  const seguintes = !chegou && progresso ? progresso.proximos.slice(1, 1 + PASSOS_SEGUINTES) : []

  return (
    <div className={estilos.tela}>
      <h1 className="visualmente-oculto">Navegação até {alvo.nome}</h1>
      <div className={estilos.topo}>
        <div className={estilos.instrucao} role="status" aria-live="polite">
          <Icone aria-hidden size={44} className={estilos.icone} />
          <div>
            {chegou ? (
              <>
                <p className={`${estilos.distancia} numeros`}>Você chegou</p>
                <p className={estilos.rua}>{alvo.nome}</p>
              </>
            ) : passo && progresso ? (
              <>
                <p className={`${estilos.distancia} numeros`}>
                  {passo.manobra === 'CHEGADA' ? km(restanteKm) : distanciaCurta(progresso.ateProximoPassoM)}
                </p>
                <p className={estilos.rua}>
                  {passo.manobra === 'CHEGADA' ? `até ${alvo.nome}` : passo.instrucao}
                </p>
              </>
            ) : (
              <>
                <p className={`${estilos.distancia} numeros`}>{km(restanteKm)}</p>
                <p className={estilos.rua}>até {alvo.nome}</p>
              </>
            )}
          </div>
        </div>

        {painelDoCarro && seguintes.length > 0 && (
          <section className={estilos.proximos} aria-labelledby="titulo-proximos">
            <h2 id="titulo-proximos" className={estilos.proximosTitulo}>
              Próximos passos
            </h2>
            <ol className={estilos.lista}>
              {seguintes.map(({ passo: p, ateM }) => {
                const IconePasso = ICONES[p.manobra]
                return (
                  <li key={`${p.inicio}-${p.instrucao}`} className={estilos.passo}>
                    <IconePasso aria-hidden size={30} className={estilos.passoIcone} />
                    <span className={estilos.passoTexto}>{p.instrucao}</span>
                    <span className={`${estilos.passoDistancia} numeros`}>em {distanciaCurta(ateM)}</span>
                  </li>
                )
              })}
            </ol>
          </section>
        )}
        {!painelDoCarro && seguintes[0] && (
          <p className={estilos.depois}>
            Depois: {seguintes[0].passo.instrucao.charAt(0).toLowerCase() + seguintes[0].passo.instrucao.slice(1)}
          </p>
        )}
      </div>

      <div className={estilos.base}>
        <div className={estilos.resumo}>
          <div className={estilos.resumoLinha}>
            <p className={`${estilos.tempo} numeros`}>{chegou ? '0 min' : minutos(restanteMin)}</p>
            <p className={`${estilos.km} numeros`}>{km(restanteKm)}</p>
          </div>
          <p className={estilos.chegada}>Chegada às {horaDaqui(chegou ? 0 : restanteMin)}</p>
          {item && (
            <p className={estilos.fila}>
              Fila no posto: <strong className="numeros">{minutos(item.tempoEsperaMin)}</strong>
            </p>
          )}
          {item?.viagem && (
            <p className={estilos.fila}>
              Parada da viagem: carregue até <strong className="numeros">{item.viagem.cargaAtePct}%</strong>
            </p>
          )}
          {rota && !real && <p className={estilos.estimada}>Rota aproximada: o serviço de rotas não respondeu.</p>}
        </div>

        {seguirViagem && (chegou || !emMovimento) && (
          <Botao variante={chegou ? undefined : 'secundario'} onClick={seguirViagem}>
            Carreguei: seguir viagem
          </Botao>
        )}
        {item &&
          (emMovimento ? (
            <Botao variante="secundario" tamanho="parado" bloqueado>
              Reportar fila ao estacionar
            </Botao>
          ) : (
            <BotaoLink to={`/posto/${item.ponto.id}/fila`} variante="secundario" tamanho="parado">
              Reportar fila
            </BotaoLink>
          ))}
        {mostrarPergunta && (
          <PerguntaAjudou aoResponder={responder} textoPular={encerrando ? 'Agora não, encerrar' : 'Agora não'} />
        )}
        {!encerrando && (
          <Botao variante="secundario" onClick={encerrar}>
            Encerrar rota
          </Botao>
        )}
      </div>
    </div>
  )
}
