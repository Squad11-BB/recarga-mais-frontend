import { describe, expect, it } from 'vitest'
import type { ItemRecomendacao } from '../../services/contratos'
import { avisoBateriaBaixa, bateriaBaixa } from './bateriaBaixa'

const melhor = { ponto: { nome: 'Eletroposto Piedade' }, tempoTotalMin: 12 } as ItemRecomendacao

describe('aviso de bateria baixa (US44)', () => {
  it('conta como baixa até 20%', () => {
    expect(bateriaBaixa(20)).toBe(true)
    expect(bateriaBaixa(0)).toBe(true)
    expect(bateriaBaixa(21)).toBe(false)
  })

  it('sugere o posto indicado, na tela e em voz', () => {
    const aviso = avisoBateriaBaixa(15, melhor)
    expect(aviso?.texto).toBe('Bateria em 15%. Carregue agora: este é o posto indicado para o seu carro.')
    expect(aviso?.fala).toBe('Bateria baixa, 15 por cento. Sugestão: carregar em Eletroposto Piedade, 12 minutos no total.')
  })

  it('não avisa com bateria boa nem sem posto para sugerir', () => {
    expect(avisoBateriaBaixa(60, melhor)).toBeNull()
    expect(avisoBateriaBaixa(10, null)).toBeNull()
  })

  it('singular quando é 1 minuto', () => {
    expect(avisoBateriaBaixa(5, { ...melhor, tempoTotalMin: 1 })?.fala).toContain('1 minuto no total')
  })
})
