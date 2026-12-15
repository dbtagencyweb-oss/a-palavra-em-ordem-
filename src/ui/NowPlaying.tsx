import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useState } from 'react'
import { livros } from '../content'
import { readerAudio, registerBookNames, useReaderAudio } from '../sound/readerAudio'
import { BibleReader } from './BibleReader'
import { CloseIcon, MusicIcon, PauseIcon, PlayIcon } from './icons'
import './NowPlaying.css'

registerBookNames(Object.fromEntries(livros.map(({ id, nome }) => [id, nome])))

/** What keeps playing after the reader closes: the chapter narration and/or the reading soundtrack. */
export function NowPlaying({ aboveNav, belowHeader }: { aboveNav: boolean; belowHeader?: boolean }) {
  const audio = useReaderAudio()
  const reduced = !!useReducedMotion()
  const [reopen, setReopen] = useState<{ bookId: string; chapter: number } | null>(null)
  const voice = audio.narration && !audio.narration.attached ? audio.narration : null
  const music = audio.soundtrack.engaged && audio.soundtrack.track ? audio.soundtrack : null
  // The narration gets the full mini player; music alone only a micro stop button up top.
  const visible = audio.readersOpen === 0 && !!voice
  const musicOnly = audio.readersOpen === 0 && !voice && !!music
  const book = voice ? livros.find(({ id }) => id === voice.bookId) : undefined
  const reopenBook = reopen ? livros.find(({ id }) => id === reopen.bookId) : undefined
  const playing = voice ? voice.playing : !!music?.playing

  const title = voice && book ? `${book.nome} ${voice.chapter}` : music?.track?.title ?? ''
  const detail = voice
    ? [voice.verse ? `Versículo ${voice.verse}` : 'Narração da Bíblia', music?.playing ? `♪ ${music.track?.title}` : ''].filter(Boolean).join(' · ')
    : 'Trilha de leitura'

  return <>
    <AnimatePresence>
      {visible && (
        <motion.section key="now-playing" aria-label="Tocando agora" className="now-playing" data-above-nav={aboveNav || undefined}
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.97 }}
          transition={{ type: 'spring', stiffness: 420, damping: 34 }}>
          <button type="button" className="now-playing-play" aria-label={playing ? 'Pausar' : 'Continuar'}
            onClick={() => voice ? readerAudio.narration.toggle() : playing ? readerAudio.soundtrack.pause() : readerAudio.soundtrack.resume()}>
            {playing ? <PauseIcon size={16} /> : <PlayIcon size={17} className="now-playing-icon-play" />}
          </button>
          {voice && book ? (
            <button type="button" className="now-playing-copy" aria-label={`Voltar à leitura de ${title}`}
              onClick={() => setReopen({ bookId: voice.bookId, chapter: voice.chapter })}>
              <strong>{title}</strong>
              <small>{detail}</small>
            </button>
          ) : (
            <div className="now-playing-copy">
              <strong>{title}</strong>
              <small>{detail}</small>
            </div>
          )}
          <span className="now-playing-eq" data-playing={playing || undefined} aria-hidden="true"><i /><i /><i /><i /></span>
          {voice && music && (
            <button type="button" className="now-playing-icon" aria-pressed={music.playing}
              aria-label={music.playing ? 'Pausar trilha' : 'Tocar trilha'}
              onClick={() => music.playing ? readerAudio.soundtrack.pause() : readerAudio.soundtrack.resume()}>
              <MusicIcon size={16} />
            </button>
          )}
          <button type="button" className="now-playing-icon" aria-label="Parar e fechar" onClick={() => readerAudio.stopAll()}>
            <CloseIcon size={15} />
          </button>
        </motion.section>
      )}
      {musicOnly && (
        <motion.button key="now-playing-micro" type="button" className="now-playing-micro" data-below-header={belowHeader || undefined}
          aria-label={`Parar trilha de leitura: ${music?.track?.title ?? ''}`} title="Parar trilha de leitura"
          initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.6 }}
          transition={{ type: 'spring', stiffness: 520, damping: 30 }}
          onClick={() => readerAudio.soundtrack.stop()}>
          <span className="now-playing-eq" data-playing={music?.playing || undefined} aria-hidden="true"><i /><i /><i /><i /></span>
          <CloseIcon size={13} />
        </motion.button>
      )}
    </AnimatePresence>
    {reopen && reopenBook && <BibleReader book={reopenBook} initialChapter={reopen.chapter} open onClose={() => setReopen(null)} />}
  </>
}
