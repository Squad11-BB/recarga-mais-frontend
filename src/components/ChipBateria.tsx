import { BatteryWarning, Zap } from 'lucide-react'
import { bateriaBaixa } from '../features/veiculo/bateriaBaixa'
import { Link } from 'react-router-dom'
import { useVeiculo } from '../features/veiculo/veiculo'
import estilos from './ChipBateria.module.css'

/** Bateria e autonomia do veículo ativo. Toque abre a tela do veículo. */
export function ChipBateria({ expandido = false }: { expandido?: boolean }) {
  const { veiculo, autonomiaKm } = useVeiculo()
  if (!veiculo) return null
  const baixa = bateriaBaixa(veiculo.nivelBateriaPct)
  const Icone = baixa ? BatteryWarning : Zap
  const rotulo = `${baixa ? 'Bateria baixa. ' : ''}Bateria em ${veiculo.nivelBateriaPct}%, autonomia de cerca de ${autonomiaKm} km. Alterar veículo`

  if (expandido) {
    return (
      <Link to="/veiculo" className={`${estilos.chip} ${estilos.expandido} ${baixa ? estilos.baixa : ''}`} aria-label={rotulo}>
        <span className={estilos.linha}>
          <Icone aria-hidden size={28} className={estilos.raio} />
          <strong className={`${estilos.pct} numeros`}>{veiculo.nivelBateriaPct}%</strong>
          <span className={estilos.autonomia}>
            <small>Autonomia</small>
            <strong className="numeros">{autonomiaKm} km</strong>
          </span>
        </span>
        <span className={estilos.barra} aria-hidden>
          <span style={{ width: `${veiculo.nivelBateriaPct}%` }} />
        </span>
      </Link>
    )
  }

  return (
    <Link to="/veiculo" className={`${estilos.chip} ${baixa ? estilos.baixa : ''}`} aria-label={rotulo}>
      <Icone aria-hidden size={18} className={estilos.raio} />
      <strong className="numeros">{veiculo.nivelBateriaPct}%</strong>
      <span className={`${estilos.km} numeros`}>· {autonomiaKm} km</span>
    </Link>
  )
}
