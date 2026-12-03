import { useEffect, useState } from 'react'
import { api, usandoServidorSimulado } from '../../services/api'
import type { Coordenada, PassoRota, RotaDetalhada } from '../../services/contratos'
import type { EstadoTrajeto } from '../../components/mapa/cena'

/** Como desenhar o trajeto: só a rota pelas ruas é linha contínua. */
export function estadoDoTrajeto(rota: RotaDetalhada | null): EstadoTrajeto {
  if (!rota) return 'CALCULANDO'
  return rota.fonte === 'SERVICO_ROTAS' && rota.geometria.length > 1 ? 'REAL' : 'APROXIMADO'
}

export const AVISO_TRAJETO: Record<Exclude<EstadoTrajeto, 'REAL'>, string> = {
  CALCULANDO: 'Calculando a rota pelas ruas…',
  APROXIMADO: 'Rota aproximada',
}

// Origem arredondada em ~110 m: andar alguns metros não pede outra rota.
const chaveOrigem = (c: Coordenada) => `${c.lat.toFixed(3)},${c.lng.toFixed(3)}`
const chaveRota = (de: Coordenada, para: Coordenada) =>
  `${chaveOrigem(de)}>${para.lat.toFixed(5)},${para.lng.toFixed(5)}`

const rotasGuardadas = new Map<string, Promise<RotaDetalhada>>()

/** Busca a rota uma vez só por trecho. Falhas e rotas estimadas não ficam guardadas. */
export function obterRota(de: Coordenada, para: Coordenada): Promise<RotaDetalhada> {
  const chave = chaveRota(de, para)
  let pedido = rotasGuardadas.get(chave)
  if (!pedido) {
    pedido = api.calcularRota(de, para)
    rotasGuardadas.set(chave, pedido)
    pedido.then(
      (rota) => rota.fonte === 'ESTIMADO' && rotasGuardadas.delete(chave),
      () => rotasGuardadas.delete(chave),
    )
  }
  return pedido
}

/** O servidor continua calculando a rota real depois de devolver a estimada: vale tentar de novo. */
const NOVA_TENTATIVA_MS = 5000

/**
 * Rota pelas ruas de `de` até `para`. Enquanto não chega (ou se o serviço de rotas falhar),
 * devolve null e o mapa desenha a curva ilustrativa.
 */
export function useRota(de: Coordenada | null, para: Coordenada | null): RotaDetalhada | null {
  const chave = de && para ? chaveRota(de, para) : null
  const [resultado, setResultado] = useState<{ chave: string; rota: RotaDetalhada } | null>(null)

  useEffect(() => {
    if (!chave || !de || !para) return
    let ativo = true
    let relogio: ReturnType<typeof setTimeout> | undefined
    const buscar = (tentativa: number) =>
      obterRota(de, para)
        .then((rota) => {
          if (!ativo) return
          setResultado({ chave, rota })
          if (rota.fonte === 'ESTIMADO' && tentativa === 0 && !usandoServidorSimulado) {
            relogio = setTimeout(() => buscar(1), NOVA_TENTATIVA_MS)
          }
        })
        .catch(() => {})
    buscar(0)
    return () => {
      ativo = false
      clearTimeout(relogio)
    }
    // de e para entram pela chave (arredondada).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave])

  return resultado?.chave === chave ? resultado.rota : null
}

const preparadas = new Map<string, number>()
const VALIDADE_PREPARO_MS = 10 * 60_000

/**
 * Pede ao servidor para adiantar os tempos de viagem até os postos próximos.
 * Chamado enquanto o motorista ainda escolhe o destino: a recomendação sai com as rotas reais.
 */
export function usePrepararRotas(posicao: Coordenada | null) {
  const chave = posicao ? chaveOrigem(posicao) : null
  useEffect(() => {
    if (!chave || !posicao) return
    const ultima = preparadas.get(chave)
    if (ultima && Date.now() - ultima < VALIDADE_PREPARO_MS) return
    preparadas.set(chave, Date.now())
    api.prepararRotas(posicao).catch(() => preparadas.delete(chave))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave])
}

// ---------------------------------------------------------------------------------------------
// Progresso na rota (navegação)

export interface Progresso {
  /** Distância até o fim da rota, pelas ruas. */
  restanteKm: number
  /** Quão longe o motorista está da linha da rota. Acima de ~150 m, ele saiu da rota. */
  foraDaRotaM: number
  /** Próxima manobra (a curva que vem a seguir). */
  proximoPasso: PassoRota | null
  /** Distância até a próxima manobra. */
  ateProximoPassoM: number
  /** Trecho da `geometria` em que o motorista está (entre o ponto `trecho` e o seguinte). */
  trecho: number
  /** Todas as manobras que faltam, em ordem, com a distância de onde o motorista está até cada uma. */
  proximos: { passo: PassoRota; ateM: number }[]
}

/** Plano local em metros (suficiente para uma cidade). */
function plano(referencia: [number, number]) {
  const cosLat = Math.cos((referencia[0] * Math.PI) / 180)
  return ([lat, lng]: [number, number]) => [(lng - referencia[1]) * 111_320 * cosLat, (lat - referencia[0]) * 110_540]
}

export function progressoNaRota(rota: RotaDetalhada, posicao: Coordenada): Progresso {
  const g = rota.geometria
  if (g.length < 2) {
    return { restanteKm: rota.distanciaKm, foraDaRotaM: 0, proximoPasso: null, ateProximoPassoM: 0, trecho: 0, proximos: [] }
  }
  const xy = plano(g[0])
  const pts = g.map(xy)
  const [px, py] = xy([posicao.lat, posicao.lng])

  // Trecho da linha mais perto do motorista, com o ponto projetado nele.
  let melhor = { trecho: 0, distancia: Infinity, resto: 0 }
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i]
    const [bx, by] = pts[i + 1]
    const dx = bx - ax
    const dy = by - ay
    const tamanho2 = dx * dx + dy * dy
    const t = tamanho2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / tamanho2))
    const qx = ax + t * dx
    const qy = ay + t * dy
    const distancia = Math.hypot(px - qx, py - qy)
    if (distancia < melhor.distancia) melhor = { trecho: i, distancia, resto: Math.hypot(bx - qx, by - qy) }
  }

  // Distância acumulada desde o início da linha até cada ponto.
  const acumulado = [0]
  for (let i = 1; i < pts.length; i++) {
    acumulado.push(acumulado[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  }
  // De onde o motorista está até o ponto `indice` da linha, pelas ruas.
  const proximoPonto = melhor.trecho + 1
  const ate = (indice: number) =>
    melhor.resto + acumulado[Math.min(Math.max(indice, proximoPonto), pts.length - 1)] - acumulado[proximoPonto]

  const proximos = rota.passos.filter((p) => p.inicio > melhor.trecho).map((passo) => ({ passo, ateM: ate(passo.inicio) }))
  return {
    restanteKm: ate(pts.length - 1) / 1000,
    foraDaRotaM: melhor.distancia,
    proximoPasso: proximos[0]?.passo ?? null,
    ateProximoPassoM: proximos[0]?.ateM ?? 0,
    trecho: melhor.trecho,
    proximos,
  }
}
