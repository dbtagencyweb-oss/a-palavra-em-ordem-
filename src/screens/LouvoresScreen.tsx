// "Louvores": the song library, only for Semeadores. The list lives in content/louvores.json and the
// files in the private "louvores" bucket, which only signs links for whoever can open them.
import { useState } from 'react'
import louvores from '../../content/louvores.json'
import { useAccess } from '../access/AccessContext'
import { cloudEnabled, getSupabase } from '../lib/supabase'
import { readerAudio, useReaderAudio, type SoundtrackTrack } from '../sound/readerAudio'
import { BackIcon, LockIcon, MusicIcon, PauseIcon, PlayIcon } from '../ui/icons'
import { useToast } from '../ui/Toast'

interface Song { id: string; titulo: string; autor?: string; duracao?: string; arquivo: string }
const songs = louvores.itens as Song[]
const LINK_SECONDS = 2 * 60 * 60

async function songUrl(song: Song): Promise<string | null> {
  const sb = getSupabase()
  if (sb) {
    const { data, error } = await (await sb).storage.from('louvores').createSignedUrl(song.arquivo, LINK_SECONDS)
    return error || !data ? null : data.signedUrl
  }
  return !cloudEnabled && import.meta.env.DEV ? `/private/audio/louvores/${song.arquivo}` : null
}

export function LouvoresScreen({ onBack, onOffer }: { onBack(): void; onOffer(origem: string): void }) {
  const { podeAcessar } = useAccess()
  const { soundtrack } = useReaderAudio()
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  const allowed = podeAcessar('louvores')

  async function play(song: Song) {
    if (soundtrack.track?.id === song.id) {
      if (soundtrack.playing) readerAudio.soundtrack.pause()
      else readerAudio.soundtrack.resume()
      return
    }
    setBusy(song.id)
    const src = await songUrl(song).catch(() => null)
    setBusy(null)
    if (!src) return toast(louvores.erro)
    const track: SoundtrackTrack = { id: song.id, title: song.titulo, src, mood: 'louvor' }
    readerAudio.soundtrack.play(track, [track])
  }

  return (
    <section className="screen bg-paper pb-[calc(90px+env(safe-area-inset-bottom))]" data-testid="louvores">
      <div className="mx-auto w-full max-w-[720px] flex-none">
        <header className="flex items-center px-3 pt-3">
          <button type="button" onClick={onBack} aria-label="Voltar" className="grid h-11 w-11 place-items-center rounded-full text-ink-2"><BackIcon /></button>
        </header>
        <div className="px-5 pb-2">
          <h2 className="text-[28px] leading-tight">{louvores.titulo}</h2>
          <p className="mt-1 text-sm text-ink-2">{louvores.texto}</p>
        </div>

        {!allowed ? (
          <div className="mx-5 mt-4 rounded-card bg-ink p-5 text-paper shadow-card" data-testid="louvores-bloqueado">
            <span className="grid size-12 place-items-center rounded-full bg-gold/20 text-gold-soft"><LockIcon size={22} /></span>
            <h3 className="mt-4 text-[21px] leading-tight">{louvores.bloqueioTitulo}</h3>
            <p className="mt-1.5 text-[14.5px] leading-snug text-paper/80">{louvores.bloqueioTexto}</p>
            <button type="button" onClick={() => onOffer('louvores')} className="btn-shine mt-4 min-h-11 w-full rounded-btn px-4 text-sm font-bold">{louvores.bloqueioBotao}</button>
          </div>
        ) : songs.length === 0 ? (
          <div className="mx-5 mt-4 rounded-card border border-dashed border-line bg-card p-6 text-center" data-testid="louvores-vazio">
            <span className="mx-auto grid size-12 place-items-center rounded-full bg-paper-2 text-gold-ink"><MusicIcon size={24} /></span>
            <h3 className="mt-3 text-[19px] leading-tight">{louvores.vazioTitulo}</h3>
            <p className="mx-auto mt-1.5 max-w-[34ch] text-[14.5px] leading-snug text-ink-2">{louvores.vazioTexto}</p>
          </div>
        ) : (
          <ul className="mx-5 mt-4 divide-y divide-line overflow-hidden rounded-card bg-card shadow-card">
            {songs.map((song) => {
              const playing = soundtrack.track?.id === song.id && soundtrack.playing
              return (
                <li key={song.id}>
                  <button type="button" data-sound="none" disabled={busy !== null} aria-pressed={playing} onClick={() => void play(song)}
                    className="flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-left">
                    <span className="play-shine grid size-10 flex-none place-items-center rounded-full" aria-hidden="true">{playing ? <PauseIcon size={17} /> : <PlayIcon size={17} />}</span>
                    <span className="min-w-0 flex-1">
                      <strong className="block truncate text-[15px]">{song.titulo}</strong>
                      {song.autor && <span className="block truncate text-[12.5px] text-ink-3">{song.autor}</span>}
                    </span>
                    {song.duracao && <span className="text-[12.5px] tabular-nums text-ink-3">{song.duracao}</span>}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}