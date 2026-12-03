import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { CheckCircle2, LogOut, Pencil, Plus } from 'lucide-react'
import { Aviso } from '../../components/Aviso'
import { Botao, BotaoLink } from '../../components/Botao'
import { ChipSituacao, SeloDesatualizado } from '../../components/Chips'
import { useSessao } from '../../features/sessao/sessao'
import { NOMES_CONECTOR } from '../../features/veiculo/veiculo'
import { api } from '../../services/api'
import type { PontoRecarga, PostoDaRede } from '../../services/contratos'
import { haQuantoTempo } from '../../lib/formato'
import { LIMITE_DESATUALIZADO_MIN } from '../../lib/tempo'
import { useMetricas } from '../../features/painel/useMetricas'
import estilosPainel from './Painel.module.css'
import estilos from './OutrasPainel.module.css'

/** Administrador: pontos e conectores do estabelecimento. */
export function PontosRecarga() {
  const { token } = useSessao()
  // Volta da tela de edição: confirma o que foi feito.
  const estado = useLocation().state as { salvo?: string; desativado?: string } | null
  const [pontos, setPontos] = useState<PontoRecarga[] | null>(null)
  const [falhou, setFalhou] = useState(false)

  useEffect(() => {
    if (!token) return
    api.listarMeusPontos(token).then(setPontos).catch(() => setFalhou(true))
  }, [token])

  return (
    <>
      <div className={estilosPainel.cabecalho}>
        <h1 className={estilosPainel.titulo}>Pontos de recarga</h1>
        <BotaoLink to="/painel/pontos/novo" tamanho="compacto" larguraTotal={false} icone={<Plus aria-hidden size={18} />}>
          Novo ponto
        </BotaoLink>
      </div>
      {estado?.salvo && (
        <div role="status" className={estilos.confirmacao}>
          <CheckCircle2 aria-hidden size={20} />
          <span>
            <strong>{estado.salvo}</strong> foi salvo e já aparece no app.
          </span>
        </div>
      )}
      {estado?.desativado && (
        <div role="status" className={estilos.confirmacao}>
          <CheckCircle2 aria-hidden size={20} />
          <span>
            <strong>{estado.desativado}</strong> foi desativado.
          </span>
        </div>
      )}
      {falhou && (
        <Aviso tipo="erro" titulo="Não foi possível carregar os pontos">
          Tente de novo em alguns segundos.
        </Aviso>
      )}
      {!pontos && !falhou && (
        <p role="status" className={estilosPainel.subtitulo}>
          Carregando os pontos…
        </p>
      )}
      {pontos?.length === 0 && (
        <p className={estilosPainel.subtitulo}>Nenhum ponto cadastrado ainda. Use “Novo ponto” para começar.</p>
      )}
      <ul className={estilos.grade}>
        {(pontos ?? []).map((p) => (
          <li key={p.id} className={estilosPainel.cartao}>
            <div className={estilos.topo}>
              <h2 className={estilos.nome}>{p.nome}</h2>
              <ChipSituacao situacao={p.situacao} />
            </div>
            <p className={estilosPainel.subtitulo}>{p.endereco}</p>
            <ul className={estilos.conectores} aria-label="Conectores">
              {p.conectores.map((c) => (
                <li key={c.id}>
                  {NOMES_CONECTOR[c.tipo]} · {c.potenciaKW} kW {c.correnteDC ? 'DC' : 'AC'}
                </li>
              ))}
            </ul>
            <p className={estilosPainel.nota} style={{ textAlign: 'left' }}>
              Tempo médio de recarga: {p.tempoMedioRecargaMin} min
            </p>
            <BotaoLink
              to={`/painel/pontos/${p.id}`}
              variante="secundario"
              tamanho="compacto"
              larguraTotal={false}
              className={estilos.editar}
              icone={<Pencil aria-hidden size={16} />}
              aria-label={`Editar ${p.nome}`}
            >
              Editar
            </BotaoLink>
          </li>
        ))}
      </ul>
    </>
  )
}

/** US37: Operador vê os postos da rede, com os dados mais velhos primeiro. */
export function PostosRede() {
  const { token } = useSessao()
  const [postos, setPostos] = useState<PostoDaRede[] | null>(null)
  const [falhou, setFalhou] = useState(false)
  const [soVelhos, setSoVelhos] = useState(false)
  const { dados: metricas } = useMetricas('7_DIAS')
  const esperaPorNome = new Map((metricas?.postosComMaiorFila ?? []).map((p) => [p.nome, p.esperaMin]))

  useEffect(() => {
    if (!token) return
    let valido = true
    api
      .listarPostosRede(token)
      .then((r) => valido && setPostos(r))
      .catch(() => valido && setFalhou(true))
    return () => {
      valido = false
    }
  }, [token])

  const velhos = (postos ?? []).filter((p) => p.desatualizado)
  const visiveis = soVelhos ? velhos : (postos ?? [])
  return (
    <>
      <div className={estilosPainel.cabecalho}>
        <h1 className={estilosPainel.titulo}>Postos</h1>
      </div>
      <div className={estilosPainel.estatisticas}>
        <div className={estilosPainel.estatistica}>
          <span>Postos ativos</span>
          <strong className="numeros">{postos ? postos.length : '–'}</strong>
        </div>
        <div className={estilosPainel.estatistica}>
          <span>Com dado desatualizado (mais de {LIMITE_DESATUALIZADO_MIN} min)</span>
          <strong className="numeros">{postos ? velhos.length : '–'}</strong>
        </div>
      </div>
      <section className={estilosPainel.cartao} aria-labelledby="titulo-postos-rede">
        <div className={estilos.topo}>
          <h2 id="titulo-postos-rede" className={estilos.secao}>
            Postos da rede
          </h2>
          <label className={estilos.filtro}>
            <input type="checkbox" checked={soVelhos} onChange={(e) => setSoVelhos(e.target.checked)} />
            Só desatualizados
          </label>
        </div>
        <p className={estilosPainel.subtitulo}>Os dados mais antigos aparecem primeiro: são os postos para cobrar atualização.</p>
        {falhou && <p role="alert">Não foi possível carregar os postos.</p>}
        {!postos && !falhou && <p role="status">Carregando os postos…</p>}
        {postos && (
          <table className={estilos.tabela}>
            <thead>
              <tr>
                <th scope="col">Posto</th>
                <th scope="col">Status</th>
                <th scope="col">Fila</th>
                <th scope="col">Atualizado</th>
                <th scope="col">Espera média (7 dias)</th>
              </tr>
            </thead>
            <tbody>
              {visiveis.map((p) => (
                <tr key={p.id} className={p.desatualizado ? estilos.velho : undefined}>
                  <th scope="row">
                    {p.nome}
                    <br />
                    <small className={estilosPainel.subtitulo}>{p.endereco}</small>
                  </th>
                  <td>
                    <ChipSituacao situacao={p.situacao} />
                  </td>
                  <td className="numeros">{p.veiculosNaFila ?? '—'}</td>
                  <td>{p.desatualizado ? <SeloDesatualizado haMin={p.atualizadoHaMin} /> : haQuantoTempo(p.atualizadoHaMin)}</td>
                  <td className="numeros">{esperaPorNome.has(p.nome) ? `${esperaPorNome.get(p.nome)} min` : '—'}</td>
                </tr>
              ))}
              {visiveis.length === 0 && (
                <tr>
                  <td colSpan={5}>Nenhum posto desatualizado agora.</td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </section>
    </>
  )
}

export function PerfilPainel() {
  const { usuario, sair } = useSessao()
  const navegar = useNavigate()
  return (
    <>
      <div className={estilosPainel.cabecalho}>
        <h1 className={estilosPainel.titulo}>Perfil</h1>
      </div>
      <section className={`${estilosPainel.cartao} ${estilosPainel.pilha}`} style={{ maxWidth: 480 }}>
        <strong className={estilos.nome}>{usuario?.nome}</strong>
        <span className={estilosPainel.subtitulo}>{usuario?.email}</span>
        <span className={estilosPainel.subtitulo}>
          Acesso: {usuario?.papel === 'ADMINISTRADOR' ? 'Administrador' : 'Operador'}
        </span>
        <Botao
          variante="secundario"
          tamanho="compacto"
          larguraTotal={false}
          icone={<LogOut aria-hidden size={18} />}
          onClick={() => {
            sair()
            navegar('/painel/login', { replace: true })
          }}
        >
          Sair
        </Botao>
      </section>
    </>
  )
}
