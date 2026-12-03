// Dados de exemplo para o servidor simulado.
// Os postos são fictícios: Recife e região (aqui) e o resto do Nordeste (nordeste.ts).
// As especificações dos carros são aproximadas e servem só para demonstração.

import type { Destino, ModeloVeiculo, PontoRecarga, SolicitacaoRecebida, Usuario } from '../contratos'
import { LUGARES_NORDESTE, POSTOS_NORDESTE, type PostoRegional } from './nordeste'

export const CENTRO_RECIFE = { lat: -8.0631, lng: -34.8711 }

export const MODELOS: ModeloVeiculo[] = [
  { id: 'byd-dolphin', fabricante: 'BYD', nome: 'Dolphin', capacidadeBateriaKWh: 44.9, consumoKWhPorKm: 0.146, potenciaMaxACkW: 7, potenciaMaxDCkW: 60, conectores: ['CCS2', 'TIPO2'] },
  { id: 'byd-dolphin-mini', fabricante: 'BYD', nome: 'Dolphin Mini', capacidadeBateriaKWh: 38, consumoKWhPorKm: 0.12, potenciaMaxACkW: 6.6, potenciaMaxDCkW: 40, conectores: ['CCS2', 'TIPO2'] },
  { id: 'byd-seal', fabricante: 'BYD', nome: 'Seal', capacidadeBateriaKWh: 82.5, consumoKWhPorKm: 0.165, potenciaMaxACkW: 7, potenciaMaxDCkW: 150, conectores: ['CCS2', 'TIPO2'] },
  { id: 'byd-yuan-plus', fabricante: 'BYD', nome: 'Yuan Plus', capacidadeBateriaKWh: 60.5, consumoKWhPorKm: 0.165, potenciaMaxACkW: 7, potenciaMaxDCkW: 88, conectores: ['CCS2', 'TIPO2'] },
  { id: 'gwm-ora-03', fabricante: 'GWM', nome: 'Ora 03', capacidadeBateriaKWh: 48, consumoKWhPorKm: 0.15, potenciaMaxACkW: 6.6, potenciaMaxDCkW: 64, conectores: ['CCS2', 'TIPO2'] },
  { id: 'renault-kwid-etech', fabricante: 'Renault', nome: 'Kwid E-Tech', capacidadeBateriaKWh: 26.8, consumoKWhPorKm: 0.13, potenciaMaxACkW: 7, potenciaMaxDCkW: 30, conectores: ['CCS2', 'TIPO2'] },
  { id: 'volvo-ex30', fabricante: 'Volvo', nome: 'EX30', capacidadeBateriaKWh: 69, consumoKWhPorKm: 0.17, potenciaMaxACkW: 11, potenciaMaxDCkW: 153, conectores: ['CCS2', 'TIPO2'] },
  { id: 'chevrolet-bolt', fabricante: 'Chevrolet', nome: 'Bolt EV', capacidadeBateriaKWh: 66, consumoKWhPorKm: 0.16, potenciaMaxACkW: 7.2, potenciaMaxDCkW: 55, conectores: ['CCS2', 'TIPO2'] },
  { id: 'nissan-leaf', fabricante: 'Nissan', nome: 'Leaf', capacidadeBateriaKWh: 40, consumoKWhPorKm: 0.17, potenciaMaxACkW: 6.6, potenciaMaxDCkW: 50, conectores: ['CHADEMO', 'TIPO2'] },
]

const minutosAtras = (min: number) => new Date(Date.now() - min * 60_000).toISOString()

/** Recife (abaixo) e o resto do Nordeste (nordeste.ts, a mesma lista do banco). */
export function criarPontos(): PontoRecarga[] {
  return [...criarPontosRecife(), ...POSTOS_NORDESTE.map(paraPontoRecarga)]
}

function paraPontoRecarga(p: PostoRegional): PontoRecarga {
  const [situacao, fila, haMin] = p.status
  return {
    id: `p-${p.chave}`,
    nome: p.nome,
    endereco: p.endereco,
    localizacao: { lat: p.lat, lng: p.lng },
    conectores: p.conectores.map(([tipo, potenciaKW, correnteDC], i) => ({ id: `c${i + 1}`, tipo, potenciaKW, correnteDC })),
    situacao,
    veiculosNaFila: fila,
    tempoMedioRecargaMin: p.tempoMedio,
    atualizadoEm: minutosAtras(haMin),
  }
}

function criarPontosRecife(): PontoRecarga[] {
  return [
    {
      id: 'p-beira-mar', nome: 'Eletroposto Beira-Mar', endereco: 'Av. Boa Viagem, 3200 · Boa Viagem',
      localizacao: { lat: -8.1196, lng: -34.8963 },
      conectores: [
        { id: 'c1', tipo: 'CCS2', potenciaKW: 60, correnteDC: true },
        { id: 'c2', tipo: 'TIPO2', potenciaKW: 22, correnteDC: false },
      ],
      situacao: 'EM_FILA', veiculosNaFila: 2, tempoMedioRecargaMin: 30, atualizadoEm: minutosAtras(6),
    },
    {
      id: 'p-cais', nome: 'Recarga Cais do Apolo', endereco: 'Cais do Apolo, 222 · Bairro do Recife',
      localizacao: { lat: -8.0612, lng: -34.8722 },
      conectores: [
        { id: 'c1', tipo: 'TIPO2', potenciaKW: 22, correnteDC: false },
        { id: 'c2', tipo: 'TIPO2', potenciaKW: 22, correnteDC: false },
      ],
      situacao: 'EM_FILA', veiculosNaFila: 1, tempoMedioRecargaMin: 32, atualizadoEm: minutosAtras(4),
    },
    {
      id: 'p-casa-forte', nome: 'Ponto Verde Casa Forte', endereco: 'Praça de Casa Forte, 50 · Casa Forte',
      localizacao: { lat: -8.0365, lng: -34.9196 },
      conectores: [{ id: 'c1', tipo: 'CCS2', potenciaKW: 100, correnteDC: true }],
      situacao: 'LIVRE', veiculosNaFila: 0, tempoMedioRecargaMin: 25, atualizadoEm: minutosAtras(12),
    },
    {
      id: 'p-gracas', nome: 'Estação Graças', endereco: 'Rua das Graças, 410 · Graças',
      localizacao: { lat: -8.048, lng: -34.897 },
      conectores: [
        { id: 'c1', tipo: 'CCS2', potenciaKW: 50, correnteDC: true },
        { id: 'c2', tipo: 'CHADEMO', potenciaKW: 50, correnteDC: true },
      ],
      situacao: 'OCUPADO', veiculosNaFila: 0, tempoMedioRecargaMin: 28, atualizadoEm: minutosAtras(48),
    },
    {
      id: 'p-pina', nome: 'Garagem Pina Energia', endereco: 'Av. Herculano Bandeira, 900 · Pina',
      localizacao: { lat: -8.0905, lng: -34.884 },
      conectores: [{ id: 'c1', tipo: 'CCS2', potenciaKW: 120, correnteDC: true }],
      situacao: 'LIVRE', veiculosNaFila: null, tempoMedioRecargaMin: 22, atualizadoEm: null,
    },
    {
      id: 'p-madalena', nome: 'Eletroposto Madalena', endereco: 'Rua Real da Torre, 1200 · Madalena',
      localizacao: { lat: -8.0545, lng: -34.909 },
      conectores: [{ id: 'c1', tipo: 'GBT', potenciaKW: 60, correnteDC: true }],
      situacao: 'LIVRE', veiculosNaFila: 0, tempoMedioRecargaMin: 30, atualizadoEm: minutosAtras(3),
    },
    {
      id: 'p-imbiribeira', nome: 'Hub Imbiribeira', endereco: 'Av. Mal. Mascarenhas de Morais, 4500 · Imbiribeira',
      localizacao: { lat: -8.111, lng: -34.913 },
      conectores: [
        { id: 'c1', tipo: 'CCS2', potenciaKW: 150, correnteDC: true },
        { id: 'c2', tipo: 'CCS2', potenciaKW: 150, correnteDC: true },
      ],
      situacao: 'MANUTENCAO', veiculosNaFila: 0, tempoMedioRecargaMin: 20, atualizadoEm: minutosAtras(20),
    },
    {
      id: 'p-boa-vista', nome: 'Estação Boa Vista', endereco: 'Rua da Aurora, 700 · Boa Vista',
      localizacao: { lat: -8.059, lng: -34.882 },
      conectores: [{ id: 'c1', tipo: 'TIPO2', potenciaKW: 11, correnteDC: false }],
      situacao: 'LIVRE', veiculosNaFila: 0, tempoMedioRecargaMin: 60, atualizadoEm: minutosAtras(9),
    },
    {
      id: 'p-olinda', nome: 'Recarga Olinda Alta', endereco: 'Av. Sigismundo Gonçalves, 300 · Olinda',
      localizacao: { lat: -8.013, lng: -34.853 },
      conectores: [{ id: 'c1', tipo: 'CCS2', potenciaKW: 60, correnteDC: true }],
      situacao: 'EM_FILA', veiculosNaFila: 3, tempoMedioRecargaMin: 30, atualizadoEm: minutosAtras(15),
    },
    {
      id: 'p-piedade', nome: 'Eletroposto Piedade', endereco: 'Av. Bernardo Vieira de Melo, 2100 · Piedade',
      localizacao: { lat: -8.172, lng: -34.916 },
      conectores: [{ id: 'c1', tipo: 'CCS2', potenciaKW: 60, correnteDC: true }],
      situacao: 'LIVRE', veiculosNaFila: 0, tempoMedioRecargaMin: 30, atualizadoEm: minutosAtras(7),
    },
  ]
}

/** Pontos que o administrador de exemplo gerencia. */
export const PONTOS_DO_ADMIN = ['p-beira-mar', 'p-pina', 'p-imbiribeira']

export interface UsuarioSimulado extends Usuario {
  senha: string
}

export const USUARIOS: UsuarioSimulado[] = [
  { id: 'u-motorista', nome: 'Carla Souza', email: 'motorista@recarga.app', senha: 'recarga123', papel: 'MOTORISTA' },
  { id: 'u-admin', nome: 'Helena Lima', email: 'admin@estabelecimento.com', senha: 'recarga123', papel: 'ADMINISTRADOR' },
  { id: 'u-operador', nome: 'Paulo Rocha', email: 'operador@rede.com', senha: 'recarga123', papel: 'OPERADOR' },
  { id: 'u-equipe', nome: 'Equipe Recarga+', email: 'equipe@recarga.app', senha: 'recarga123', papel: 'EQUIPE' },
]

/** Pedidos de cadastro de exemplo, aguardando a equipe (US36). */
export function criarSolicitacoes(): SolicitacaoRecebida[] {
  const ha = (horas: number) => new Date(Date.now() - horas * 3_600_000).toISOString()
  return [
    {
      id: 's-shopping-norte',
      nomeEstabelecimento: 'Shopping Norte Recife',
      cnpj: '11222333000181',
      telefone: '81988887777',
      endereco: 'Av. Norte Miguel Arraes, 4000 · Casa Amarela',
      nomeResponsavel: 'Marina Costa',
      emailResponsavel: 'marina@shoppingnorte.com',
      quantidadePontos: 6,
      conectores: ['TIPO2', 'CCS2'],
      situacao: 'PENDENTE',
      criadaEm: ha(26),
      analisadaEm: null,
      motivoRecusa: null,
    },
    {
      id: 's-posto-avenida',
      nomeEstabelecimento: 'Posto Avenida Caxangá',
      cnpj: '45723174000110',
      telefone: '8132221100',
      endereco: 'Av. Caxangá, 2500 · Cordeiro',
      nomeResponsavel: 'Roberto Alves',
      emailResponsavel: 'roberto@postoavenida.com.br',
      quantidadePontos: 2,
      conectores: ['CCS2', 'CHADEMO'],
      situacao: 'PENDENTE',
      criadaEm: ha(3),
      analisadaEm: null,
      motivoRecusa: null,
    },
  ]
}

// Mesma lista de recarga-mais-backend/src/infrastructure/banco/semente.ts (coordenadas aproximadas).
export const LUGARES: Destino[] = [
  { id: 'd-marco-zero', nome: 'Marco Zero', endereco: 'Praça Rio Branco · Bairro do Recife', localizacao: { lat: -8.0632, lng: -34.8712 } },
  { id: 'd-jaqueira', nome: 'Parque da Jaqueira', endereco: 'Av. Rui Barbosa · Jaqueira', localizacao: { lat: -8.0369, lng: -34.9048 } },
  { id: 'd-boa-viagem', nome: 'Praia de Boa Viagem', endereco: 'Av. Boa Viagem · Boa Viagem', localizacao: { lat: -8.1276, lng: -34.8977 } },
  { id: 'd-aeroporto', nome: 'Aeroporto do Recife', endereco: 'Praça Min. Salgado Filho · Imbiribeira', localizacao: { lat: -8.1257, lng: -34.9243 } },
  { id: 'd-olinda', nome: 'Alto da Sé', endereco: 'Largo da Sé · Olinda', localizacao: { lat: -8.0136, lng: -34.8502 } },
  { id: 'd-ufpe', nome: 'UFPE', endereco: 'Av. Prof. Moraes Rego · Cidade Universitária', localizacao: { lat: -8.0524, lng: -34.9511 } },
  { id: 'd-porto-digital', nome: 'Porto Digital', endereco: 'Rua do Apolo · Bairro do Recife', localizacao: { lat: -8.0613, lng: -34.8722 } },
  { id: 'd-derby', nome: 'Praça do Derby', endereco: 'Derby', localizacao: { lat: -8.0563, lng: -34.8991 } },
  { id: 'd-casa-amarela', nome: 'Mercado de Casa Amarela', endereco: 'Casa Amarela', localizacao: { lat: -8.0267, lng: -34.918 } },
  { id: 'd-piedade', nome: 'Praia de Piedade', endereco: 'Jaboatão dos Guararapes', localizacao: { lat: -8.1734, lng: -34.9154 } },
  { id: 'd-paulista', nome: 'Praia de Paulista', endereco: 'Janga · Paulista', localizacao: { lat: -7.9313, lng: -34.8275 } },
  { id: 'd-camaragibe', nome: 'Centro de Camaragibe', endereco: 'Camaragibe', localizacao: { lat: -8.0214, lng: -34.9811 } },
  { id: 'd-shopping-recife', nome: 'Shopping Recife', endereco: 'Rua Padre Carapuceiro · Boa Viagem', localizacao: { lat: -8.119, lng: -34.9049 } },
  { id: 'd-riomar', nome: 'Shopping RioMar', endereco: 'Av. República do Líbano · Pina', localizacao: { lat: -8.0852, lng: -34.8942 } },
  { id: 'd-tacaruna', nome: 'Shopping Tacaruna', endereco: 'Av. Gov. Agamenon Magalhães · Santo Amaro', localizacao: { lat: -8.038, lng: -34.8719 } },
  { id: 'd-plaza', nome: 'Shopping Plaza Casa Forte', endereco: 'Rua Dr. João Santos Filho · Parnamirim', localizacao: { lat: -8.037, lng: -34.9125 } },
  { id: 'd-shopping-guararapes', nome: 'Shopping Guararapes', endereco: 'Av. Barreto de Menezes · Piedade', localizacao: { lat: -8.1669, lng: -34.9168 } },
  { id: 'd-dona-lindu', nome: 'Parque Dona Lindu', endereco: 'Av. Boa Viagem · Boa Viagem', localizacao: { lat: -8.1414, lng: -34.9038 } },
  { id: 'd-cais-sertao', nome: 'Cais do Sertão', endereco: 'Av. Alfredo Lisboa · Bairro do Recife', localizacao: { lat: -8.0612, lng: -34.8705 } },
  { id: 'd-brennand', nome: 'Instituto Ricardo Brennand', endereco: 'Alameda Antônio Brennand · Várzea', localizacao: { lat: -8.0556, lng: -34.959 } },
  { id: 'd-ilha-retiro', nome: 'Estádio Ilha do Retiro', endereco: 'Av. Abdias de Carvalho · Madalena', localizacao: { lat: -8.063, lng: -34.9036 } },
  { id: 'd-arena', nome: 'Arena de Pernambuco', endereco: 'São Lourenço da Mata', localizacao: { lat: -8.0459, lng: -35.0105 } },
  { id: 'd-tip', nome: 'Rodoviária do Recife (TIP)', endereco: 'Av. Pref. Antônio Pereira · Várzea', localizacao: { lat: -8.0649, lng: -34.9818 } },
  // Resto do Nordeste (mesma lista do banco, em nordeste.ts).
  ...LUGARES_NORDESTE.map(([id, nome, endereco, lat, lng]) => ({ id, nome, endereco, localizacao: { lat, lng } })),
]

/** Só entram na busca: "recife antigo" acha o Marco Zero. */
export const APELIDOS_LUGARES: Record<string, string> = {
  ...Object.fromEntries(LUGARES_NORDESTE.filter((l) => l[5]).map((l) => [l[0], l[5]!])),
  'd-marco-zero': 'recife antigo',
  'd-aeroporto': 'aeroporto internacional gilberto freyre guararapes',
  'd-olinda': 'olinda centro historico',
  'd-ufpe': 'universidade federal de pernambuco federal',
  'd-riomar': 'rio mar riomar recife',
  'd-plaza': 'plaza shopping',
  'd-cais-sertao': 'museu',
  'd-brennand': 'castelo museu brennand',
  'd-ilha-retiro': 'sport',
  'd-arena': 'estadio arena pernambuco',
  'd-tip': 'terminal integrado de passageiros rodoviaria onibus',
}
