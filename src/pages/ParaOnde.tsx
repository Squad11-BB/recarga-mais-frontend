import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronLeft, Lock, MessageCircleQuestion } from 'lucide-react'
import { Atalhos, ListaDestinos } from '../components/Atalhos'
import { Aviso } from '../components/Aviso'
import { BotaoVoz } from '../components/BotaoVoz'
import { useCenaMapa } from '../components/mapa/cena'
import { useEmMovimento } from '../features/conducao/useEmMovimento'
import { type Atalho, useDestinos } from '../features/destino/useDestinos'
import { useLocalizacao } from '../features/localizacao/localizacao'
import { useRecomendacao } from '../features/recomendacao/recomendacao'
import { falar } from '../features/voz/fala'
import { useReconhecimentoVoz, navegadorEhBrave } from '../features/voz/useReconhecimentoVoz'
import { api } from '../services/api'
import type { Destino, RespostaAssistente } from '../services/contratos'
import estilosTela from './Tela.module.css'
import estilos from './ParaOnde.module.css'
import { usePrepararRotas } from '../features/rota/rotas'

const NOMES_ATALHO: Record<Atalho, string> = { casa: 'Casa', trabalho: 'Trabalho' }

/**
 * Passo 3: destino por voz, atalhos ou recentes. Digitar só com o carro parado.
 * ?modo=origem: informar onde a pessoa está (sem GPS).
 * ?definir=casa|trabalho: escolher o endereço do atalho.
 * ?falar=1: já abre ouvindo.
 *
 * Voz: o navegador transcreve; o assistente (ChatGPT no servidor) entende se é um destino
 * ou um pedido de posto; o app responde falando. Postos e tempos vêm sempre do motor.
 */
export function ParaOnde() {
  const navegar = useNavigate()
  const [params, setParams] = useSearchParams()
  const modoOrigem = params.get('modo') === 'origem'
  const definir = params.get('definir') as Atalho | null
  const emMovimento = useEmMovimento()
  const { posicao, definirOrigemManual } = useLocalizacao()
  const { definirDestino } = useRecomendacao()
  const { recentes, atalhos, salvarRecente, definirAtalho } = useDestinos()

  const [texto, setTexto] = useState('')
  const [resultados, setResultados] = useState<Destino[]>([])
  const [buscando, setBuscando] = useState(false)
  const [assistente, setAssistente] = useState<RespostaAssistente | null>(null)
  const [interpretando, setInterpretando] = useState(false)
  const refCampo = useRef<HTMLInputElement>(null)

  // Enquanto o motorista escolhe o destino, o servidor já calcula os tempos até os postos.
  usePrepararRotas(posicao)

  useCenaMapa({
    usuario: posicao,
    rota: null,
    rotulo: 'Destinos recentes',
    marcadores: [],
    descricao: 'Mapa com a sua localização',
  })

  const escolher = useCallback(
    (destino: Destino, porVoz = false) => {
      if (definir) {
        definirAtalho(definir, destino)
        setParams({}, { replace: true })
      }
      if (modoOrigem) {
        definirOrigemManual({ nome: destino.nome, localizacao: destino.localizacao })
        navegar('/mapa', { replace: true })
        return
      }
      void salvarRecente(destino)
      definirDestino(destino)
      // Vindo da voz, a tela de recomendações também responde falando.
      navegar(porVoz ? '/recomendacoes?voz=1' : '/recomendacoes')
    },
    [definir, modoOrigem, definirAtalho, setParams, definirOrigemManual, salvarRecente, definirDestino, navegar],
  )

  const somenteLugar = modoOrigem || definir !== null

  const voz = useReconhecimentoVoz(
    useCallback(
      async (falado: string) => {
        setInterpretando(true)
        setAssistente(null)
        let resposta: RespostaAssistente
        try {
          resposta = await api.interpretarVoz(falado)
        } catch {
          // Sem o assistente: tenta o texto falado direto como nome de lugar.
          const achados = await api.buscarDestinos(falado, posicao).catch(() => [])
          resposta = achados.length
            ? { intencao: 'IR_PARA_DESTINO', destinos: achados, resposta: `Certo, ${achados[0].nome}.`, fonte: 'REGRAS' }
            : { intencao: 'NAO_ENTENDI', destinos: [], resposta: 'Não entendi o destino.', fonte: 'REGRAS' }
        } finally {
          setInterpretando(false)
        }

        if (resposta.intencao === 'IR_PARA_DESTINO' && resposta.destinos[0]) {
          const destino = resposta.destinos[0]
          falar(somenteLugar ? `Certo, ${destino.nome}.` : resposta.resposta)
          escolher(destino, true)
          return
        }
        if (resposta.intencao === 'RECOMENDAR_POSTO' && !somenteLugar) {
          falar(resposta.resposta)
          definirDestino(null)
          navegar('/recomendacoes?voz=1')
          return
        }
        if (resposta.intencao === 'RECOMENDAR_POSTO') {
          resposta = { ...resposta, intencao: 'NAO_ENTENDI', resposta: 'Diga o nome de um lugar.' }
        }
        setAssistente(resposta)
        falar(resposta.resposta)
        voz.definirEstado(resposta.intencao === 'FORA_DO_ESCOPO' ? 'parado' : 'nao-entendi')
      },
      // voz.definirEstado é estável (setState).
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [posicao, escolher, somenteLugar, definirDestino, navegar],
    ),
  )

  // ?falar=1 abre já ouvindo (vindo do microfone do mapa).
  const ouvirAoAbrir = params.get('falar') === '1'
  useEffect(() => {
    if (ouvirAoAbrir) voz.ouvir()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ouvirAoAbrir])

  // Busca digitada (carro parado), com uma pequena espera entre as teclas.
  useEffect(() => {
    if (emMovimento || texto.trim().length < 2) {
      queueMicrotask(() => setResultados([]))
      return
    }
    let ativo = true
    const relogio = setTimeout(() => {
      setBuscando(true)
      api
        .buscarDestinos(texto, posicao)
        .then((lista) => ativo && setResultados(lista))
        .catch(() => ativo && setResultados([]))
        .finally(() => ativo && setBuscando(false))
    }, 250)
    return () => {
      ativo = false
      clearTimeout(relogio)
    }
  }, [texto, emMovimento, posicao])

  useEffect(() => {
    if (!emMovimento) refCampo.current?.focus({ preventScroll: true })
  }, [emMovimento])

  const escolherAtalho = (atalho: Atalho | 'outros') => {
    if (atalho === 'outros') {
      if (emMovimento) voz.ouvir()
      else refCampo.current?.focus()
      return
    }
    const destino = atalhos[atalho]
    if (destino) escolher(destino)
    else setParams({ definir: atalho })
  }

  const titulo = modoOrigem ? 'Onde você está?' : definir ? `Endereço de ${NOMES_ATALHO[definir]}` : 'Para onde?'

  return (
    <div className={estilosTela.tela}>
      <h1 className="visualmente-oculto">{titulo}</h1>
      <div className={estilos.topo}>
        <button type="button" className={estilos.voltar} aria-label="Voltar" onClick={() => navegar(-1)}>
          <ChevronLeft aria-hidden size={24} />
        </button>
        <div className={estilos.barra}>
          <BotaoVoz
            ref={refCampo}
            ouvindo={voz.estado === 'ouvindo'}
            onFalar={() => (voz.estado === 'ouvindo' ? voz.concluir() : voz.ouvir())}
            campo={{
              valor: texto,
              onMudar: setTexto,
              bloqueado: emMovimento,
              onEnviar: () => resultados[0] && escolher(resultados[0]),
            }}
          />
        </div>
      </div>

      {emMovimento && (
        <p id="aviso-movimento" className={estilos.avisoMovimento}>
          <Lock aria-hidden size={16} />
          Em movimento, use o microfone para falar o destino.
        </p>
      )}

      {(modoOrigem || definir) && (
        <Aviso tipo="info" titulo={titulo} anunciar={false}>
          {modoOrigem
            ? 'Fale ou digite um endereço perto de você. Usamos esse ponto no lugar do GPS.'
            : `Fale ou digite o endereço de ${NOMES_ATALHO[definir!]} para salvar o atalho.`}
        </Aviso>
      )}

      {voz.estado === 'ouvindo' && (
        <div className={estilos.ouvindo} role="status">
          <p>{somenteLugar ? 'Ouvindo… diga o lugar' : 'Ouvindo… diga o destino ou peça um posto'}</p>
          {voz.parcial ? (
            <p className={estilos.transcricao}>“{voz.parcial}”</p>
          ) : (
            <p className={estilos.dica}>Fale com calma. Quando terminar, toque no microfone ou fique em silêncio.</p>
          )}
        </div>
      )}
      {interpretando && (
        <div className={estilos.ouvindo} role="status">
          <p>Entendendo o pedido…</p>
          {voz.parcial && <p className={estilos.transcricao}>“{voz.parcial}”</p>}
        </div>
      )}
      {assistente?.intencao === 'FORA_DO_ESCOPO' && voz.estado !== 'ouvindo' && (
        <Aviso tipo="info" titulo="Só ajudo com rotas e postos" icone={<MessageCircleQuestion aria-hidden size={22} />}>
          {assistente.resposta}
        </Aviso>
      )}
      {voz.estado === 'nao-entendi' && !interpretando && (
        <Aviso tipo="erro" titulo={somenteLugar ? 'Não entendi o lugar' : 'Não entendi o destino'}>
          {assistente?.resposta ?? 'Toque no microfone para tentar de novo ou escolha um atalho.'}
          {voz.parcial && <span className={estilos.ouviu}>Ouvi: “{voz.parcial}”</span>}
        </Aviso>
      )}
      {voz.estado === 'sem-permissao' && (
        <Aviso tipo="erro" titulo="Sem acesso ao microfone">
          Libere o microfone nas configurações do navegador ou escolha um atalho.
        </Aviso>
      )}
      {voz.estado === 'servico-indisponivel' && (
        <Aviso titulo="O reconhecimento de voz não respondeu">
          {navegadorEhBrave()
            ? 'O Brave bloqueia o serviço de voz. Use o Chrome, o Edge ou o Safari para falar o destino; '
            : 'O serviço de voz deste navegador está fora do ar ou sem internet. Tente de novo ou '}
          use os atalhos e os recentes{emMovimento ? '' : ' ou digite o destino'}.
        </Aviso>
      )}
      {voz.estado === 'sem-microfone' && (
        <Aviso titulo="Nenhum microfone encontrado">
          Conecte um microfone ou use os atalhos e os recentes{emMovimento ? '' : ' ou digite o destino'}.
        </Aviso>
      )}
      {voz.estado === 'nao-suportado' && (
        <Aviso titulo="Este navegador não reconhece voz">
          Use os atalhos e os recentes{emMovimento ? '' : ' ou digite o destino'}.
        </Aviso>
      )}

      {!modoOrigem && <Atalhos aoEscolher={escolherAtalho} />}

      {resultados.length > 0 ? (
        <ListaDestinos titulo="Resultados" destinos={resultados} icone="busca" aoEscolher={escolher} />
      ) : texto.trim().length >= 2 && !buscando && !emMovimento && voz.estado !== 'ouvindo' ? (
        <p className={estilosTela.nota} role="status">
          Nenhum lugar encontrado para “{texto}”.
        </p>
      ) : (
        <ListaDestinos titulo="Recentes" destinos={recentes} aoEscolher={escolher} />
      )}
    </div>
  )
}
