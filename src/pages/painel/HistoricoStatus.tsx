import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { ChipSituacao } from '../../components/Chips'
import { useSessao } from '../../features/sessao/sessao'
import { haQuantoTempo, hora } from '../../lib/formato'
import { minutosDesde } from '../../lib/tempo'
import { api } from '../../services/api'
import type { OrigemStatus, RegistroStatus } from '../../services/contratos'
import estilosPainel from './Painel.module.css'
import estilos from './OutrasPainel.module.css'

const ORIGEM: Record<OrigemStatus, string> = {
  ESTACAO: 'Painel da estação',
  MOTORISTA: 'Relato de motorista',
  SIMULACAO: 'Dado simulado',
}

const dataCurta = (iso: string) =>
  new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })

/** RF21: histórico de status de um ponto, com quem atualizou e quando. */
export function HistoricoStatus({ pontoId }: { pontoId: string }) {
  const { token } = useSessao()
  const { hash } = useLocation()
  const [registros, setRegistros] = useState<RegistroStatus[] | null>(null)
  const [falhou, setFalhou] = useState(false)
  const ref = useRef<HTMLElement>(null)
  // "Há quanto tempo" é contado a partir de quando o histórico chegou.
  const [agora, setAgora] = useState(() => new Date())

  useEffect(() => {
    if (!token) return
    let valido = true
    api
      .historicoPonto(pontoId, token)
      .then((r) => {
        if (!valido) return
        setAgora(new Date())
        setRegistros(r)
      })
      .catch(() => valido && setFalhou(true))
    return () => {
      valido = false
    }
  }, [pontoId, token])

  // Veio pelo link "Histórico" da tela de fila e status: rola até aqui.
  useEffect(() => {
    if (hash === '#historico' && registros) ref.current?.scrollIntoView({ block: 'start' })
  }, [hash, registros])

  return (
    <section ref={ref} id="historico" className={estilosPainel.cartao} aria-labelledby="titulo-historico">
      <h2 id="titulo-historico" className={estilos.secao}>
        Histórico de status
      </h2>
      <p className={estilosPainel.subtitulo}>Os 30 registros mais recentes. Cada atualização fica guardada com data, hora e origem.</p>
      {falhou && <p role="alert">Não foi possível carregar o histórico.</p>}
      {!registros && !falhou && <p role="status">Carregando o histórico…</p>}
      {registros?.length === 0 && <p>Nenhuma atualização registrada ainda.</p>}
      {registros && registros.length > 0 && (
        <table className={estilos.tabela}>
          <thead>
            <tr>
              <th scope="col">Quando</th>
              <th scope="col">Status</th>
              <th scope="col">Fila</th>
              <th scope="col">Origem</th>
            </tr>
          </thead>
          <tbody>
            {registros.map((r) => (
              <tr key={`${r.atualizadoEm}-${r.origem}`}>
                <td>
                  <span className="numeros">
                    {dataCurta(r.atualizadoEm)} {hora(r.atualizadoEm)}
                  </span>
                  <br />
                  <small className={estilosPainel.subtitulo}>{haQuantoTempo(minutosDesde(r.atualizadoEm, agora))}</small>
                </td>
                <td>
                  <ChipSituacao situacao={r.situacao} />
                </td>
                <td className="numeros">{r.veiculosNaFila ?? '—'}</td>
                <td>
                  {ORIGEM[r.origem]}
                  {r.autor && (
                    <>
                      <br />
                      <small className={estilosPainel.subtitulo}>{r.autor}</small>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
