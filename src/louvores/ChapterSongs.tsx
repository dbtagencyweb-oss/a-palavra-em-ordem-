// In the Bible reader: the library's songs that draw on the chapter being read (Semeadores only).
import { useAccess } from '../access/AccessContext'
import { songPlayer, useSongPlayer } from '../sound/songPlayer'
import { MusicIcon, PauseIcon } from '../ui/icons'
import { canPlay } from './access'
import { tracksForChapter } from './catalog'

export function ChapterSongs({ bookId, chapter }: { bookId: string; chapter: number }) {
  const { podeAcessar } = useAccess()
  const player = useSongPlayer()
  const sower = podeAcessar('louvores')
  const songs = tracksForChapter(bookId, chapter).filter((track) => canPlay(track, sower))
  if (!songs.length) return null
  return (
    <div className="reader-songs" aria-label="Louvores deste capítulo">
      {songs.map((track) => {
        const playing = player.playing && player.trackId === track.id
        return (
          <button key={track.id} type="button" data-sound="none" className="reader-song-chip" aria-pressed={playing}
            onClick={() => player.trackId === track.id ? songPlayer.toggle() : songPlayer.playList(songs.map(({ id }) => id), track.id)}>
            {playing ? <PauseIcon size={14} /> : <MusicIcon size={15} />}
            <span>{playing ? 'Pausar' : 'Ouvir o louvor'} <strong>{track.titulo}</strong></span>
          </button>
        )
      })}
    </div>
  )
}
