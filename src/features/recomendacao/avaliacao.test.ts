import { beforeEach, describe, expect, it, vi } from 'vitest'

const avaliarRecomendacao = vi.fn(async () => {})
vi.mock('../../services/api', () => ({ api: { avaliarRecomendacao } }))

const { jaAvaliada, responderAvaliacao } = await import('./avaliacao')

describe('"A recomendação ajudou?" no app (US39)', () => {
  beforeEach(() => {
    localStorage.clear()
    avaliarRecomendacao.mockClear()
  })

  it('envia a resposta e não pergunta de novo a mesma recomendação', () => {
    expect(jaAvaliada('r1')).toBe(false)
    responderAvaliacao('r1', 'p1', true)
    expect(avaliarRecomendacao).toHaveBeenCalledWith('r1', { pontoId: 'p1', ajudou: true })
    expect(jaAvaliada('r1')).toBe(true)
    expect(jaAvaliada('r2')).toBe(false)
  })

  it('"Agora não" também encerra a pergunta, sem enviar nada', () => {
    responderAvaliacao('r3', 'p1', null)
    expect(avaliarRecomendacao).not.toHaveBeenCalled()
    expect(jaAvaliada('r3')).toBe(true)
  })

  it('falha de rede não aparece para o motorista', async () => {
    avaliarRecomendacao.mockRejectedValueOnce(new Error('sem rede'))
    expect(() => responderAvaliacao('r4', 'p1', false)).not.toThrow()
    await Promise.resolve()
  })
})
