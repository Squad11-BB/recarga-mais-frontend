import type {
  AtualizacaoStatus,
  AvaliacaoRecomendacao,
  Coordenada,
  DadosPonto,
  Destino,
  Explicacao,
  Metricas,
  ModeloVeiculo,
  PeriodoMetricas,
  PontoRecarga,
  PostoDaRede,
  Recomendacao,
  RegistroStatus,
  ResultadoAprovacao,
  SituacaoSolicitacao,
  SolicitacaoRecebida,
  RespostaAssistente,
  RespostaLogin,
  RotaDetalhada,
  SolicitacaoCadastroEstabelecimento,
  SolicitacaoRecomendacao,
} from './contratos'
import { gravar, ler } from '../lib/armazenamento'
import { pedir } from './http'
import { criarApiSimulada } from './mock/servidor'

export interface Api {
  entrar(email: string, senha: string): Promise<RespostaLogin>
  cadastrar(nome: string, email: string, senha: string): Promise<RespostaLogin>
  registrarConsentimento(concedido: boolean, token: string | null): Promise<void>
  listarModelos(): Promise<ModeloVeiculo[]>
  recomendar(pedido: SolicitacaoRecomendacao, sinal?: AbortSignal): Promise<Recomendacao>
  explicar(recomendacaoId: string, pontoId: string, sinal?: AbortSignal): Promise<Explicacao>
  /** US39: "A recomendação ajudou?". */
  avaliarRecomendacao(recomendacaoId: string, avaliacao: AvaliacaoRecomendacao): Promise<void>
  buscarDestinos(texto: string, perto: Coordenada | null): Promise<Destino[]>
  /** Rota pelas ruas até um posto, com a linha e as instruções. */
  calcularRota(origem: Coordenada, destino: Coordenada, sinal?: AbortSignal): Promise<RotaDetalhada>
  /** Pede ao servidor para adiantar os tempos de viagem até os postos próximos. Não espera o cálculo. */
  prepararRotas(origem: Coordenada): Promise<void>
  /** Assistente de voz: entende pedidos de rota e de posto a partir do texto falado. */
  interpretarVoz(texto: string, sinal?: AbortSignal): Promise<RespostaAssistente>
  listarDestinosRecentes(token: string | null): Promise<Destino[]>
  salvarDestinoRecente(destino: Destino, token: string | null): Promise<void>
  reportarFila(pontoId: string, veiculosNaFila: number, token: string): Promise<void>
  solicitarCadastro(dados: SolicitacaoCadastroEstabelecimento): Promise<void>
  listarMeusPontos(token: string): Promise<PontoRecarga[]>
  atualizarStatus(atualizacoes: AtualizacaoStatus[], token: string): Promise<PontoRecarga[]>
  /** US22: o administrador cadastra, edita e desativa os próprios pontos. */
  criarPonto(dados: DadosPonto, token: string): Promise<PontoRecarga>
  editarPonto(id: string, dados: DadosPonto, token: string): Promise<PontoRecarga>
  desativarPonto(id: string, token: string): Promise<void>
  /** RF21: histórico de status de um ponto do administrador. */
  historicoPonto(id: string, token: string): Promise<RegistroStatus[]>
  /** US37: postos da rede para o Operador, com os dados velhos primeiro. */
  listarPostosRede(token: string): Promise<PostoDaRede[]>
  /** US36: a equipe do Recarga+ analisa os pedidos de cadastro. */
  listarSolicitacoes(situacao: SituacaoSolicitacao, token: string): Promise<SolicitacaoRecebida[]>
  aprovarSolicitacao(id: string, token: string): Promise<ResultadoAprovacao>
  recusarSolicitacao(id: string, motivo: string, token: string): Promise<void>
  obterMetricas(periodo: PeriodoMetricas, token: string): Promise<Metricas>
}

/** Limites de tempo definidos no documento (seção 4). */
export const TEMPO_LIMITE = {
  RECOMENDACAO_MS: 2500,
  // O servidor responde com o texto padrão em até 3 s; o cliente espera um pouco mais por essa resposta.
  EXPLICACAO_MS: 4500,
  // O servidor usa o plano B por palavras-chave depois de 4 s.
  ASSISTENTE_MS: 5500,
  // O servidor desiste do serviço de rotas em 4 s e devolve a linha reta.
  ROTA_MS: 6000,
  PADRAO_MS: 8000,
}

const CHAVE_RECENTES = 'recarga:destinos-recentes'
const recentesLocais = () => ler<Destino[]>(CHAVE_RECENTES, [])

function criarApiHttp(baseUrl: string): Api {
  return {
    entrar: (email, senha) => pedir(baseUrl, '/auth/login', { metodo: 'POST', corpo: { email, senha } }),
    cadastrar: (nome, email, senha) =>
      pedir(baseUrl, '/auth/cadastro', { metodo: 'POST', corpo: { nome, email, senha } }),
    registrarConsentimento: (concedido, token) =>
      pedir(baseUrl, '/consentimentos/localizacao', { metodo: 'POST', corpo: { concedido }, token }),
    listarModelos: () => pedir(baseUrl, '/modelos-veiculo'),
    recomendar: (pedido, sinal) =>
      pedir(baseUrl, '/recomendacoes', {
        metodo: 'POST',
        corpo: pedido,
        sinal,
        tempoLimiteMs: TEMPO_LIMITE.RECOMENDACAO_MS,
      }),
    explicar: (recomendacaoId, pontoId, sinal) =>
      pedir(baseUrl, `/recomendacoes/${recomendacaoId}/explicacao`, {
        metodo: 'POST',
        corpo: { pontoId },
        sinal,
        tempoLimiteMs: TEMPO_LIMITE.EXPLICACAO_MS,
      }),
    avaliarRecomendacao: (recomendacaoId, avaliacao) =>
      pedir(baseUrl, `/recomendacoes/${recomendacaoId}/avaliacao`, { metodo: 'POST', corpo: avaliacao }),
    buscarDestinos: (texto, perto) => {
      const busca = new URLSearchParams({ q: texto })
      if (perto) {
        busca.set('lat', String(perto.lat))
        busca.set('lng', String(perto.lng))
      }
      return pedir(baseUrl, `/destinos?${busca}`)
    },
    calcularRota: (origem, destino, sinal) => {
      const busca = new URLSearchParams({
        origemLat: String(origem.lat),
        origemLng: String(origem.lng),
        destinoLat: String(destino.lat),
        destinoLng: String(destino.lng),
      })
      return pedir(baseUrl, `/rotas?${busca}`, { sinal, tempoLimiteMs: TEMPO_LIMITE.ROTA_MS })
    },
    prepararRotas: (origem) => pedir(baseUrl, '/rotas/preparar', { metodo: 'POST', corpo: { origem } }),
    interpretarVoz: (texto, sinal) =>
      pedir(baseUrl, '/assistente/interpretar', {
        metodo: 'POST',
        corpo: { texto },
        sinal,
        tempoLimiteMs: TEMPO_LIMITE.ASSISTENTE_MS,
      }),
    // Convidado: os recentes ficam só no aparelho. Com conta, ficam no servidor.
    listarDestinosRecentes: async (token) =>
      token ? pedir<Destino[]>(baseUrl, '/destinos-recentes', { token }) : recentesLocais(),
    salvarDestinoRecente: async (destino, token) => {
      if (token) return pedir(baseUrl, '/destinos-recentes', { metodo: 'POST', corpo: destino, token })
      gravar(CHAVE_RECENTES, [destino, ...recentesLocais().filter((d) => d.id !== destino.id)].slice(0, 3))
    },
    reportarFila: (pontoId, veiculosNaFila, token) =>
      pedir(baseUrl, `/pontos/${pontoId}/relatos-fila`, { metodo: 'POST', corpo: { veiculosNaFila }, token }),
    solicitarCadastro: (dados) => pedir(baseUrl, '/solicitacoes-cadastro', { metodo: 'POST', corpo: dados }),
    listarMeusPontos: (token) => pedir(baseUrl, '/painel/pontos', { token }),
    atualizarStatus: (atualizacoes, token) =>
      pedir(baseUrl, '/painel/pontos/status', { metodo: 'PATCH', corpo: { atualizacoes }, token }),
    criarPonto: (dados, token) => pedir(baseUrl, '/painel/pontos', { metodo: 'POST', corpo: dados, token }),
    editarPonto: (id, dados, token) => pedir(baseUrl, `/painel/pontos/${id}`, { metodo: 'PUT', corpo: dados, token }),
    desativarPonto: (id, token) => pedir(baseUrl, `/painel/pontos/${id}`, { metodo: 'DELETE', token }),
    historicoPonto: (id, token) => pedir(baseUrl, `/painel/pontos/${id}/historico`, { token }),
    listarPostosRede: (token) => pedir(baseUrl, '/painel/rede/postos', { token }),
    listarSolicitacoes: (situacao, token) => pedir(baseUrl, `/painel/solicitacoes?situacao=${situacao}`, { token }),
    aprovarSolicitacao: (id, token) => pedir(baseUrl, `/painel/solicitacoes/${id}/aprovar`, { metodo: 'POST', token }),
    recusarSolicitacao: (id, motivo, token) =>
      pedir(baseUrl, `/painel/solicitacoes/${id}/recusar`, { metodo: 'POST', corpo: { motivo }, token }),
    obterMetricas: (periodo, token) => pedir(baseUrl, `/painel/metricas?periodo=${periodo}`, { token }),
  }
}

const baseUrl = import.meta.env.VITE_API_URL as string | undefined

/** Sem VITE_API_URL, o app usa o servidor simulado (dados de exemplo em Recife). */
export const api: Api = baseUrl ? criarApiHttp(baseUrl.replace(/\/$/, '')) : criarApiSimulada()
export const usandoServidorSimulado = !baseUrl
