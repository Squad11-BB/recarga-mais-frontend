import { describe, expect, it } from 'vitest'
import { formDoPonto, formVazio, novoConector, paraDadosPonto, temErros, trocarTipo, validarPonto } from './formPonto'

const valido = () => ({
  ...formVazio(),
  nome: 'Eletroposto Teste',
  endereco: 'Av. Boa Viagem, 1000',
  localizacao: { lat: -8.1, lng: -34.885 },
})

describe('formulário de ponto (US22)', () => {
  it('formulário novo começa com um conector Tipo 2 AC e sem local', () => {
    const f = formVazio()
    expect(f.conectores).toHaveLength(1)
    expect(f.conectores[0]).toMatchObject({ tipo: 'TIPO2', correnteDC: false, potencia: '22' })
    expect(validarPonto(f).localizacao).toBe('Marque no mapa onde fica o ponto.')
  })

  it('aceita um ponto completo e converte para o formato da API (vírgula decimal inclusive)', () => {
    const f = valido()
    f.conectores = [{ ...novoConector('CCS2'), potencia: '62,5' }]
    expect(temErros(validarPonto(f))).toBe(false)
    expect(paraDadosPonto(f)).toEqual({
      nome: 'Eletroposto Teste',
      endereco: 'Av. Boa Viagem, 1000',
      localizacao: { lat: -8.1, lng: -34.885 },
      tempoMedioRecargaMin: 30,
      conectores: [{ tipo: 'CCS2', potenciaKW: 62.5, correnteDC: true }],
    })
  })

  it('trocar o tipo ajusta corrente e potência sugerida, mas preserva potência digitada', () => {
    const tipo2 = novoConector('TIPO2')
    expect(trocarTipo(tipo2, 'CCS2')).toMatchObject({ correnteDC: true, potencia: '60' })
    expect(trocarTipo({ ...tipo2, potencia: '11' }, 'CCS2')).toMatchObject({ correnteDC: true, potencia: '11' })
    // GB/T aceita as duas: mantém a corrente que estava.
    expect(trocarTipo(tipo2, 'GBT').correnteDC).toBe(false)
  })

  it('marca o conector com potência fora da faixa ou AC acima de 43 kW', () => {
    const f = valido()
    const ac = { ...novoConector('GBT'), correnteDC: false, potencia: '60' }
    const zero = { ...novoConector('CCS2'), potencia: '0' }
    f.conectores = [ac, zero]
    const e = validarPonto(f)
    expect(e.porConector?.[ac.chave]).toBe('Conector AC vai até 43 kW.')
    expect(e.porConector?.[zero.chave]).toBe('Potência de 2 a 400 kW.')
    expect(e.conectores).toBe('Confira a potência dos conectores.')
  })

  it('exige nome, endereço, tempo médio de 5 a 240 e ao menos um conector', () => {
    const e = validarPonto({ nome: ' ', endereco: 'Rua', tempoMedio: '3', localizacao: null, conectores: [] })
    expect(Object.keys(e).sort()).toEqual(['conectores', 'endereco', 'localizacao', 'nome', 'tempoMedio'])
  })

  it('carrega um ponto existente para edição', () => {
    const f = formDoPonto({
      id: 'p1',
      nome: 'Garagem',
      endereco: 'Rua A, 10',
      localizacao: { lat: -8, lng: -34.9 },
      conectores: [{ id: 'c1', tipo: 'CHADEMO', potenciaKW: 50, correnteDC: true }],
      situacao: 'LIVRE',
      veiculosNaFila: 0,
      tempoMedioRecargaMin: 40,
      atualizadoEm: null,
    })
    expect(f).toMatchObject({ nome: 'Garagem', tempoMedio: '40', localizacao: { lat: -8, lng: -34.9 } })
    expect(f.conectores[0]).toMatchObject({ tipo: 'CHADEMO', potencia: '50', correnteDC: true })
  })
})
