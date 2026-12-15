import { useState } from 'react'
import rawVerseCounts from '../../content/bible-verse-counts.json'
import { livros } from '../content'
import { readingChapters } from '../content/readingOrder'
import { BLOCK_COLORS } from '../media/Bookshelf'
import { Segmented } from '../ui/Glass'

type ReadingChapter = (typeof readingChapters)[number]
const verseCounts: Record<string, number[]> = rawVerseCounts
const totalVerses = Object.values(verseCounts).flat().reduce((total, count) => total + count, 0)
const numberFormat = new Intl.NumberFormat('pt-BR')

const canonicalBooks = [...livros].sort((a, b) => a.ordem - b.ordem).map((book) => ({
  book,
  chapters: readingChapters.filter((chapter) => chapter.book.id === book.id).sort((a, b) => a.chapter - b.chapter),
}))

export function BibleBookProgress({ read, onSelect, initiallyOpen }: { read: ReadonlySet<string>; onSelect(chapter: ReadingChapter): void; initiallyOpen?: boolean }) {
  const [metric, setMetric] = useState<'chapters' | 'verses'>('chapters')
  const readVerses = readingChapters.reduce((total, { id, book, chapter }) => (
    read.has(id) ? total + verseCounts[book.id][chapter - 1] : total
  ), 0)
  return (
    <details open={initiallyOpen} className="mt-4 rounded-[20px] border border-line/70 bg-card shadow-[0_10px_30px_-20px_rgba(60,40,25,.4)]">
      <summary className="min-h-12 cursor-pointer px-4 py-3 font-semibold">Progresso por livro</summary>
      <div className="px-3 pb-3">
        <div className="mx-2 mb-2 rounded-btn bg-paper-2 p-3">
          <p className="text-sm font-semibold text-ink">{numberFormat.format(readVerses)} de {numberFormat.format(totalVerses)} versículos</p>
          <p className="text-xs text-ink-2">Versículos dos capítulos registrados como lidos na Bíblia Livre.</p>
        </div>
        <Segmented<'chapters' | 'verses'> kind="radio" label="Medir progresso por" value={metric} onChange={setMetric} className="mx-2 mb-2"
          items={[{ id: 'chapters', label: 'Capítulos' }, { id: 'verses', label: 'Versículos' }]} />
        {(['AT', 'NT'] as const).map((testament) => (
          <section key={testament} className="mb-3 last:mb-0">
            <h3 className="eyebrow px-2 py-2">{testament === 'AT' ? 'Antigo Testamento' : 'Novo Testamento'}</h3>
            <ul className="divide-y divide-line/60">
              {canonicalBooks.filter(({ book }) => book.testamento === testament).map(({ book, chapters }) => {
                const completed = chapters.filter(({ id }) => read.has(id))
                const counts = verseCounts[book.id]
                const done = metric === 'chapters' ? completed.length : completed.reduce((sum, { chapter }) => sum + counts[chapter - 1], 0)
                const total = metric === 'chapters' ? book.capitulos : counts.reduce((sum, count) => sum + count, 0)
                const unit = metric === 'chapters' ? 'capítulos' : 'versículos'
                const fraction = done / total
                const percent = Math.floor(fraction * 100)
                const next = chapters.find(({ id }) => !read.has(id)) ?? chapters[0]
                const color = BLOCK_COLORS[book.bloco] ?? '#854a31'
                return (
                  <li key={book.id}>
                    <button type="button" aria-label={`${book.nome}, ${done} de ${total} ${unit} lidos, ${percent}%`}
                      onClick={() => onSelect(next)} disabled={!next}
                      className="grid min-h-11 w-full grid-cols-[minmax(5.75rem,1fr)_minmax(0,1.35fr)_2.4rem] items-center gap-2 rounded-lg px-2 text-left hover:bg-paper-2">
                      <span className="text-xs font-semibold">{book.nome}
                        {metric === 'verses' && <span className="mt-0.5 block text-[11px] font-normal text-ink-2">{numberFormat.format(done)} / {numberFormat.format(total)}</span>}
                      </span>
                      <span aria-hidden="true" className="block h-[5px] overflow-hidden rounded-full" style={{ backgroundColor: `color-mix(in srgb, ${color} 22%, transparent)` }}>
                        <span className="block h-full rounded-full motion-safe:transition-[width] motion-safe:duration-500" style={{ width: `${fraction * 100}%`, backgroundColor: color }} />
                      </span>
                      <span className="text-right text-xs font-semibold tabular-nums text-ink-2">{percent}%</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </details>
  )
}
