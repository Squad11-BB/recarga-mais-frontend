// Servidor simulado: implementa a mesma interface da API real, em memória,
// com atrasos parecidos com os de rede. Usado quando VITE_API_URL não existe.

import type { Api } from '../api'
import type {
  Coordenada,
  DadosPonto,
  Destino,
  Explicacao,
  ItemRecomendacao,
  Metricas,
  PeriodoMetricas,
  PontoRecarga,
  PostoDaRede,
  Recomendacao,
  RegistroStatus,
  RespostaAssistente,
  RespostaLogin,
  RotaDetalhada,
  SolicitacaoRecomendacao,
  Usuario,
} from '../contratos'
import { CODIGOS, FalhaApi } from '../http'
import { distanciaKm } from '../../lib/geo'
import { LIMITE_DESATUALIZADO_MIN } from '../../lib/tempo'
import { APELIDOS_LUGARES, LUGARES, MODELOS, PONTOS_DO_ADMIN, USUARIOS, criarPontos, criarSolicitacoes } from './dados'
import { flagAtiva } from './flags'
import { interpretarPorRegras, normalizarBusca as normalizar } from './assistente'
import { ranquearPorAdequacao } from './adequacao'
import { avaliarPonto, esperaInformada, ranquear } from './motor'
import {
  RESERVA_DESTINO_PCT,
  areaDaViagem,
  avaliarParada,
  avaliarParadaOpcional,
  estimarTrecho,
  montarRede,
  nivelAoChegar,
  paradasEstimadas,
  postosNoCaminho,
  postosPertoDoCaminho,
  ranquearParadas,
  semDesvioGrande,
} from './viagem'

const pontos = criarPontos()
const recomendacoes = new Map<string, Recomendacao>()
const solicitacoes = criarSolicitacoes()
/** Dono (administrador) de cada ponto. */
const donos = new Map<string, string>(PONTOS_DO_ADMIN.map((id) => [id, 'u-admin']))
/** US39: respostas a "A recomendação ajudou?" (somam nas métricas de exemplo). */
const avaliacoes = new Map<string, boolean>()
const CHAVE_RECENTES = 'recarga:destinos-recentes'

function esperar(ms: number, sinal?: AbortSignal): Promise<void> {
  return new Promise((resolver, rejeitar) => {
    const relogio = setTimeout(resolver, ms)
    sinal?.addEventListener('abort', () => {
      clearTimeout(relogio)
      rejeitar(new FalhaApi(CODIGOS.CANCELADO, 'Pedido cancelado.'))
    })
  })
}

const sorteio = (min: number, max: number) => min + Math.random() * (max - min)
const novoId = () => Math.random().toString(36).slice(2, 10)

function tokenDe(usuario: Usuario): string {
  return `simulado.${btoa(JSON.stringify({ sub: usuario.id, papel: usuario.papel }))}`
}

function usuarioDoToken(token: string | null): Usuario {
  const dados = token?.startsWith('simulado.') ? JSON.parse(atob(token.slice(9))) : null
  const usuario = USUARIOS.find((u) => u.id === dados?.sub)
  if (!usuario) throw new FalhaApi('AUTH-401', 'Sessão expirada. Entre de novo.', 401)
  return usuario
}

function exigirPapel(token: string, papel: Usuario['papel']): Usuario {
  const usuario = usuarioDoToken(token)
  if (usuario.papel !== papel) throw new FalhaApi('AUTH-403', 'Você não tem acesso a esta área.', 403)
  return usuario
}

/** Rota estimada: linha reta × fator de sinuosidade, a uma velocidade média urbana. */
/** Dados do formulário do painel no formato do ponto (os conectores ganham id). */
function paraPonto(dados: DadosPonto) {
  return {
    nome: dados.nome,
    endereco: dados.endereco,
    localizacao: dados.localizacao,
    tempoMedioRecargaMin: dados.tempoMedioRecargaMin,
    conectores: dados.conectores.map((c) => ({ id: novoId(), ...c })),
  }
}

function rotaEstimada(origem: SolicitacaoRecomendacao['origem'], destino: SolicitacaoRecomendacao['origem'], velocidadeKmH: number) {
  const km = distanciaKm(origem, destino) * 1.35
  return { distanciaKm: km, duracaoMin: (km / velocidadeKmH) * 60 }
}

function textoPadrao(item: ItemRecomendacao, criterio: Recomendacao['criterio']): string {
  const motivo = criterio === 'IA' ? 'é o mais adequado ao seu carro' : 'tem o menor tempo total'
  return `Este posto ${motivo}: ${item.tempoDeslocamentoMin} min de viagem, ${item.tempoEsperaMin} min de espera e ${item.tempoRecargaMin} min de recarga.`
}

/** Simula o texto do LLM: usa só os números e fatores do cálculo. */
function textoDaIA(item: ItemRecomendacao): string {
  const positivos = (item.adequacao?.fatores ?? []).filter((f) => f.impacto === 'POSITIVO' && f.codigo !== 'DADO_RECENTE')
  const destaque = positivos[0]?.texto.toLowerCase()
  const partes = [
    destaque
      ? `O posto ${item.ponto.nome} é o mais adequado ao seu carro: ${destaque}.`
      : `O posto ${item.ponto.nome} é o mais adequado ao seu carro entre as opções de agora.`,
    `São ${item.tempoDeslocamentoMin} min de viagem, ${item.tempoEsperaMin} min de fila e ${item.tempoRecargaMin} min de recarga.`,
  ]
  if (item.desatualizado) partes.push('A fila pode ter mudado desde a última atualização.')
  return partes.join(' ')
}

export function criarApiSimulada(): Api {
  return {
    async entrar(email, senha) {
      await esperar(sorteio(300, 600))
      const usuario = USUARIOS.find((u) => u.email.toLowerCase() === email.trim().toLowerCase())
      if (!usuario || usuario.senha !== senha) {
        throw new FalhaApi('AUTH-001', 'E-mail ou senha incorretos.', 401)
      }
      const { senha: _omitida, ...publico } = usuario
      void _omitida
      return { token: tokenDe(publico), usuario: publico } satisfies RespostaLogin
    },

    async cadastrar(nome, email, senha) {
      await esperar(sorteio(400, 700))
      if (USUARIOS.some((u) => u.email.toLowerCase() === email.trim().toLowerCase())) {
        throw new FalhaApi('AUTH-002', 'Já existe uma conta com este e-mail.', 409)
      }
      const usuario: Usuario = { id: `u-${novoId()}`, nome, email: email.trim(), papel: 'MOTORISTA' }
      USUARIOS.push({ ...usuario, senha })
      return { token: tokenDe(usuario), usuario }
    },

    async registrarConsentimento() {
      await esperar(150)
    },

    async listarModelos() {
      await esperar(sorteio(150, 300))
      return MODELOS
    },

    async recomendar(pedido, sinal) {
      const agora = new Date()
      const falhaMaps = flagAtiva('falhaMaps')
      const falhaIA = flagAtiva('falhaIA')
      // Rotas: no máximo 1,2 s. Simulando a falha, o tempo estoura e vale a estimativa.
      await esperar(falhaMaps ? 1200 : sorteio(350, 550), sinal)
      // Escolha do posto mais adequado (IA).
      await esperar(sorteio(300, 500), sinal)

      if (pedido.destino) {
        // Modo viagem, como no backend sem serviço de rotas (trechos estimados de estrada).
        const fim = pedido.destino.localizacao
        const { veiculo } = pedido
        const area = areaDaViagem(pedido.origem, fim)
        const naArea = flagAtiva('semPostos') ? [] : pontos.filter((p) => distanciaKm(area.centro, p.localizacao) <= area.raioKm)
        const rede = montarRede(naArea, fim, veiculo)
        const total = estimarTrecho(pedido.origem, fim)
        const chegada = nivelAoChegar(veiculo.nivelBateriaPct, total.distanciaKm, veiculo)
        const plano = {
          destino: pedido.destino.nome,
          distanciaKm: Math.round(total.distanciaKm * 10) / 10,
          duracaoMin: Math.round(total.duracaoMin),
          nivelChegadaPct: Math.max(0, Math.round(chegada)),
          chegaSemParar: chegada >= RESERVA_DESTINO_PCT,
          paradasEstimadas: paradasEstimadas(total.distanciaKm, veiculo),
        }
        // Carregar mesmo assim: postos perto do caminho, carregando até o nível pedido.
        const opcional = plano.chegaSemParar && Boolean(pedido.carregarMesmoAssim)
        const itens = opcional
          ? ranquearParadas(
              postosPertoDoCaminho(naArea, pedido.origem, fim, veiculo)
                .map((p) =>
                  avaliarParadaOpcional(p, veiculo, estimarTrecho(pedido.origem, p.localizacao), estimarTrecho(p.localizacao, fim), total, pedido.nivelAlvoPct, agora),
                )
                .filter((a) => a.motivo === null)
                .map((a) => a.item),
            )
          : plano.chegaSemParar
          ? []
          : ranquearParadas(
              semDesvioGrande(
                postosNoCaminho(naArea, pedido.origem, fim, veiculo, rede, agora)
                  .map((p) => avaliarParada(p, veiculo, estimarTrecho(pedido.origem, p.localizacao), estimarTrecho(p.localizacao, fim), rede, agora))
                  .filter((a) => a.motivo === null)
                  .map((a) => a.item),
                total,
              ),
            )
        if (itens[0]?.viagem) plano.paradasEstimadas = 1 + itens[0].viagem.paradasExtras
        const recomendacao: Recomendacao = {
          id: `r-${novoId()}`,
          geradaEm: agora.toISOString(),
          fonteDeslocamento: 'ESTIMADO',
          criterio: 'TEMPO_TOTAL',
          avisos: [],
          itens,
          motivoSemPontos:
            itens.length > 0 ? null : opcional ? 'NENHUM_PERTO_DO_CAMINHO' : plano.chegaSemParar ? null : 'NENHUM_NO_CAMINHO',
          viagem: plano,
        }
        recomendacoes.set(recomendacao.id, recomendacao)
        return recomendacao
      }

      const candidatos = flagAtiva('semPostos')
        ? []
        : pontos.filter((p) => distanciaKm(pedido.origem, p.localizacao) <= pedido.raioBuscaKm)

      const avaliacoes = candidatos.map((ponto) => {
        const rota = rotaEstimada(pedido.origem, ponto.localizacao, falhaMaps ? 25 : 28)
        return avaliarPonto(ponto, pedido.veiculo, rota, esperaInformada(ponto), pedido.nivelAlvoPct, agora)
      })

      // Regras primeiro: só os postos aprovados chegam à IA, que apenas reordena.
      const aprovados = avaliacoes.filter((a) => a.motivo === null).map((a) => a.item)
      const validos = falhaIA
        ? ranquear(aprovados)
        : ranquearPorAdequacao(aprovados, pedido.veiculo, pedido.nivelAlvoPct)
      let motivoSemPontos: Recomendacao['motivoSemPontos'] = null
      if (validos.length === 0) {
        if (candidatos.length === 0) motivoSemPontos = 'NENHUM_PROXIMO'
        else if (avaliacoes.some((a) => a.motivo === 'FORA_DE_ALCANCE')) motivoSemPontos = 'NENHUM_ALCANCAVEL'
        else motivoSemPontos = 'NENHUM_COMPATIVEL'
      }

      const recomendacao: Recomendacao = {
        id: `r-${novoId()}`,
        geradaEm: agora.toISOString(),
        fonteDeslocamento: falhaMaps ? 'ESTIMADO' : 'SERVICO_ROTAS',
        criterio: falhaIA ? 'TEMPO_TOTAL' : 'IA',
        avisos: [
          ...(falhaIA && aprovados.length > 0 ? (['IA_INDISPONIVEL'] as const) : []),
          ...(falhaMaps ? (['DESLOCAMENTO_ESTIMADO'] as const) : []),
        ],
        itens: validos,
        motivoSemPontos,
      }
      recomendacoes.set(recomendacao.id, recomendacao)
      return recomendacao
    },

    async explicar(recomendacaoId, pontoId, sinal): Promise<Explicacao> {
      const recomendacao = recomendacoes.get(recomendacaoId)
      const indice = recomendacao?.itens.findIndex((i) => i.ponto.id === pontoId) ?? -1
      if (!recomendacao || indice < 0) throw new FalhaApi('REC-404', 'Recomendação não encontrada.', 404)
      const item = recomendacao.itens[indice]

      await esperar(sorteio(600, 1100), sinal)
      // Se a IA falhar ou citar um número que não existe no cálculo, vale o texto padrão.
      if (flagAtiva('falhaExplicacao') || indice > 0 || recomendacao.criterio !== 'IA') {
        return { texto: textoPadrao(item, recomendacao.criterio), geradoPorIA: false }
      }
      return { texto: textoDaIA(item), geradoPorIA: true }
    },

    // O servidor simulado não tem serviço de rotas: devolve a rota estimada, como o backend sem ORS_API_KEY.
    async calcularRota(origem, destino, sinal): Promise<RotaDetalhada> {
      await esperar(sorteio(150, 300), sinal)
      const { distanciaKm: km, duracaoMin } = rotaEstimada(origem, destino, 28)
      return {
        distanciaKm: Math.round(km * 10) / 10,
        duracaoMin: Math.round(duracaoMin),
        geometria: [
          [origem.lat, origem.lng],
          [destino.lat, destino.lng],
        ],
        passos: [],
        fonte: 'ESTIMADO',
      }
    },

    async prepararRotas() {},

    async buscarDestinos(texto, perto) {
      await esperar(sorteio(150, 300))
      return buscarLugares(texto, perto)
    },

    async interpretarVoz(texto, sinal): Promise<RespostaAssistente> {
      await esperar(sorteio(300, 600), sinal)
      const i = interpretarPorRegras(texto)
      const postos: RespostaAssistente = { intencao: 'RECOMENDAR_POSTO', destinos: [], resposta: FRASES.postos, fonte: 'REGRAS' }
      if (i.intencao === 'RECOMENDAR_POSTO') return postos
      if (i.intencao !== 'IR_PARA_DESTINO') return { intencao: 'NAO_ENTENDI', destinos: [], resposta: FRASES.naoEntendi, fonte: 'REGRAS' }
      const destinos = buscarLugares(i.destino ?? '', null)
      if (destinos.length > 0) {
        return { intencao: 'IR_PARA_DESTINO', destinos, resposta: FRASES.destino(destinos[0].nome), fonte: 'REGRAS' }
      }
      if (i.seNaoAchar === 'RECOMENDAR_POSTO') return postos
      if (i.seNaoAchar === 'FORA_DO_ESCOPO') return { intencao: 'FORA_DO_ESCOPO', destinos: [], resposta: FRASES.foraDoEscopo, fonte: 'REGRAS' }
      return { intencao: 'NAO_ENTENDI', destinos: [], resposta: FRASES.destinoNaoEncontrado, fonte: 'REGRAS' }
    },

    async listarDestinosRecentes() {
      return lerRecentes()
    },

    async salvarDestinoRecente(destino) {
      const lista = [destino, ...lerRecentes().filter((d) => d.id !== destino.id)].slice(0, 3)
      localStorage.setItem(CHAVE_RECENTES, JSON.stringify(lista))
    },

    async reportarFila(pontoId, veiculosNaFila, token) {
      usuarioDoToken(token)
      await esperar(sorteio(300, 500))
      const ponto = pontos.find((p) => p.id === pontoId)
      if (!ponto) throw new FalhaApi('PNT-404', 'Posto não encontrado.', 404)
      ponto.veiculosNaFila = veiculosNaFila
      ponto.situacao = veiculosNaFila > 0 ? 'EM_FILA' : ponto.situacao === 'EM_FILA' ? 'LIVRE' : ponto.situacao
      ponto.atualizadoEm = new Date().toISOString()
    },

    async solicitarCadastro(dados) {
      await esperar(sorteio(500, 800))
      solicitacoes.push({
        ...dados,
        id: `s-${novoId()}`,
        situacao: 'PENDENTE',
        criadaEm: new Date().toISOString(),
        analisadaEm: null,
        motivoRecusa: null,
      })
    },

    async listarSolicitacoes(situacao, token) {
      exigirPapel(token, 'EQUIPE')
      await esperar(sorteio(200, 400))
      return structuredClone(solicitacoes.filter((s) => s.situacao === situacao))
    },

    async aprovarSolicitacao(id, token) {
      exigirPapel(token, 'EQUIPE')
      await esperar(sorteio(400, 700))
      const pedido = solicitacoes.find((s) => s.id === id)
      if (!pedido) throw new FalhaApi('API-404', 'Pedido não encontrado.', 404)
      if (pedido.situacao !== 'PENDENTE') throw new FalhaApi('CAD-409', 'Este pedido já foi analisado.', 409)
      if (USUARIOS.some((u) => u.email.toLowerCase() === pedido.emailResponsavel.toLowerCase())) {
        throw new FalhaApi('CAD-002', 'Já existe uma conta com o e-mail do responsável. Recuse o pedido e peça outro e-mail.', 409)
      }
      const senhaTemporaria = `${novoId().slice(0, 4)}-${novoId().slice(0, 4)}-${novoId().slice(0, 4)}`
      USUARIOS.push({
        id: `u-${novoId()}`,
        nome: pedido.nomeResponsavel,
        email: pedido.emailResponsavel,
        senha: senhaTemporaria,
        papel: 'ADMINISTRADOR',
      })
      Object.assign(pedido, { situacao: 'APROVADA', analisadaEm: new Date().toISOString() })
      return { email: pedido.emailResponsavel, senhaTemporaria }
    },

    async recusarSolicitacao(id, motivo, token) {
      exigirPapel(token, 'EQUIPE')
      await esperar(sorteio(300, 500))
      const pedido = solicitacoes.find((s) => s.id === id)
      if (!pedido) throw new FalhaApi('API-404', 'Pedido não encontrado.', 404)
      if (pedido.situacao !== 'PENDENTE') throw new FalhaApi('CAD-409', 'Este pedido já foi analisado.', 409)
      Object.assign(pedido, { situacao: 'RECUSADA', analisadaEm: new Date().toISOString(), motivoRecusa: motivo.trim() })
    },

    async avaliarRecomendacao(recomendacaoId, { pontoId, ajudou }) {
      await esperar(sorteio(150, 300))
      const rec = recomendacoes.get(recomendacaoId)
      if (!rec || !rec.itens.some((i) => i.ponto.id === pontoId)) {
        throw new FalhaApi('API-404', 'Recomendação não encontrada.', 404)
      }
      avaliacoes.set(recomendacaoId, ajudou)
    },

    async listarMeusPontos(token) {
      const admin = exigirPapel(token, 'ADMINISTRADOR')
      await esperar(sorteio(200, 400))
      return structuredClone(pontos.filter((p) => donos.get(p.id) === admin.id))
    },

    async atualizarStatus(atualizacoes, token) {
      const admin = exigirPapel(token, 'ADMINISTRADOR')
      await esperar(sorteio(300, 500))
      const agora = new Date().toISOString()
      for (const a of atualizacoes) {
        if (donos.get(a.pontoId) !== admin.id) {
          throw new FalhaApi('AUTH-403', 'Você só pode alterar os seus pontos.', 403)
        }
        const ponto = pontos.find((p) => p.id === a.pontoId)
        if (!ponto) continue
        ponto.situacao = a.situacao
        ponto.veiculosNaFila = a.veiculosNaFila
        ponto.atualizadoEm = agora
      }
      return structuredClone(pontos.filter((p) => donos.get(p.id) === admin.id))
    },

    async criarPonto(dados, token) {
      const admin = exigirPapel(token, 'ADMINISTRADOR')
      await esperar(sorteio(300, 500))
      const ponto: PontoRecarga = {
        id: `p-novo-${novoId()}`,
        ...paraPonto(dados),
        situacao: 'LIVRE',
        veiculosNaFila: 0,
        atualizadoEm: new Date().toISOString(),
      }
      pontos.push(ponto)
      donos.set(ponto.id, admin.id)
      return structuredClone(ponto)
    },

    async editarPonto(id, dados, token) {
      const admin = exigirPapel(token, 'ADMINISTRADOR')
      await esperar(sorteio(300, 500))
      const ponto = pontos.find((p) => p.id === id)
      if (!ponto || donos.get(id) !== admin.id) throw new FalhaApi('API-404', 'Ponto não encontrado.', 404)
      Object.assign(ponto, paraPonto(dados))
      return structuredClone(ponto)
    },

    async desativarPonto(id, token) {
      const admin = exigirPapel(token, 'ADMINISTRADOR')
      await esperar(sorteio(200, 400))
      if (donos.get(id) !== admin.id) throw new FalhaApi('API-404', 'Ponto não encontrado.', 404)
      donos.delete(id)
      pontos.splice(pontos.findIndex((p) => p.id === id), 1)
    },

    async historicoPonto(id, token): Promise<RegistroStatus[]> {
      const admin = exigirPapel(token, 'ADMINISTRADOR')
      await esperar(sorteio(200, 400))
      const ponto = pontos.find((p) => p.id === id)
      if (!ponto || donos.get(id) !== admin.id) throw new FalhaApi('API-404', 'Ponto não encontrado.', 404)
      // Exemplo: o status atual e alguns registros anteriores.
      const agora = ponto.atualizadoEm ? new Date(ponto.atualizadoEm).getTime() : Date.now()
      const anteriores: RegistroStatus[] = [
        { situacao: 'EM_FILA', veiculosNaFila: 2, origem: 'MOTORISTA', atualizadoEm: new Date(agora - 25 * 60_000).toISOString(), autor: 'Carla Souza' },
        { situacao: 'OCUPADO', veiculosNaFila: 0, origem: 'ESTACAO', atualizadoEm: new Date(agora - 70 * 60_000).toISOString(), autor: admin.nome },
        { situacao: 'LIVRE', veiculosNaFila: 0, origem: 'SIMULACAO', atualizadoEm: new Date(agora - 180 * 60_000).toISOString(), autor: null },
      ]
      if (!ponto.atualizadoEm) return []
      return [
        { situacao: ponto.situacao, veiculosNaFila: ponto.veiculosNaFila, origem: 'ESTACAO', atualizadoEm: ponto.atualizadoEm, autor: admin.nome },
        ...anteriores,
      ]
    },

    async listarPostosRede(token): Promise<PostoDaRede[]> {
      exigirPapel(token, 'OPERADOR')
      await esperar(sorteio(200, 400))
      const agora = Date.now()
      return pontos
        .map((p) => {
          const haMin = p.atualizadoEm ? Math.max(0, Math.round((agora - new Date(p.atualizadoEm).getTime()) / 60_000)) : null
          return {
            id: p.id,
            nome: p.nome,
            endereco: p.endereco,
            situacao: p.situacao,
            veiculosNaFila: p.veiculosNaFila,
            atualizadoEm: p.atualizadoEm,
            atualizadoHaMin: haMin,
            desatualizado: haMin === null || haMin > LIMITE_DESATUALIZADO_MIN,
          }
        })
        .sort((a, b) => (b.atualizadoHaMin ?? Infinity) - (a.atualizadoHaMin ?? Infinity) || a.nome.localeCompare(b.nome))
    },

    async obterMetricas(periodo: PeriodoMetricas, token): Promise<Metricas> {
      exigirPapel(token, 'OPERADOR')
      await esperar(sorteio(300, 500))
      return metricasDeExemplo(periodo)
    },
  }
}

// Mesmas frases de recarga-mais-backend/src/application/ServicoAssistente.ts.
const FRASES = {
  postos: 'Certo, vou procurar o melhor posto para o seu carro.',
  destino: (nome: string) => `Certo, ${nome}. Vou procurar o melhor posto para você.`,
  destinoNaoEncontrado: 'Não encontrei esse destino. Fale de novo ou escolha um atalho.',
  foraDoEscopo: 'Posso ajudar só com rotas e postos de recarga. Diga para onde você vai ou peça um posto.',
  naoEntendi: 'Não entendi. Diga para onde você vai ou peça um posto de recarga.',
}

const PALAVRAS_VAZIAS = new Set(['da', 'de', 'do', 'das', 'dos', 'em', 'no', 'na', 'ao', 'um', 'uma', 'por', 'favor'])

/** Mesma busca do backend: toda palavra relevante precisa aparecer; quem tem as palavras no nome vem primeiro. */
function buscarLugares(texto: string, perto: Coordenada | null): Destino[] {
  const palavras = normalizar(texto)
    .replace(/[%_.,!?;:"']/g, ' ')
    .split(/\s+/)
    .filter((p) => p.length >= 2 && !PALAVRAS_VAZIAS.has(p))
    .slice(0, 6)
  if (palavras.length === 0) return []
  const busca = (l: Destino) => normalizar(`${l.nome} ${l.endereco} ${APELIDOS_LUGARES[l.id] ?? ''}`)
  const pontuar = (l: Destino) => palavras.filter((p) => normalizar(l.nome).includes(p)).length
  return LUGARES.filter((l) => palavras.every((p) => busca(l).includes(p)))
    .sort((a, b) => pontuar(b) - pontuar(a) || (perto ? distanciaKm(perto, a.localizacao) - distanciaKm(perto, b.localizacao) : 0))
    .slice(0, 6)
}

function lerRecentes(): Destino[] {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_RECENTES) ?? '[]') as Destino[]
  } catch {
    return []
  }
}

function metricasDeExemplo(periodo: PeriodoMetricas): Metricas {
  const fator = periodo === 'HOJE' ? 1 : periodo === '7_DIAS' ? 7 : 30
  const dias =
    periodo === 'HOJE'
      ? [
          { rotulo: '6h', sessoes: 3 },
          { rotulo: '9h', sessoes: 9 },
          { rotulo: '12h', sessoes: 7 },
          { rotulo: '15h', sessoes: 8 },
          { rotulo: '18h', sessoes: 14 },
          { rotulo: '21h', sessoes: 5 },
        ]
      : [
          { rotulo: 'Seg', sessoes: 38 },
          { rotulo: 'Ter', sessoes: 52 },
          { rotulo: 'Qua', sessoes: 46 },
          { rotulo: 'Qui', sessoes: 64 },
          { rotulo: 'Sex', sessoes: 58 },
          { rotulo: 'Sáb', sessoes: 81 },
          { rotulo: 'Dom', sessoes: 29 },
        ].map((d) => ({ ...d, sessoes: Math.round((d.sessoes * fator) / 7) }))
  return {
    sessoesDeCarga: dias.reduce((s, d) => s + d.sessoes, 0),
    esperaMediaMin: periodo === 'HOJE' ? 14 : periodo === '7_DIAS' ? 17 : 16,
    usoDosPontosPct: periodo === 'HOJE' ? 58 : periodo === '7_DIAS' ? 63 : 61,
    relatosDeFila: Math.round(23 * (fator / 7) + 4),
    usoPorDia: dias,
    postosComMaiorFila: [
      { nome: 'Recarga Olinda Alta', esperaMin: 42 },
      { nome: 'Eletroposto Beira-Mar', esperaMin: 35 },
      { nome: 'Recarga Cais do Apolo', esperaMin: 21 },
    ],
    // Exemplo, mais as respostas dadas nesta sessão.
    avaliacoes: {
      ajudou: Math.round(9 * fator) + [...avaliacoes.values()].filter(Boolean).length,
      naoAjudou: Math.round(2 * fator) + [...avaliacoes.values()].filter((v) => !v).length,
    },
  }
}
