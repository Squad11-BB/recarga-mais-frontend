import { type ReactNode, useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CircleUserRound, MapPinOff } from 'lucide-react'
import { Atalhos } from '../components/Atalhos'
import { Aviso } from '../components/Aviso'
import { Botao } from '../components/Botao'
import { BotaoVoz } from '../components/BotaoVoz'
import { CardMelhorAgora } from '../components/CardRecomendacao'
import { ChipBateria } from '../components/ChipBateria'
import { useCenaMapa } from '../components/mapa/cena'
import { useDestinos } from '../features/destino/useDestinos'
import { useLocalizacao } from '../features/localizacao/localizacao'
import { useRecomendacao } from '../features/recomendacao/recomendacao'
import { useSessao } from '../features/sessao/sessao'
import { useVeiculo } from '../features/veiculo/veiculo'
import { avisoBateriaBaixa, deveFalarAvisoBateria } from '../features/veiculo/bateriaBaixa'
import { falar } from '../features/voz/fala'
import { distanciaKm } from '../lib/geo'
import { usePainelDoCarro } from '../lib/useMediaQuery'
import { usandoServidorSimulado } from '../services/api'
import estilos from './Mapa.module.css'

/** Raio dos postos mostrados no mapa inicial, antes de o motorista escolher o destino. */
const RAIO_MAPA_KM = 8

/** Passo 1: o app abre direto no mapa, com os postos próximos marcados. */
export function Mapa() {
  const navegar = useNavigate()
  const painelDoCarro = usePainelDoCarro()
  const { usuario } = useSessao()
  const { consentimento, posicao, estadoGps, conceder } = useLocalizacao()
  const { veiculo } = useVeiculo()
  const { estado, recomendacao, carregar, definirDestino, raioKm } = useRecomendacao()
  const { atalhos } = useDestinos()

  // Primeira vez: consentimento de localização e depois o veículo.
  useEffect(() => {
    if (consentimento === 'pendente') navegar('/localizacao', { replace: true })
    else if (!veiculo) navegar('/veiculo', { replace: true })
  }, [consentimento, veiculo, navegar])

  // Assim que houver posição e veículo, calcula a melhor opção.
  const chavePosicao = posicao ? `${posicao.lat.toFixed(3)},${posicao.lng.toFixed(3)}` : null
  useEffect(() => {
    if (!chavePosicao || !veiculo) return
    definirDestino(null)
    void carregar()
    // Recalcula quando a posição muda uns 100 m, o veículo muda ou a área de busca aumenta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chavePosicao, veiculo?.modeloId, veiculo?.nivelBateriaPct, raioKm])

  // O serviço de rotas gratuito às vezes passa de 1,2 s e a primeira resposta sai estimada.
  // O servidor termina o cálculo em segundo plano: uma nova tentativa, pouco depois, já vem
  // com as rotas reais. Uma vez só por posição.
  const estimada = recomendacao?.avisos.includes('DESLOCAMENTO_ESTIMADO') ?? false
  const tentouDeNovo = useRef<string | null>(null)
  useEffect(() => {
    if (!estimada || usandoServidorSimulado || !chavePosicao || tentouDeNovo.current === chavePosicao) return
    tentouDeNovo.current = chavePosicao
    const relogio = setTimeout(() => void carregar(), 3000)
    return () => clearTimeout(relogio)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estimada, chavePosicao])

  const melhor = recomendacao?.itens[0] ?? null
  const aviso = veiculo && estado === 'pronto' ? avisoBateriaBaixa(veiculo.nivelBateriaPct, melhor) : null

  // US44: o texto fica sempre no card; a voz sai uma vez por uso do app e de novo só se a
  // bateria ficar crítica (o som respeita o silenciar).
  useEffect(() => {
    if (aviso && veiculo && deveFalarAvisoBateria(veiculo.nivelBateriaPct)) falar(aviso.fala)
  }, [aviso, veiculo])

  // Sem destino, o mapa mostra só os postos do entorno, todos iguais: nenhum vem em destaque.
  const postosPerto = posicao
    ? (recomendacao?.itens ?? []).filter((item) => distanciaKm(posicao, item.ponto.localizacao) <= RAIO_MAPA_KM)
    : []

  useCenaMapa({
    usuario: posicao,
    rota: null,
    // Etiqueta do painel do carro; no celular, ficaria escondida atrás do chip da bateria.
    rotulo: painelDoCarro ? 'Postos próximos' : undefined,
    marcadores: postosPerto.map((item) => ({
      id: item.ponto.id,
      posicao: item.ponto.localizacao,
      nome: item.ponto.nome,
      destaque: false,
      aoTocar: () => navegar(`/posto/${item.ponto.id}`),
    })),
    descricao: postosPerto.length
      ? `Mapa com ${postosPerto.length} ${postosPerto.length === 1 ? 'posto' : 'postos'} a até ${RAIO_MAPA_KM} km.`
      : 'Mapa da cidade',
  })

  const escolherAtalho = (atalho: 'casa' | 'trabalho' | 'outros') => {
    if (atalho === 'outros') return navegar('/destino')
    const destino = atalhos[atalho]
    if (!destino) return navegar(`/destino?definir=${atalho}`)
    definirDestino(destino)
    navegar('/recomendacoes')
  }

  let conteudoCard: ReactNode = null
  if (!posicao) {
    const bloqueadoNoNavegador = estadoGps === 'bloqueado'
    conteudoCard = (
      <Aviso
        titulo="Sem acesso à localização"
        icone={<MapPinOff aria-hidden size={22} />}
        acoes={
          <>
            <Botao
              tamanho="parado"
              variante="secundario"
              onClick={conceder}
              disabled={bloqueadoNoNavegador || estadoGps === 'buscando'}
              carregando={estadoGps === 'buscando'}
              textoCarregando="Buscando sua localização"
            >
              Ativar localização
            </Botao>
            <Botao tamanho="parado" variante="secundario" onClick={() => navegar('/destino?modo=origem')}>
              Informar minha localização
            </Botao>
          </>
        }
      >
        {bloqueadoNoNavegador
          ? 'A localização está bloqueada no navegador. Libere nas configurações do site ou informe onde você está.'
          : 'Mostrando a cidade. Diga o destino ou ative a localização.'}
      </Aviso>
    )
  } else if (melhor && aviso) {
    // Sem destino, o topo fica livre: os postos aparecem só como pinos no mapa. O card volta
    // apenas com a bateria baixa (US44), para indicar onde carregar sem o motorista pedir.
    conteudoCard = <CardMelhorAgora item={melhor} criterio={recomendacao!.criterio} avisoBateria={aviso.texto} />
  }

  return (
    <div className={estilos.tela}>
      <h1 className="visualmente-oculto">Recarga+ · Mapa</h1>
      <div className={estilos.topo}>
        <div className={estilos.linhaTopo}>
          <ChipBateria expandido={painelDoCarro} />
          <Link
            to={usuario ? '/perfil' : '/login'}
            className={estilos.avatar}
            aria-label={usuario ? `Perfil de ${usuario.nome}` : 'Entrar ou criar conta'}
          >
            <CircleUserRound aria-hidden size={24} />
          </Link>
        </div>
        <div aria-live="polite">{conteudoCard}</div>
      </div>

      <div className={estilos.base}>
        <BotaoVoz onAbrir={() => navegar('/destino')} onFalar={() => navegar('/destino?falar=1')} />
        <Atalhos aoEscolher={escolherAtalho} />
      </div>
    </div>
  )
}
