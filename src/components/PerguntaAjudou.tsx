import { useId, useState } from 'react'
import { CheckCircle2, ThumbsDown, ThumbsUp } from 'lucide-react'
import { Botao } from './Botao'
import estilos from './PerguntaAjudou.module.css'

/**
 * US39: "A recomendação ajudou?". Dois botões grandes e uma saída ("Agora não"):
 * um toque só, sem digitar. Depois da resposta, agradece e segue.
 */
export function PerguntaAjudou({
  aoResponder,
  textoPular = 'Agora não',
}: {
  /** true: ajudou; false: não ajudou; null: pulou. */
  aoResponder(ajudou: boolean | null): void
  textoPular?: string
}) {
  const id = useId()
  const [respondido, setRespondido] = useState(false)

  if (respondido) {
    return (
      <p className={estilos.obrigado} role="status">
        <CheckCircle2 aria-hidden size={22} />
        Obrigado! Isso ajuda a melhorar as recomendações.
      </p>
    )
  }

  const responder = (ajudou: boolean) => {
    setRespondido(true)
    aoResponder(ajudou)
  }
  return (
    <section className={estilos.pergunta} aria-labelledby={id}>
      <h2 id={id} className={estilos.titulo}>
        A recomendação ajudou?
      </h2>
      <div className={estilos.botoes}>
        <Botao variante="secundario" icone={<ThumbsUp aria-hidden size={22} />} onClick={() => responder(true)}>
          Sim
        </Botao>
        <Botao variante="secundario" icone={<ThumbsDown aria-hidden size={22} />} onClick={() => responder(false)}>
          Não
        </Botao>
      </div>
      <Botao variante="texto" tamanho="parado" onClick={() => aoResponder(null)}>
        {textoPular}
      </Botao>
    </section>
  )
}
