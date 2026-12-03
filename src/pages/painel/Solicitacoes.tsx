import { useEffect, useId, useRef, useState } from 'react'
import { CheckCircle2, Copy, KeyRound, RefreshCw, X } from 'lucide-react'
import { Aviso } from '../../components/Aviso'
import { Botao } from '../../components/Botao'
import { useSessao } from '../../features/sessao/sessao'
import { NOMES_CONECTOR } from '../../features/veiculo/veiculo'
import { haQuantoTempo } from '../../lib/formato'
import { minutosDesde } from '../../lib/tempo'
import { mascaraCnpj, mascaraTelefone } from '../../lib/validacao'
import { api } from '../../services/api'
import type { ResultadoAprovacao, SituacaoSolicitacao, SolicitacaoRecebida } from '../../services/contratos'
import { FalhaApi } from '../../services/http'
import estilosMetricas from './Metricas.module.css'
import estilosPainel from './Painel.module.css'
import estilos from './Solicitacoes.module.css'

const ABAS: { valor: SituacaoSolicitacao; rotulo: string }[] = [
  { valor: 'PENDENTE', rotulo: 'Pendentes' },
  { valor: 'APROVADA', rotulo: 'Aprovados' },
  { valor: 'RECUSADA', rotulo: 'Recusados' },
]

const mensagemDe = (erro: unknown, padrao: string) =>
  erro instanceof FalhaApi ? `${erro.mensagem} Código ${erro.codigo}.` : padrao

/** US36: a equipe do Recarga+ aprova (e cria o login) ou recusa os pedidos de cadastro. */
export function Solicitacoes() {
  const { token } = useSessao()
  const [aba, setAba] = useState<SituacaoSolicitacao>('PENDENTE')
  const [pedidos, setPedidos] = useState<SolicitacaoRecebida[] | null>(null)
  const [falha, setFalha] = useState<string | null>(null)
  const [agora, setAgora] = useState(() => new Date())
  // Logins criados nesta visita: a senha temporária só aparece aqui, uma vez.
  const [aprovados, setAprovados] = useState<Record<string, ResultadoAprovacao>>({})

  const [versao, setVersao] = useState(0)

  useEffect(() => {
    if (!token) return
    let valido = true
    api
      .listarSolicitacoes(aba, token)
      .then((lista) => {
        if (!valido) return
        setAgora(new Date())
        setPedidos(lista)
      })
      .catch((erro) => valido && setFalha(mensagemDe(erro, 'Não foi possível carregar os pedidos.')))
    return () => {
      valido = false
    }
  }, [aba, token, versao])

  const carregar = () => {
    setFalha(null)
    setPedidos(null)
    setVersao((v) => v + 1)
  }

  // Na aba "Pendentes", o pedido aprovado fica na tela até a equipe guardar a senha.
  const visiveis = (pedidos ?? []).filter((p) => p.situacao === aba || aprovados[p.id])

  return (
    <>
      <div className={estilosPainel.cabecalho}>
        <div>
          <p className={estilosPainel.sobretitulo}>Equipe Recarga+</p>
          <h1 className={estilosPainel.titulo}>Pedidos de cadastro</h1>
        </div>
        <div className={estilosMetricas.segmentos} role="radiogroup" aria-label="Situação dos pedidos">
          {ABAS.map((a) => (
            <button
              key={a.valor}
              type="button"
              role="radio"
              aria-checked={aba === a.valor}
              className={`${estilosMetricas.segmento} ${aba === a.valor ? estilosMetricas.segmentoAtivo : ''}`}
              onClick={() => {
                if (a.valor === aba) return
                setAprovados({})
                setPedidos(null)
                setFalha(null)
                setAba(a.valor)
              }}
            >
              {a.rotulo}
            </button>
          ))}
        </div>
      </div>

      {falha && (
        <Aviso
          tipo="erro"
          titulo="Não foi possível carregar"
          acoes={
            <Botao tamanho="compacto" variante="secundario" larguraTotal={false} icone={<RefreshCw aria-hidden size={16} />} onClick={carregar}>
              Tentar novamente
            </Botao>
          }
        >
          {falha}
        </Aviso>
      )}
      {!pedidos && !falha && (
        <p role="status" className={estilosPainel.subtitulo}>
          Carregando os pedidos…
        </p>
      )}
      {pedidos && visiveis.length === 0 && (
        <p className={estilosPainel.subtitulo}>
          {aba === 'PENDENTE' ? 'Nenhum pedido aguardando análise.' : 'Nenhum pedido nesta situação.'}
        </p>
      )}

      <ul className={estilos.lista}>
        {visiveis.map((p) => (
          <CartaoPedido
            key={p.id}
            pedido={p}
            agora={agora}
            resultado={aprovados[p.id] ?? null}
            aoAprovar={(r) => setAprovados((a) => ({ ...a, [p.id]: r }))}
            aoConcluir={carregar}
          />
        ))}
      </ul>
    </>
  )
}

function CartaoPedido({
  pedido: p,
  agora,
  resultado,
  aoAprovar,
  aoConcluir,
}: {
  pedido: SolicitacaoRecebida
  agora: Date
  resultado: ResultadoAprovacao | null
  aoAprovar(r: ResultadoAprovacao): void
  aoConcluir(): void
}) {
  const { token } = useSessao()
  const idMotivo = useId()
  const [acao, setAcao] = useState<'aprovando' | 'recusando' | null>(null)
  const [recusar, setRecusar] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [erroMotivo, setErroMotivo] = useState<string | null>(null)
  const [falha, setFalha] = useState<string | null>(null)
  const refMotivo = useRef<HTMLTextAreaElement>(null)
  const idTitulo = useId()

  const aprovar = async () => {
    if (!token) return
    setAcao('aprovando')
    setFalha(null)
    try {
      aoAprovar(await api.aprovarSolicitacao(p.id, token))
    } catch (erro) {
      setFalha(mensagemDe(erro, 'Não foi possível aprovar agora.'))
    } finally {
      setAcao(null)
    }
  }

  const confirmarRecusa = async () => {
    if (!token) return
    if (motivo.trim().length < 5) {
      setErroMotivo('Explique o motivo da recusa (pelo menos 5 letras).')
      refMotivo.current?.focus()
      return
    }
    setAcao('recusando')
    setFalha(null)
    try {
      await api.recusarSolicitacao(p.id, motivo.trim(), token)
      aoConcluir()
    } catch (erro) {
      setFalha(mensagemDe(erro, 'Não foi possível recusar agora.'))
      setAcao(null)
    }
  }

  return (
    <li className={`${estilosPainel.cartao} ${estilos.pedido}`} aria-labelledby={idTitulo}>
      <div className={estilos.topo}>
        <div>
          <h2 id={idTitulo} className={estilos.nome}>
            {p.nomeEstabelecimento}
          </h2>
          <p className={estilosPainel.subtitulo}>{p.endereco}</p>
        </div>
        <span className={estilos.quando}>
          {p.situacao === 'PENDENTE'
            ? `Recebido ${haQuantoTempo(minutosDesde(p.criadaEm, agora))}`
            : `${p.situacao === 'APROVADA' ? 'Aprovado' : 'Recusado'} ${haQuantoTempo(minutosDesde(p.analisadaEm, agora))}`}
        </span>
      </div>

      <dl className={estilos.dados}>
        <div>
          <dt>CNPJ</dt>
          <dd className="numeros">{mascaraCnpj(p.cnpj)}</dd>
        </div>
        <div>
          <dt>Responsável</dt>
          <dd>
            {p.nomeResponsavel}
            <br />
            <a href={`mailto:${p.emailResponsavel}`}>{p.emailResponsavel}</a>
          </dd>
        </div>
        <div>
          <dt>Telefone</dt>
          <dd className="numeros">{mascaraTelefone(p.telefone)}</dd>
        </div>
        <div>
          <dt>Pontos e conectores</dt>
          <dd>
            <span className="numeros">{p.quantidadePontos}</span> {p.quantidadePontos === 1 ? 'ponto' : 'pontos'} ·{' '}
            {p.conectores.map((c) => NOMES_CONECTOR[c]).join(', ')}
          </dd>
        </div>
      </dl>

      {p.situacao === 'RECUSADA' && p.motivoRecusa && (
        <p className={estilos.motivo}>
          <strong>Motivo da recusa:</strong> {p.motivoRecusa}
        </p>
      )}

      {falha && (
        <Aviso tipo="erro" titulo="Não deu certo">
          {falha}
        </Aviso>
      )}

      {resultado ? (
        <Credenciais resultado={resultado} aoConcluir={aoConcluir} />
      ) : (
        p.situacao === 'PENDENTE' &&
        (recusar ? (
          <div className={estilos.recusa}>
            <label htmlFor={idMotivo} className={estilos.rotulo}>
              Motivo da recusa (fica registrado; avise o responsável pelo e-mail dele)
            </label>
            <textarea
              id={idMotivo}
              ref={refMotivo}
              className={`${estilos.texto} ${erroMotivo ? estilos.comErro : ''}`}
              rows={3}
              maxLength={300}
              value={motivo}
              aria-invalid={erroMotivo ? true : undefined}
              aria-describedby={erroMotivo ? `${idMotivo}-erro` : undefined}
              onChange={(e) => {
                setMotivo(e.target.value)
                setErroMotivo(null)
              }}
            />
            {erroMotivo && (
              <p id={`${idMotivo}-erro`} className={estilos.erro}>
                {erroMotivo}
              </p>
            )}
            <div className={estilos.acoes}>
              <Botao tamanho="compacto" larguraTotal={false} className={estilos.botaoRecusar} carregando={acao === 'recusando'} textoCarregando="Recusando" onClick={confirmarRecusa}>
                Confirmar recusa
              </Botao>
              <Botao tamanho="compacto" variante="texto" larguraTotal={false} onClick={() => setRecusar(false)} disabled={acao !== null}>
                Cancelar
              </Botao>
            </div>
          </div>
        ) : (
          <div className={estilos.acoes}>
            <Botao tamanho="compacto" larguraTotal={false} icone={<KeyRound aria-hidden size={18} />} carregando={acao === 'aprovando'} textoCarregando="Criando o login" onClick={aprovar}>
              Aprovar e criar login
            </Botao>
            <Botao tamanho="compacto" variante="secundario" larguraTotal={false} icone={<X aria-hidden size={18} />} onClick={() => setRecusar(true)} disabled={acao !== null}>
              Recusar
            </Botao>
          </div>
        ))
      )}
    </li>
  )
}

/** Login criado: mostra a senha temporária uma vez, para a equipe repassar ao responsável. */
function Credenciais({ resultado, aoConcluir }: { resultado: ResultadoAprovacao; aoConcluir(): void }) {
  const [copiado, setCopiado] = useState(false)
  const texto = `Acesso ao painel do Recarga+\nE-mail: ${resultado.email}\nSenha temporária: ${resultado.senhaTemporaria}`
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto)
      setCopiado(true)
    } catch {
      setCopiado(false)
    }
  }
  return (
    <div className={estilos.credenciais} role="status">
      <p className={estilos.credenciaisTitulo}>
        <CheckCircle2 aria-hidden size={20} />
        Aprovado. Login do Administrador criado.
      </p>
      <dl className={estilos.dados}>
        <div>
          <dt>E-mail</dt>
          <dd>{resultado.email}</dd>
        </div>
        <div>
          <dt>Senha temporária</dt>
          <dd className={estilos.senha}>{resultado.senhaTemporaria}</dd>
        </div>
      </dl>
      <p className={estilosPainel.subtitulo}>
        Envie ao responsável agora: a senha aparece só desta vez. O acesso é pelo painel web, em /painel/login.
      </p>
      <div className={estilos.acoes}>
        <Botao tamanho="compacto" variante="secundario" larguraTotal={false} icone={<Copy aria-hidden size={18} />} onClick={copiar}>
          {copiado ? 'Copiado' : 'Copiar e-mail e senha'}
        </Botao>
        <Botao tamanho="compacto" variante="texto" larguraTotal={false} onClick={aoConcluir}>
          Concluído
        </Botao>
      </div>
    </div>
  )
}
