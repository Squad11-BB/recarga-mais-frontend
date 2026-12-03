// Modo viagem: com destino escolhido, o app diz se a bateria chega ou indica a parada para carregar.

import { BatteryCharging, Flag, Route } from 'lucide-react'
import type { ItemRecomendacao, PlanoViagem } from '../services/contratos'
import { duracao, km } from '../lib/formato'
import { ChipDestaque } from './Chips'
import estilos from './Viagem.module.css'

const paradas = (n: number) => (n === 1 ? '1 parada' : `${n} paradas`)

/** A bateria chega: segue direto para o destino. */
export function CardSegueDireto({ plano }: { plano: PlanoViagem }) {
  return (
    <article className={`${estilos.card} ${estilos.direto}`} aria-labelledby="segue-direto-titulo">
      <ChipDestaque>Sem parar para carregar</ChipDestaque>
      <h2 id="segue-direto-titulo" className={estilos.titulo}>
        A bateria chega a {plano.destino}
      </h2>
      <dl className={estilos.numeros}>
        <div>
          <dt>Distância</dt>
          <dd className="numeros">{km(plano.distanciaKm)}</dd>
        </div>
        <div>
          <dt>Viagem</dt>
          <dd className="numeros">{duracao(plano.duracaoMin)}</dd>
        </div>
        <div>
          <dt>Bateria na chegada</dt>
          <dd className="numeros">{plano.nivelChegadaPct}%</dd>
        </div>
      </dl>
    </article>
  )
}

/** A bateria não chega: por que parar e quantas paradas a viagem deve ter. */
export function AvisoParada({ plano }: { plano: PlanoViagem }) {
  return (
    <p className={estilos.aviso} role="status">
      <BatteryCharging aria-hidden size={22} />
      <span>
        A bateria não chega a <strong>{plano.destino}</strong> ({km(plano.distanciaKm)}).{' '}
        {plano.paradasEstimadas > 1
          ? `A viagem deve ter ${paradas(plano.paradasEstimadas)}; indicamos uma por vez, com a fila do momento.`
          : 'Uma parada para carregar resolve.'}
      </span>
    </p>
  )
}

/** A bateria chega, mas o motorista quis carregar: os postos ficam no caminho do destino. */
export function AvisoCarregarNoCaminho({ plano }: { plano: PlanoViagem }) {
  return (
    <p className={estilos.aviso} role="status">
      <Route aria-hidden size={22} />
      <span>
        A bateria já chega a <strong>{plano.destino}</strong>. Estes postos ficam no caminho, com até 15 min de desvio,
        e estão na ordem do menor tempo até lá.
      </span>
    </p>
  )
}

/** O que acontece depois da parada: até quanto carregar e o que falta até o destino. */
export function DepoisDaParada({ item, destino }: { item: ItemRecomendacao; destino: string }) {
  const v = item.viagem
  if (!v) return null
  return (
    <ul className={estilos.depois} aria-label="Depois da parada">
      <li>
        <BatteryCharging aria-hidden size={20} />
        <span>
          Carregue até <strong className="numeros">{v.cargaAtePct}%</strong>
        </span>
      </li>
      <li>
        <Route aria-hidden size={20} />
        <span>
          {v.paradasExtras > 0
            ? `Depois, mais ${paradas(v.paradasExtras)} até ${destino}`
            : `Depois, ${km(v.distanciaAteDestinoKm)} até ${destino}, chegando com ${v.nivelChegadaDestinoPct ?? 0}%`}
        </span>
      </li>
      <li>
        <Flag aria-hidden size={20} />
        <span>
          Viagem até {destino}: <strong className="numeros">{duracao(v.tempoViagemMin)}</strong>
          {v.paradasExtras > 0 ? ' (estimativa)' : ''}
        </span>
      </li>
    </ul>
  )
}
