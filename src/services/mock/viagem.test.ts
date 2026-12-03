import { describe, expect, it } from 'vitest'
import type { Coordenada, VeiculoInformado } from '../contratos'
import { criarPontos } from './dados'
import { RESERVA_DESTINO_PCT, avaliarParada, estimarTrecho, montarRede, nivelAoChegar, postosNoCaminho, ranquearParadas } from './viagem'

// Mesma conta do servidor simulado: uma parada por vez, como o app faz com "Seguir viagem".
const pontos = criarPontos()
const agora = new Date()
const PINA: Coordenada = { lat: -8.0985, lng: -34.8905 }
const SALVADOR: Coordenada = { lat: -12.9714, lng: -38.5014 }
const DOLPHIN: VeiculoInformado = {
  modeloId: 'byd-dolphin',
  capacidadeBateriaKWh: 44.9,
  consumoKWhPorKm: 0.146,
  potenciaMaxACkW: 7,
  potenciaMaxDCkW: 60,
  conectores: ['CCS2', 'TIPO2'],
  nivelBateriaPct: 35,
}

function proximaParada(origem: Coordenada, destino: Coordenada, veiculo: VeiculoInformado) {
  const rede = montarRede(pontos, destino, veiculo)
  return ranquearParadas(
    postosNoCaminho(pontos, origem, destino, veiculo, rede, agora)
      .map((p) => avaliarParada(p, veiculo, estimarTrecho(origem, p.localizacao), estimarTrecho(p.localizacao, destino), rede, agora))
      .filter((a) => a.motivo === null)
      .map((a) => a.item),
  )[0]
}

describe('modo viagem no servidor simulado', () => {
  it('perto: a bateria chega, sem parada', () => {
    const t = estimarTrecho(PINA, { lat: -8.1192, lng: -34.9013 })
    expect(nivelAoChegar(DOLPHIN.nivelBateriaPct, t.distanciaKm, DOLPHIN)).toBeGreaterThanOrEqual(RESERVA_DESTINO_PCT)
  })

  it('Recife → Salvador: chega, uma parada por vez', () => {
    let aqui = PINA
    let nivel = DOLPHIN.nivelBateriaPct
    const paradas: string[] = []
    while (nivelAoChegar(nivel, estimarTrecho(aqui, SALVADOR).distanciaKm, DOLPHIN) < RESERVA_DESTINO_PCT) {
      const parada = proximaParada(aqui, SALVADOR, { ...DOLPHIN, nivelBateriaPct: nivel })
      expect(parada, `sem parada depois de ${paradas.join(' → ')}`).toBeDefined()
      paradas.push(parada.ponto.nome)
      expect(paradas.length).toBeLessThan(15)
      aqui = parada.ponto.localizacao
      nivel = parada.viagem!.cargaAtePct
    }
    expect(paradas.length).toBeGreaterThan(1)
  })
})
