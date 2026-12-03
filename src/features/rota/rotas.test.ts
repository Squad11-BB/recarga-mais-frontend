import { describe, expect, it } from 'vitest'
import type { RotaDetalhada } from '../../services/contratos'
import { progressoNaRota } from './rotas'

// Rota em "L": ~1,1 km para o norte e depois ~1,1 km para o leste (0,01° ≈ 1,1 km).
const rota: RotaDetalhada = {
  distanciaKm: 2.2,
  duracaoMin: 6,
  geometria: [
    [-8.1, -34.9],
    [-8.095, -34.9],
    [-8.09, -34.9],
    [-8.09, -34.89],
  ],
  passos: [
    { instrucao: 'Siga para norte', distanciaM: 1105, rua: null, manobra: 'SIGA', inicio: 0 },
    { instrucao: 'Vire à direita na Rua A', distanciaM: 1102, rua: 'Rua A', manobra: 'DIREITA', inicio: 2 },
    { instrucao: 'Chegada', distanciaM: 0, rua: null, manobra: 'CHEGADA', inicio: 3 },
  ],
  fonte: 'SERVICO_ROTAS',
}

describe('progressoNaRota', () => {
  it('no começo: a próxima manobra é a curva à direita, a ~1,1 km', () => {
    const p = progressoNaRota(rota, { lat: -8.1, lng: -34.9 })
    expect(p.proximoPasso?.manobra).toBe('DIREITA')
    expect(p.ateProximoPassoM).toBeGreaterThan(1050)
    expect(p.ateProximoPassoM).toBeLessThan(1150)
    expect(p.restanteKm).toBeGreaterThan(2.1)
    expect(p.restanteKm).toBeLessThan(2.3)
    expect(p.foraDaRotaM).toBeLessThan(1)
  })

  it('no meio do primeiro trecho, um pouco ao lado da rua', () => {
    // ~20 m a leste da linha, na metade do caminho até a curva.
    const p = progressoNaRota(rota, { lat: -8.095, lng: -34.89982 })
    expect(p.proximoPasso?.manobra).toBe('DIREITA')
    expect(p.ateProximoPassoM).toBeGreaterThan(500)
    expect(p.ateProximoPassoM).toBeLessThan(600)
    expect(p.foraDaRotaM).toBeGreaterThan(10)
    expect(p.foraDaRotaM).toBeLessThan(30)
  })

  it('depois da curva: só falta a chegada', () => {
    const p = progressoNaRota(rota, { lat: -8.09, lng: -34.895 })
    expect(p.proximoPasso?.manobra).toBe('CHEGADA')
    expect(p.restanteKm).toBeGreaterThan(0.5)
    expect(p.restanteKm).toBeLessThan(0.6)
    expect(p.trecho).toBe(2)
  })

  it('lista as manobras que faltam, com a distância até cada uma', () => {
    const p = progressoNaRota(rota, { lat: -8.1, lng: -34.9 })
    expect(p.proximos.map((x) => x.passo.manobra)).toEqual(['DIREITA', 'CHEGADA'])
    expect(p.proximos[1].ateM).toBeGreaterThan(2150)
    expect(p.proximos[1].ateM).toBeLessThan(2300)
  })

  it('longe da rota: indica que saiu do caminho', () => {
    const p = progressoNaRota(rota, { lat: -8.095, lng: -34.88 })
    expect(p.foraDaRotaM).toBeGreaterThan(150)
  })
})
