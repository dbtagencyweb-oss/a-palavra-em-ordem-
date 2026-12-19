import { AnimatePresence, motion } from 'framer-motion'
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { track } from '../analytics/track'
import { livros, ui } from '../content'
import type { DiaryEntry } from '../game/progress'
import { verseSpans, type VerseMark } from '../game/verseMarks'
import { useProgress } from '../store/ProgressContext'
import { useToast } from '../ui/Toast'
import { SavedBibleReadings } from '../ui/SavedBibleReadings'
import { ReadingOrder } from './ReadingOrder'
import { ScreenHeader, Segmented } from '../ui/Glass'
import { usePanelMotion } from '../ui/motion'
import './DiaryScreen.css'

const t = ui.diario
type DiaryTab = 'list' | 'new' | 'verses' | 'progress'
const labelOf = (key: string) => t.campos.find((c) => c.id === key)?.rotulo

const glyph = { width: 19, height: 19, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const
/** Each prompt gets its own tile and color; the last three share the purposes of the verse highlights. */
const prompts: Record<string, { icon: ReactNode; color: string; hint: string }> = {
  aprendi: { color: '#a06b55', hint: 'Uma ideia, uma frase, uma descoberta…', icon: <svg {...glyph}><path d='M12 6.5C10.2 5 7.6 4.5 4 4.8v13.4c3.6-.3 6.2.2 8 1.8 1.8-1.6 4.4-2.1 8-1.8V4.8c-3.6-.3-6.2.2-8 1.7z' /><path d='M12 6.5V20' /></svg> },
  versiculo: { color: '#b8892a', hint: 'Escreva a referência ou toque num destaque', icon: <svg {...glyph}><path d='M10 11H6a2 2 0 0 1 2-4M18 11h-4a2 2 0 0 1 2-4' /><path d='M6 11v4a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2v-4M14 11v4a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2v-4' /></svg> },
  duvida: { color: '#487d9b', hint: 'Uma pergunta para levar ao estudo', icon: <svg {...glyph}><path d='M9.2 9a3 3 0 1 1 4.3 2.7c-.9.4-1.5 1.2-1.5 2.1v.4' /><path d='M12 18h.01' /></svg> },
  oracao: { color: '#b0647a', hint: 'Por quem, pelo quê…', icon: <svg {...glyph}><path d='M12 3c1.8 2.6 3.5 4.6 3.5 7.1A3.5 3.5 0 0 1 12 13.6a3.5 3.5 0 0 1-3.5-3.5C8.5 7.6 10.2 5.6 12 3z' /><path d='M5 21c1.5-3 4-4.5 7-4.5s5.5 1.5 7 4.5' /></svg> },
  decisao: { color: '#6c8a44', hint: 'Um passo concreto para esta semana', icon: <svg {...glyph}><path d='M5 12.5l4.2 4.2L19 7' /></svg> },
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '')
}

const lastMarked = (mark: VerseMark) => [mark.color?.updatedAt ?? mark.note?.updatedAt ?? '', ...verseSpans(mark.spans).map(({ updatedAt }) => updatedAt)].sort().at(-1)!

export function DiaryScreen() {
  const { progress, addDiaryEntry } = useProgress()
  const toast = useToast()
  const [tab, setTab] = useState<DiaryTab>('list')
  const [draft, setDraft] = useState<Record<string, string>>({})
  const panelMotion = usePanelMotion()
  const filled = t.campos.filter((c) => draft[c.id]?.trim()).length
  const recentVerses = useMemo(() => Object.values(progress.verseMarks)
    .filter((mark) => mark.color?.value || mark.note?.value || verseSpans(mark.spans).length)
    .sort((a, b) => lastMarked(b).localeCompare(lastMarked(a)))
    .flatMap((mark) => {
      const book = livros.find(({ id }) => id === mark.bookId)
      return book ? [`${book.nome} ${mark.chapter}:${mark.verse}`] : []
    })
    .slice(0, 3), [progress.verseMarks])

  function save() {
    const fields = Object.fromEntries(
      Object.entries(draft)
        .map(([k, v]) => [k, v.trim()])
        .filter(([, v]) => v),
    )
    if (!Object.keys(fields).length) return toast('Escreva em pelo menos um campo')
    addDiaryEntry(t.etiquetaLivre, fields)
    track('diary_entry_saved', { origem: 'diario' })
    setDraft({})
    setTab('list')
    toast('Registro salvo')
  }

  return (
    <section className="screen pb-[calc(84px+env(safe-area-inset-bottom))]">
      <ScreenHeader eyebrow="Seu caderno" title={t.titulo} subtitle={t.texto} />

      <Segmented<DiaryTab> label="Seções do Diário" value={tab} onChange={setTab} className="mx-5 mb-4 mt-1"
        items={[
          { id: 'list', label: 'Registros', ariaLabel: t.abas[0] },
          { id: 'new', label: 'Escrever', ariaLabel: t.abas[1] },
          { id: 'verses', label: 'Destaques' },
          { id: 'progress', label: 'Progresso', ariaLabel: 'Meu progresso' },
        ]} />

      <AnimatePresence mode="wait" initial={false}>
      <motion.div key={tab} {...panelMotion}>
      {tab === 'list' ? (
        progress.diary.length === 0 ? (
          <div className="kit-empty">
            <img className="kit-empty-brand" src="/media/ui/logo-cobre-160.png" alt="" width={68} height={67} loading="lazy" />
            <strong>Seu diário começa aqui</strong>
            <p>{t.vazio}</p>
            <button type="button" className="btn mt-3 !min-h-12 !w-auto !px-6 !py-3" onClick={() => setTab('new')}>Escrever um registro</button>
          </div>
        ) : (
          <ul className="pb-6">
            {progress.diary.map((e) => (
              <Entry key={e.id} entry={e} />
            ))}
          </ul>
        )
      ) : tab === 'progress' ? <ReadingOrder progressOnly /> : tab === 'verses' ? (
        <div className="px-5" role="tabpanel" aria-label="Destaques e notas da Bíblia"><SavedBibleReadings backLabel="Voltar ao Diário" /></div>
      ) : (
        <form
          className="diary-write pb-6"
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <header className="diary-write-head">
            <div>
              <p>Registro de hoje</p>
              <strong>{new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</strong>
            </div>
            <span className="diary-write-count" aria-live="polite">
              <span className="sr-only">Respondidas: </span>{filled} de {t.campos.length}
            </span>
          </header>
          {t.campos.map((c) => {
            const prompt = prompts[c.id] ?? prompts.aprendi
            const value = draft[c.id] ?? ''
            return (
              <div key={c.id} className="diary-prompt" data-filled={value.trim() ? true : undefined} style={{ '--prompt': prompt.color } as CSSProperties}>
                <label htmlFor={`f-${c.id}`} className="diary-prompt-label">
                  <span className="diary-prompt-tile" aria-hidden="true">{prompt.icon}</span>
                  {c.pergunta}
                </label>
                <textarea
                  id={`f-${c.id}`}
                  value={value}
                  placeholder={prompt.hint}
                  onChange={(e) => setDraft({ ...draft, [c.id]: e.target.value })}
                />
                {c.id === 'versiculo' && recentVerses.length > 0 && (
                  <div className="diary-prompt-chips" role="group" aria-label="Escolher dos seus destaques">
                    {recentVerses.map((label) => (
                      <button type="button" key={label} aria-pressed={value.includes(label)}
                        onClick={() => setDraft({ ...draft, versiculo: value.includes(label) ? value : `${value.trim() ? `${value.trim()}\n` : ''}${label}` })}>
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
          <div className="px-5 pt-1">
            <button type="submit" className="btn btn-olive">
              {t.botao}
            </button>
          </div>
        </form>
      )}
      </motion.div>
      </AnimatePresence>
    </section>
  )
}

function Entry({ entry }: { entry: DiaryEntry }) {
  const isReflection = 'pergunta' in entry.fields
  return (
    <li className="mx-5 mb-2.5 rounded-[20px] border border-line/70 bg-card p-4 shadow-[0_10px_30px_-20px_rgba(60,40,25,.4)]">
      <div className="mb-2 flex justify-between text-[11.5px] font-bold uppercase tracking-[0.06em] text-ink-3">
        <span className="text-gold-ink">{entry.tag}</span>
        <span>{formatDate(entry.createdAt)}</span>
      </div>
      {isReflection ? (
        <p className="font-serif text-[16.5px] leading-normal">
          <i className="block font-sans text-xs font-bold not-italic text-ink-3">{entry.fields.pergunta}</i>
          {entry.fields.resposta}
        </p>
      ) : (
        Object.entries(entry.fields).map(([k, v]) => (
          <p key={k} className="diary-entry-field font-serif text-[16.5px] leading-normal [&+p]:mt-2.5"
            style={prompts[k] ? { '--prompt': prompts[k].color } as CSSProperties : undefined}>
            <i className="diary-entry-label font-sans text-xs font-bold not-italic text-ink-3">
              {prompts[k] && <span className="diary-entry-dot" aria-hidden="true">{prompts[k].icon}</span>}
              {labelOf(k) ?? k}
            </i>
            {v}
          </p>
        ))
      )}
    </li>
  )
}
