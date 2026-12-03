// Formulário de ponto de recarga do painel (US22). As regras são as mesmas do servidor
// (recarga-mais-backend/src/api/esquemas.ts, dadosPonto): o servidor confere de novo.

import type { Coordenada, DadosPonto, PontoRecarga, TipoConector } from '../../services/contratos'

/** Corrente que cada tipo admite: Tipo 2 é AC, CCS2 e CHAdeMO são DC, GB/T tem as duas versões. */
export const CORRENTE_DO_TIPO: Record<TipoConector, 'AC' | 'DC' | 'AMBAS'> = {
  TIPO2: 'AC',
  CCS2: 'DC',
  CHADEMO: 'DC',
  GBT: 'AMBAS',
}

/** Potência sugerida ao escolher o tipo. */
const POTENCIA_PADRAO: Record<TipoConector, number> = { TIPO2: 22, CCS2: 60, CHADEMO: 50, GBT: 60 }
export const LIMITE_AC_KW = 43

export interface ConectorForm {
  /** Só para a lista na tela (chave do React). */
  chave: string
  tipo: TipoConector
  potencia: string
  correnteDC: boolean
}

export interface FormPonto {
  nome: string
  endereco: string
  tempoMedio: string
  localizacao: Coordenada | null
  conectores: ConectorForm[]
}

export type CampoPonto = 'nome' | 'endereco' | 'tempoMedio' | 'localizacao' | 'conectores'
export type ErrosPonto = Partial<Record<CampoPonto, string>> & { porConector?: Record<string, string> }

let contador = 0
const novaChave = () => `c${++contador}`

export function novoConector(tipo: TipoConector = 'TIPO2'): ConectorForm {
  return { chave: novaChave(), tipo, potencia: String(POTENCIA_PADRAO[tipo]), correnteDC: CORRENTE_DO_TIPO[tipo] === 'DC' }
}

/** Ao trocar o tipo, a corrente e a potência acompanham, se ainda forem as sugeridas. */
export function trocarTipo(c: ConectorForm, tipo: TipoConector): ConectorForm {
  const corrente = CORRENTE_DO_TIPO[tipo]
  const potenciaPadrao = c.potencia === String(POTENCIA_PADRAO[c.tipo]) || c.potencia === ''
  return {
    ...c,
    tipo,
    correnteDC: corrente === 'AMBAS' ? c.correnteDC : corrente === 'DC',
    potencia: potenciaPadrao ? String(POTENCIA_PADRAO[tipo]) : c.potencia,
  }
}

export const formVazio = (): FormPonto => ({
  nome: '',
  endereco: '',
  tempoMedio: '30',
  localizacao: null,
  conectores: [novoConector('TIPO2')],
})

export function formDoPonto(p: PontoRecarga): FormPonto {
  return {
    nome: p.nome,
    endereco: p.endereco,
    tempoMedio: String(p.tempoMedioRecargaMin),
    localizacao: p.localizacao,
    conectores: p.conectores.map((c) => ({
      chave: novaChave(),
      tipo: c.tipo,
      potencia: String(c.potenciaKW),
      correnteDC: c.correnteDC,
    })),
  }
}

/** Aceita vírgula ou ponto como separador decimal. */
const numero = (texto: string) => Number(texto.trim().replace(',', '.'))

export function validarPonto(f: FormPonto): ErrosPonto {
  const e: ErrosPonto = {}
  if (f.nome.trim().length < 2) e.nome = 'Informe o nome do ponto.'
  if (f.endereco.trim().length < 5) e.endereco = 'Informe o endereço.'
  const tempo = numero(f.tempoMedio)
  if (!Number.isInteger(tempo) || tempo < 5 || tempo > 240) e.tempoMedio = 'Informe o tempo médio em minutos (5 a 240).'
  if (!f.localizacao) e.localizacao = 'Marque no mapa onde fica o ponto.'
  if (f.conectores.length === 0) e.conectores = 'Informe pelo menos um conector.'

  const porConector: Record<string, string> = {}
  for (const c of f.conectores) {
    const kw = numero(c.potencia)
    if (!Number.isFinite(kw) || kw < 2 || kw > 400) porConector[c.chave] = 'Potência de 2 a 400 kW.'
    else if (!c.correnteDC && kw > LIMITE_AC_KW) porConector[c.chave] = `Conector AC vai até ${LIMITE_AC_KW} kW.`
  }
  if (Object.keys(porConector).length > 0) {
    e.porConector = porConector
    e.conectores ??= 'Confira a potência dos conectores.'
  }
  return e
}

export const temErros = (e: ErrosPonto) => Object.keys(e).some((k) => k !== 'porConector') || !!e.porConector

export function paraDadosPonto(f: FormPonto): DadosPonto {
  return {
    nome: f.nome.trim(),
    endereco: f.endereco.trim(),
    localizacao: f.localizacao!,
    tempoMedioRecargaMin: numero(f.tempoMedio),
    conectores: f.conectores.map((c) => ({ tipo: c.tipo, potenciaKW: numero(c.potencia), correnteDC: c.correnteDC })),
  }
}
