import { useState } from 'react'
import { ui } from '../content'
import { parsePassage } from '../content/readingLink'
import { BibleReader } from '../ui/BibleReader'
import { ScreenHeader } from '../ui/Glass'
import { BackIcon, NavDiary, NavJourney, NavStudies, PlayIcon } from '../ui/icons'

const { titulo, texto, topicos } = ui.guiaVerbo
const topics = [
  { id: 'jornada', icon: NavJourney, tone: 'icon-3d-gold' },
  { id: 'passagem', icon: NavStudies, tone: 'icon-3d-petrol' },
  { id: 'ordem', icon: NavDiary, tone: 'icon-3d-olive' },
  { id: 'jesus', icon: PlayIcon, tone: 'icon-3d-ember' },
] as const
const reference = topicos.passagem.referencia
const chapters = parsePassage(reference)

interface Props {
  onJourney(): void
  onReadingOrder(): void
  onJesus(): void
}

export function GuiaVerboScreen({ onJourney, onReadingOrder, onJesus }: Props) {
  const [expanded, setExpanded] = useState<(typeof topics)[number]['id'] | null>('jornada')
  const [reading, setReading] = useState(false)
  const actions = { jornada: onJourney, passagem: () => setReading(true), ordem: onReadingOrder, jesus: onJesus }

  return (
    <section className="screen bg-paper pb-[calc(84px+env(safe-area-inset-bottom))]" data-testid="guia-verbo">
      <ScreenHeader eyebrow="Tire suas dúvidas" title={titulo} subtitle={texto} />

      <div className="mx-5 mt-2 space-y-2.5">
        {topics.map(({ id, icon: Icon, tone }) => {
          const topic = topicos[id]
          const open = expanded === id
          return (
            <section key={id} className="rounded-[20px] border border-line/70 bg-card shadow-[0_10px_30px_-20px_rgba(60,40,25,.45)]">
              <h2 className="font-sans">
                <button type="button" aria-expanded={open} aria-controls={`guia-verbo-${id}`}
                  onClick={() => setExpanded(open ? null : id)} className="kit-press-soft flex min-h-[62px] w-full items-center gap-3 px-3 py-2 text-left text-[15px] font-bold">
                  <span className={`icon-3d ${tone} grid h-9 w-9 flex-none place-items-center`} aria-hidden="true"><Icon /></span>
                  <span className="flex-1">{topic.pergunta}</span>
                  <BackIcon size={16} className={`flex-none text-gold-ink motion-safe:transition-transform motion-safe:duration-300 ${open ? 'rotate-90' : '-rotate-90'}`} />
                </button>
              </h2>
              <div id={`guia-verbo-${id}`} aria-hidden={!open}
                className={`grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-300 motion-safe:ease-in-out ${open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                <div className="min-h-0 overflow-hidden">
                  <div className="mx-3 border-t border-line px-1 pb-1 pt-2.5">
                    <p className="text-[14px] leading-relaxed text-ink-2">{topic.resposta}</p>
                    <button type="button" disabled={!open} onClick={actions[id]} className="min-h-11 text-left text-sm font-bold text-ember-ink">
                      {topic.acao} <span aria-hidden="true">›</span>
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )
        })}
      </div>

      {chapters && <BibleReader book={chapters[0].book} open={reading} onClose={() => setReading(false)} passage={{ reference, chapters }} />}
    </section>
  )
}
