import { type FormEvent, useCallback, useEffect, useId, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AlertCircle, Plus, Trash2 } from 'lucide-react'
import { Aviso } from '../../components/Aviso'
import { Botao } from '../../components/Botao'
import { Campo } from '../../components/Campo'
import { SeletorLocal } from '../../components/mapa/SeletorLocal'
import {
  CORRENTE_DO_TIPO,
  type CampoPonto,
  type ConectorForm,
  type ErrosPonto,
  type FormPonto,
  formDoPonto,
  formVazio,
  novoConector,
  paraDadosPonto,
  temErros,
  trocarTipo,
  validarPonto,
} from '../../features/painel/formPonto'
import { useSessao } from '../../features/sessao/sessao'
import { NOMES_CONECTOR } from '../../features/veiculo/veiculo'
import { api } from '../../services/api'
import type { Coordenada, TipoConector } from '../../services/contratos'
import { FalhaApi } from '../../services/http'
import estilosCampo from '../../components/Campo.module.css'
import { HistoricoStatus } from './HistoricoStatus'
import estilosPainel from './Painel.module.css'
import estilosForm from './SolicitarCadastro.module.css'
import estilos from './EditarPonto.module.css'

const ROTULOS: Record<CampoPonto, string> = {
  nome: 'Nome do ponto',
  endereco: 'Endereço',
  tempoMedio: 'Tempo médio de recarga (min)',
  localizacao: 'Local no mapa',
  conectores: 'Conectores',
}

const TIPOS: TipoConector[] = ['TIPO2', 'CCS2', 'CHADEMO', 'GBT']

const textoCoordenada = (n: number | undefined) => (n === undefined ? '' : String(n))

/** US22: o administrador cadastra ou edita um ponto e os conectores dele. */
export function EditarPonto() {
  const { id } = useParams()
  const editando = Boolean(id)
  const { token } = useSessao()
  const navegar = useNavigate()

  const [form, setForm] = useState<FormPonto | null>(editando ? null : formVazio())
  const [latTxt, setLatTxt] = useState('')
  const [lngTxt, setLngTxt] = useState('')
  const [erros, setErros] = useState<ErrosPonto>({})
  const [falha, setFalha] = useState<string | null>(null)
  const [naoEncontrado, setNaoEncontrado] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [confirmarDesativar, setConfirmarDesativar] = useState(false)
  const [desativando, setDesativando] = useState(false)
  const refResumo = useRef<HTMLDivElement>(null)

  // Edição: carrega o ponto entre os do administrador.
  useEffect(() => {
    if (!editando || !token) return
    // Resposta de um carregamento antigo não pode apagar o que a pessoa já digitou.
    let valido = true
    api
      .listarMeusPontos(token)
      .then((lista) => {
        if (!valido) return
        const ponto = lista.find((p) => p.id === id)
        if (!ponto) return setNaoEncontrado(true)
        setForm(formDoPonto(ponto))
        setLatTxt(textoCoordenada(ponto.localizacao.lat))
        setLngTxt(textoCoordenada(ponto.localizacao.lng))
      })
      .catch(() => valido && setFalha('Não foi possível carregar o ponto.'))
    return () => {
      valido = false
    }
  }, [editando, id, token])

  const mudar = <K extends keyof FormPonto>(campo: K, valor: FormPonto[K]) =>
    setForm((f) => (f ? { ...f, [campo]: valor } : f))

  const mudarConector = (chave: string, novo: (c: ConectorForm) => ConectorForm) =>
    setForm((f) => (f ? { ...f, conectores: f.conectores.map((c) => (c.chave === chave ? novo(c) : c)) } : f))

  // Do mapa para os campos de texto.
  const marcarNoMapa = useCallback((c: Coordenada) => {
    setForm((f) => (f ? { ...f, localizacao: c } : f))
    setLatTxt(String(c.lat))
    setLngTxt(String(c.lng))
  }, [])

  // Dos campos de texto para o mapa (quem não usa mouse).
  const digitarCoordenada = (lat: string, lng: string) => {
    setLatTxt(lat)
    setLngTxt(lng)
    const la = Number(lat.replace(',', '.'))
    const ln = Number(lng.replace(',', '.'))
    const valida = lat.trim() !== '' && lng.trim() !== '' && Math.abs(la) <= 90 && Math.abs(ln) <= 180
    mudar('localizacao', valida && Number.isFinite(la) && Number.isFinite(ln) ? { lat: la, lng: ln } : null)
  }

  const salvar = async (ev: FormEvent) => {
    ev.preventDefault()
    if (!form || !token) return
    const novos = validarPonto(form)
    setErros(novos)
    setFalha(null)
    if (temErros(novos)) {
      requestAnimationFrame(() => refResumo.current?.focus())
      return
    }
    setSalvando(true)
    try {
      const dados = paraDadosPonto(form)
      if (editando) await api.editarPonto(id!, dados, token)
      else await api.criarPonto(dados, token)
      navegar('/painel/pontos', { state: { salvo: dados.nome } })
    } catch (erro) {
      setFalha(erro instanceof FalhaApi ? `${erro.mensagem} Código ${erro.codigo}.` : 'Não foi possível salvar agora.')
    } finally {
      setSalvando(false)
    }
  }

  const desativar = async () => {
    if (!token || !id) return
    setDesativando(true)
    try {
      await api.desativarPonto(id, token)
      navegar('/painel/pontos', { state: { desativado: form?.nome } })
    } catch (erro) {
      setFalha(erro instanceof FalhaApi ? `${erro.mensagem} Código ${erro.codigo}.` : 'Não foi possível desativar agora.')
      setDesativando(false)
    }
  }

  if (naoEncontrado) {
    return (
      <Aviso tipo="erro" titulo="Ponto não encontrado">
        Ele pode ter sido desativado. <Link to="/painel/pontos">Voltar aos pontos</Link>
      </Aviso>
    )
  }

  const listaErros = (Object.keys(ROTULOS) as CampoPonto[]).filter((c) => erros[c])
  const idCampoDoErro = (c: CampoPonto) => (c === 'localizacao' ? 'campo-lat' : `campo-${c}`)

  return (
    <>
      <div className={estilosPainel.cabecalho}>
        <div>
          <p className={estilosPainel.sobretitulo}>
            <Link to="/painel/pontos">Pontos de recarga</Link>
          </p>
          <h1 className={estilosPainel.titulo}>{editando ? 'Editar ponto' : 'Novo ponto de recarga'}</h1>
        </div>
      </div>

      {!form ? (
        <p role="status">{falha ?? 'Carregando o ponto…'}</p>
      ) : (
        <div className={estilos.coluna}>
          {listaErros.length > 0 && (
            <div ref={refResumo} tabIndex={-1} className={estilosForm.resumo} role="alert">
              <strong>Confira {listaErros.length === 1 ? 'o campo' : `os ${listaErros.length} campos`}:</strong>
              <ul>
                {listaErros.map((c) => (
                  <li key={c}>
                    <a href={`#${idCampoDoErro(c)}`}>{ROTULOS[c]}</a>: {erros[c]}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {falha && (
            <Aviso tipo="erro" titulo="Não foi possível salvar">
              {falha}
            </Aviso>
          )}

          <form className={`${estilosPainel.cartao} ${estilosForm.grade}`} onSubmit={salvar} noValidate>
            <Campo id="campo-nome" className={estilosForm.inteiro} rotulo={ROTULOS.nome} value={form.nome} onChange={(e) => mudar('nome', e.target.value)} erro={erros.nome} placeholder="Ex.: Eletroposto Shopping Norte" />
            <Campo id="campo-endereco" className={estilosForm.inteiro} rotulo={ROTULOS.endereco} value={form.endereco} onChange={(e) => mudar('endereco', e.target.value)} erro={erros.endereco} autoComplete="street-address" />
            <Campo id="campo-tempoMedio" rotulo={ROTULOS.tempoMedio} inputMode="numeric" value={form.tempoMedio} onChange={(e) => mudar('tempoMedio', e.target.value.replace(/\D/g, '').slice(0, 3))} erro={erros.tempoMedio} ajuda="Usado para calcular a espera: veículos na fila × tempo médio." />

            <fieldset className={`${estilosForm.inteiro} ${estilos.grupo}`}>
              <legend className={estilosCampo.rotulo}>{ROTULOS.localizacao}</legend>
              <p className={estilosPainel.subtitulo}>Clique no mapa onde fica o ponto. Depois, dá para arrastar o pino.</p>
              <SeletorLocal valor={form.localizacao} aoMudar={marcarNoMapa} descricao="Mapa para marcar o local do ponto" />
              <div className={estilos.coordenadas}>
                <Campo id="campo-lat" rotulo="Latitude" inputMode="decimal" value={latTxt} onChange={(e) => digitarCoordenada(e.target.value, lngTxt)} placeholder="-8.063100" />
                <Campo id="campo-lng" rotulo="Longitude" inputMode="decimal" value={lngTxt} onChange={(e) => digitarCoordenada(latTxt, e.target.value)} placeholder="-34.871100" />
              </div>
              {erros.localizacao && <ErroGrupo texto={erros.localizacao} />}
            </fieldset>

            <fieldset id="campo-conectores" className={`${estilosForm.inteiro} ${estilos.grupo}`}>
              <legend className={estilosCampo.rotulo}>{ROTULOS.conectores}</legend>
              <ul className={estilos.conectores}>
                {form.conectores.map((c, i) => (
                  <LinhaConector
                    key={c.chave}
                    numero={i + 1}
                    conector={c}
                    erro={erros.porConector?.[c.chave]}
                    podeRemover={form.conectores.length > 1}
                    aoMudar={(novo) => mudarConector(c.chave, novo)}
                    aoRemover={() => mudar('conectores', form.conectores.filter((x) => x.chave !== c.chave))}
                  />
                ))}
              </ul>
              {erros.conectores && <ErroGrupo texto={erros.conectores} />}
              <div>
                <Botao type="button" variante="secundario" tamanho="compacto" larguraTotal={false} icone={<Plus aria-hidden size={18} />} onClick={() => mudar('conectores', [...form.conectores, novoConector('CCS2')])} disabled={form.conectores.length >= 20}>
                  Adicionar conector
                </Botao>
              </div>
            </fieldset>

            <div className={`${estilosForm.inteiro} ${estilosForm.acoes}`}>
              <Botao type="submit" tamanho="compacto" larguraTotal={false} carregando={salvando} textoCarregando="Salvando">
                {editando ? 'Salvar alterações' : 'Cadastrar ponto'}
              </Botao>
              <Link to="/painel/pontos">Cancelar</Link>
            </div>
          </form>

          {editando && <HistoricoStatus pontoId={id!} />}

          {editando && (
            <section className={`${estilosPainel.cartao} ${estilos.perigo}`} aria-labelledby="titulo-desativar">
              <h2 id="titulo-desativar" className={estilos.subtitulo}>Desativar ponto</h2>
              <p className={estilosPainel.subtitulo}>
                O ponto deixa de aparecer no app e no painel. O histórico de status e as métricas continuam guardados.
              </p>
              {confirmarDesativar ? (
                <div className={estilosForm.acoes} role="group" aria-label="Confirmar desativação">
                  <Botao type="button" variante="primario" tamanho="compacto" larguraTotal={false} className={estilos.botaoPerigo} carregando={desativando} textoCarregando="Desativando" onClick={desativar}>
                    Sim, desativar
                  </Botao>
                  <Botao type="button" variante="texto" tamanho="compacto" larguraTotal={false} onClick={() => setConfirmarDesativar(false)}>
                    Não, manter
                  </Botao>
                </div>
              ) : (
                <div>
                  <Botao type="button" variante="secundario" tamanho="compacto" larguraTotal={false} icone={<Trash2 aria-hidden size={18} />} onClick={() => setConfirmarDesativar(true)}>
                    Desativar este ponto
                  </Botao>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </>
  )
}

function ErroGrupo({ texto }: { texto: string }) {
  return (
    <p className={estilosCampo.erro}>
      <AlertCircle aria-hidden size={16} />
      {texto}
    </p>
  )
}

function LinhaConector({
  numero,
  conector,
  erro,
  podeRemover,
  aoMudar,
  aoRemover,
}: {
  numero: number
  conector: ConectorForm
  erro?: string
  podeRemover: boolean
  aoMudar(novo: (c: ConectorForm) => ConectorForm): void
  aoRemover(): void
}) {
  const base = useId()
  const corrente = CORRENTE_DO_TIPO[conector.tipo]
  return (
    <li className={estilos.conector} aria-label={`Conector ${numero}`}>
      <div className={estilosCampo.campo}>
        <label htmlFor={`${base}-tipo`} className={estilosCampo.rotulo}>
          Tipo
        </label>
        <div className={estilosCampo.caixa}>
          <select id={`${base}-tipo`} className={estilos.select} value={conector.tipo} onChange={(e) => aoMudar((c) => trocarTipo(c, e.target.value as TipoConector))}>
            {TIPOS.map((t) => (
              <option key={t} value={t}>
                {NOMES_CONECTOR[t]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <Campo rotulo="Potência (kW)" inputMode="decimal" value={conector.potencia} onChange={(e) => aoMudar((c) => ({ ...c, potencia: e.target.value.replace(/[^\d.,]/g, '').slice(0, 6) }))} erro={erro} />

      {corrente === 'AMBAS' ? (
        <fieldset className={estilos.corrente}>
          <legend className={estilosCampo.rotulo}>Corrente</legend>
          {(['AC', 'DC'] as const).map((tipo) => (
            <label key={tipo}>
              <input type="radio" name={`${base}-corrente`} checked={conector.correnteDC === (tipo === 'DC')} onChange={() => aoMudar((c) => ({ ...c, correnteDC: tipo === 'DC' }))} />
              {tipo}
            </label>
          ))}
        </fieldset>
      ) : (
        <div className={estilosCampo.campo}>
          <span className={estilosCampo.rotulo}>Corrente</span>
          <span className={estilos.correnteFixa}>{corrente}</span>
        </div>
      )}

      <Botao type="button" variante="texto" tamanho="compacto" larguraTotal={false} className={estilos.remover} onClick={aoRemover} disabled={!podeRemover} aria-label={`Remover conector ${numero}`} icone={<Trash2 aria-hidden size={18} />}>
        Remover
      </Botao>
    </li>
  )
}
