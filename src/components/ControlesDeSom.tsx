import { Bell, BellOff, Volume2, VolumeX } from 'lucide-react'
import { alterarPreferenciasSom, usePreferenciasSom } from '../features/voz/preferenciasSom'
import { pararDeFalar } from '../features/voz/fala'
import estilos from './ControlesDeSom.module.css'

/**
 * Som e notificações do painel do carro, no canto superior direito do mapa.
 * O som também vale para a voz do assistente.
 * Silenciar não esconde avisos: bateria muito baixa e falhas continuam na tela.
 */
export function ControlesDeSom() {
  const estado = usePreferenciasSom()

  return (
    <div className={estilos.grupo} role="group" aria-label="Som e notificações">
      <button
        type="button"
        className={`${estilos.botao} ${estado.som ? '' : estilos.desligado}`}
        aria-pressed={!estado.som}
        aria-label={estado.som ? 'Silenciar som' : 'Ligar som'}
        onClick={() => {
          if (estado.som) pararDeFalar()
          alterarPreferenciasSom({ som: !estado.som })
        }}
      >
        {estado.som ? <Volume2 aria-hidden size={28} /> : <VolumeX aria-hidden size={28} />}
      </button>
      <button
        type="button"
        className={`${estilos.botao} ${estado.notificacoes ? '' : estilos.desligado}`}
        aria-pressed={!estado.notificacoes}
        aria-label={estado.notificacoes ? 'Silenciar notificações' : 'Ligar notificações'}
        onClick={() => alterarPreferenciasSom({ notificacoes: !estado.notificacoes })}
      >
        {estado.notificacoes ? <Bell aria-hidden size={28} /> : <BellOff aria-hidden size={28} />}
      </button>
    </div>
  )
}
