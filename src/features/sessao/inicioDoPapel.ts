import type { Papel } from '../../services/contratos'

/** Primeira tela do painel de cada papel de gestão. */
export const INICIO_DO_PAPEL: Record<Exclude<Papel, 'MOTORISTA'>, string> = {
  ADMINISTRADOR: '/painel/fila',
  OPERADOR: '/painel/metricas',
  EQUIPE: '/painel/solicitacoes',
}
