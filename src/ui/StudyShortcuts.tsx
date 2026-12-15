import { TOTAL_DAYS } from '../content'
import { useProgress } from '../store/ProgressContext'
import { BookmarkBookAnim, BookOpenAnim, SparkleAnim } from './AnimatedIcons'
import { MedalButton } from './MedalButton'

interface Props {
  onCollection(): void
  onBiblia(): void
  onStudies(): void
  /** On the Estudos page only the symbol collection is listed: the library and studies have their own sections there. */
  guide?: boolean
}

export function StudyShortcuts({ onCollection, onBiblia, onStudies, guide }: Props) {
  const { progress } = useProgress()
  const collection = {
    title: 'Coleção de símbolos', text: `${progress.symbols.length} de ${TOTAL_DAYS} desbloqueados`,
    icon: <SparkleAnim />, tone: 'bordeaux' as const, image: '/media/img/simbolo-estrelas.webp', imagePosition: '64% 50%', badge: `${progress.symbols.length}/${TOTAL_DAYS}`, onClick: onCollection,
  }
  const medals = guide ? [collection] : [
    collection,
    { title: 'Biblioteca da Bíblia', text: '66 livros, mapa e plano cronológico', icon: <BookOpenAnim />, tone: 'night' as const, image: '/media/img/mapa-d1-540.webp', imagePosition: '50% 32%', badge: '66', onClick: onBiblia, testId: 'abrir-biblia-em-ordem' },
    { title: 'Estudos por livro', text: 'Romanos, Salmos e Apocalipse', icon: <BookmarkBookAnim />, tone: 'olive' as const, image: '/media/img/d7-paulo-540.webp', imagePosition: '50% 42%', onClick: onStudies, testId: 'abrir-loja-estudos' },
  ]
  return (
    <ul className={guide ? 'studies-shortcuts mx-5 mb-3' : 'mx-5 mb-3 space-y-3.5'}>
      {medals.map(({ testId, ...medal }: typeof medals[number] & { testId?: string }) => (
        <li key={medal.title}>
          <MedalButton data-testid={testId} {...medal} />
        </li>
      ))}
    </ul>
  )
}
