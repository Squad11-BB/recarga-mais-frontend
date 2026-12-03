import { describe, expect, it } from 'vitest'
import { interpretarPorRegras, limparDestino } from './assistente'
import { criarApiSimulada } from './servidor'

describe('assistente de voz por palavras-chave (servidor simulado)', () => {
  it('destino: tira "me leva para" e artigos', () => {
    expect(interpretarPorRegras('Me leva para o Marco Zero')).toMatchObject({ intencao: 'IR_PARA_DESTINO', destino: 'marco zero' })
    expect(limparDestino('quero ir pro Parque da Jaqueira, por favor')).toBe('parque da jaqueira')
  })

  it('outros jeitos de pedir destino e o resto da frase cortado', () => {
    expect(limparDestino('leva eu no marco zero')).toBe('marco zero')
    expect(limparDestino('tô indo pra UFPE')).toBe('ufpe')
    expect(limparDestino('vou para o aeroporto mas preciso carregar antes')).toBe('aeroporto')
  })

  it('pedido de posto', () => {
    expect(interpretarPorRegras('minha bateria tá acabando').intencao).toBe('RECOMENDAR_POSTO')
    expect(interpretarPorRegras('onde eu carrego?').intencao).toBe('RECOMENDAR_POSTO')
  })

  it('fala vazia', () => {
    expect(interpretarPorRegras('  ').intencao).toBe('NAO_ENTENDI')
  })
})

describe('interpretarVoz no servidor simulado', () => {
  const api = criarApiSimulada()

  it('acha o lugar certo', async () => {
    const r = await api.interpretarVoz('quero ir pro shopping recife')
    expect(r.intencao).toBe('IR_PARA_DESTINO')
    expect(r.destinos[0].nome).toBe('Shopping Recife')
    expect((await api.interpretarVoz('me leva pro recife antigo')).destinos[0].nome).toBe('Marco Zero')
  })

  it('outro assunto e destino que não existe', async () => {
    expect((await api.interpretarVoz('qual vai ser a previsão do tempo amanhã')).intencao).toBe('FORA_DO_ESCOPO')
    expect((await api.interpretarVoz('me leva pra casa da vovó')).intencao).toBe('NAO_ENTENDI')
    expect((await api.interpretarVoz('vou pra casa da minha mãe, preciso carregar')).intencao).toBe('RECOMENDAR_POSTO')
  })
})
