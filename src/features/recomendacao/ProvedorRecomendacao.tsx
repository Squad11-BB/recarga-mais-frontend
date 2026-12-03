import { type ReactNode, useCallback, useMemo, useRef, useState } from 'react'
import { api } from '../../services/api'
import type { Coordenada, Destino, Recomendacao } from '../../services/contratos'
import { distanciaKm } from '../../lib/geo'
import { FalhaApi, foiCancelado } from '../../services/http'
import { useLocalizacao } from '../localizacao/localizacao'
import { useVeiculo } from '../veiculo/veiculo'
import {
  ContextoRecomendacao,
  type ContextoRecomendacaoValor,
  type EstadoRecomendacao,
  NIVEL_ALVO_PCT,
  RAIO_BUSCA_KM,
  RAIO_MAXIMO_KM,
} from './recomendacao'

export function ProvedorRecomendacao({ children }: { children: ReactNode }) {
  const { posicao } = useLocalizacao()
  const { veiculo } = useVeiculo()
  const [estado, setEstado] = useState<EstadoRecomendacao>('ocioso')
  const [recomendacao, setRecomendacao] = useState<Recomendacao | null>(null)
  const [erro, setErro] = useState<FalhaApi | null>(null)
  const [destino, setDestino] = useState<Destino | null>(null)
  const [soPostosPerto, setSoPostosPerto] = useState(false)
  // Posto de onde sai a próxima etapa da viagem, e onde estava o GPS naquela hora.
  const [partida, setPartida] = useState<{ local: Coordenada; gpsNaHora: Coordenada | null } | null>(null)
  const definirDestino = useCallback((d: Destino | null) => {
    setDestino(d)
    setSoPostosPerto(false)
    setPartida(null)
  }, [])
  // O carro andou de verdade: volta a valer o GPS. (Ajuste de estado durante a renderização.)
  if (partida && posicao && partida.gpsNaHora && distanciaKm(posicao, partida.gpsNaHora) > 0.3) setPartida(null)
  const posicaoNaViagem = partida?.local ?? posicao
  // Já carregou: o pedido de "carregar mesmo assim" acabou, a viagem segue com a conta normal.
  const partirDaParada = useCallback(
    (local: Coordenada) => {
      setPartida({ local, gpsNaHora: posicao })
      setSoPostosPerto(false)
    },
    [posicao],
  )
  const [raioKm, setRaioKm] = useState(RAIO_BUSCA_KM)
  const controle = useRef<AbortController | null>(null)

  const cancelar = useCallback(() => {
    controle.current?.abort()
    controle.current = null
    setEstado((atual) => (atual === 'carregando' ? (recomendacao ? 'pronto' : 'ocioso') : atual))
  }, [recomendacao])

  const carregar = useCallback(async () => {
    // Sem localização, o cálculo parte do destino informado.
    const origem = posicaoNaViagem ?? destino?.localizacao ?? null
    if (!origem || !veiculo) return
    controle.current?.abort()
    const atual = new AbortController()
    controle.current = atual
    setEstado('carregando')
    setErro(null)
    try {
      const resposta = await api.recomendar(
        {
          origem,
          veiculo,
          nivelAlvoPct: NIVEL_ALVO_PCT,
          raioBuscaKm: raioKm,
          // "Carregar mesmo assim" mantém o destino: os postos vêm pelo tempo até lá, sem desvio grande.
          ...(destino
            ? { destino: { nome: destino.nome, localizacao: destino.localizacao }, ...(soPostosPerto ? { carregarMesmoAssim: true } : {}) }
            : {}),
        },
        atual.signal,
      )
      if (controle.current !== atual) return
      setRecomendacao(resposta)
      setEstado('pronto')
    } catch (e) {
      if (foiCancelado(e) || controle.current !== atual) return
      setErro(e instanceof FalhaApi ? e : new FalhaApi('APP-REC-001', 'Não foi possível calcular a recomendação.'))
      setEstado('erro')
    } finally {
      if (controle.current === atual) controle.current = null
    }
  }, [posicaoNaViagem, veiculo, destino, soPostosPerto, raioKm])

  const valor = useMemo<ContextoRecomendacaoValor>(
    () => ({
      estado,
      recomendacao,
      erro,
      destino,
      definirDestino,
      soPostosPerto,
      verPostosPerto: () => setSoPostosPerto(true),
      posicaoNaViagem,
      partirDaParada,
      raioKm,
      ampliarBusca: () => setRaioKm((r) => Math.min(RAIO_MAXIMO_KM, r * 2)),
      carregar,
      cancelar,
      itemDoPonto: (pontoId) => recomendacao?.itens.find((i) => i.ponto.id === pontoId) ?? null,
    }),
    [estado, recomendacao, erro, destino, definirDestino, soPostosPerto, posicaoNaViagem, partirDaParada, raioKm, carregar, cancelar],
  )

  return <ContextoRecomendacao.Provider value={valor}>{children}</ContextoRecomendacao.Provider>
}
