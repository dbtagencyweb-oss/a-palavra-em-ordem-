// "Louvores": the authored music library (albums, genres, every track, favorites, playlists and search).
// Public metadata lives in content/louvores.json; audio and lyrics in the private "louvores" bucket,
// whose storage policies only sign them for whoever may open them (see src/louvores/access.ts).
// Visitors without the Semeador access can browse the catalog; playing opens the offer.
import { useEffect, useId, useMemo, useState, type ReactNode } from 'react'
import { useAccess } from '../access/AccessContext'
import { canPlay, loadLyrics, type Lyrics } from '../louvores/access'
import {
  albumById, albumCover, albums, albumTracks, formatDuration, genreById, genres, genreTracks, searchTracks, texts,
  trackById, trackCover, trackPassages, tracks, usedAlbums, usedGenres, type Track,
} from '../louvores/catalog'
import { Cover } from '../louvores/Cover'
import { addToPlaylist, createPlaylist, deletePlaylist, favoriteIds, isFavorite, newPlaylistId, playlists, removeFromPlaylist, renamePlaylist, toggleFavorite } from '../louvores/library'
import { songPlayer, useSongPlayer } from '../sound/songPlayer'
import { useProgress } from '../store/ProgressContext'
import { BibleReader } from '../ui/BibleReader'
import { BackIcon, CloseIcon, HeartIcon, LockIcon, MoreIcon, MusicIcon, PauseIcon, PlayIcon, PlusIcon, SearchIcon, ShuffleIcon, TrashIcon } from '../ui/icons'
import { Sheet } from '../ui/Sheet'
import { useToast } from '../ui/Toast'
import '../louvores/louvores.css'

type Tab = 'inicio' | 'faixas' | 'favoritas' | 'playlists'
type View = { kind: 'home' } | { kind: 'album'; id: string } | { kind: 'genre'; id: string } | { kind: 'track'; id: string } | { kind: 'playlist'; id: string }
type Reading = { reference: string; chapters: ReturnType<typeof trackPassages>[number]['chapters'] }

const dev = import.meta.env.DEV
const TABS: { id: Tab; label: string }[] = [
  { id: 'inicio', label: 'Início' }, { id: 'faixas', label: 'Faixas' }, { id: 'favoritas', label: 'Favoritas' }, { id: 'playlists', label: 'Playlists' },
]

export function LouvoresScreen({ onBack, onOffer, initialTrack }: { onBack(): void; onOffer(origem: string): void; initialTrack?: string }) {
  const { podeAcessar } = useAccess()
  const sower = podeAcessar('louvores')
  const { progress, update } = useProgress()
  const player = useSongPlayer()
  const toast = useToast()
  const [tab, setTab] = useState<Tab>('inicio')
  const [stack, setStack] = useState<View[]>(() => initialTrack && trackById(initialTrack) ? [{ kind: 'home' }, { kind: 'track', id: initialTrack }] : [{ kind: 'home' }])
  const [query, setQuery] = useState('')
  const [menu, setMenu] = useState<{ track: Track; playlist?: string } | null>(null)
  const [picker, setPicker] = useState<string | null>(null)
  const [reading, setReading] = useState<Reading | null>(null)
  const view = stack[stack.length - 1]
  const results = useMemo(() => searchTracks(query), [query])
  const shownAlbums = dev ? albums : usedAlbums()
  const shownGenres = dev ? genres : usedGenres()

  const open = (next: View) => { setStack((current) => [...current, next]); document.querySelector('.screen')?.scrollTo({ top: 0 }) }
  const back = () => stack.length > 1 ? setStack((current) => current.slice(0, -1)) : onBack()

  function play(list: Track[], start: Track, options?: { shuffle?: boolean }) {
    if (!canPlay(start, sower)) return onOffer('louvores')
    if (player.trackId === start.id && !options) return songPlayer.toggle()
    const playable = list.filter((track) => canPlay(track, sower)).map(({ id }) => id)
    songPlayer.playList(playable, start.id, options)
  }
  function playAll(list: Track[], shuffle = false) {
    const playable = list.filter((track) => canPlay(track, sower))
    if (!playable.length) return list.length ? onOffer('louvores') : undefined
    const start = shuffle ? playable[Math.floor(Math.random() * playable.length)] : playable[0]
    songPlayer.playList(playable.map(({ id }) => id), start.id, { shuffle })
  }

  const rowProps = (list: Track[], playlist?: string) => ({
    list, sower, playingId: player.playing ? player.trackId : null, currentId: player.trackId,
    onPlay: (track: Track) => play(list, track),
    onOpen: (track: Track) => open({ kind: 'track', id: track.id }),
    onMore: (track: Track) => setMenu({ track, playlist }),
  })

  const favorites = favoriteIds(progress).map((id) => trackById(id)).filter((track): track is Track => !!track)
  const myLists = playlists(progress)

  let body: ReactNode
  if (view.kind === 'album') {
    const album = albumById(view.id)
    const list = albumTracks(view.id)
    body = album && (
      <Collection title={album.titulo} kicker="Álbum" detail={album.descricao ?? undefined} cover={<Cover cover={albumCover(album)} id={album.id} size="full" eager />}
        list={list} onPlayAll={(shuffle) => playAll(list, shuffle)} sower={sower}>
        {list.length ? <TrackList {...rowProps(list)} numbered /> : <Soon text="As faixas deste álbum chegam em breve." />}
      </Collection>
    )
  } else if (view.kind === 'genre') {
    const genre = genreById(view.id)
    const list = genreTracks(view.id)
    body = genre && (
      <Collection title={genre.nome} kicker="Gênero" list={list} onPlayAll={(shuffle) => playAll(list, shuffle)} sower={sower}
        cover={<span className="lv-cover lv-genre-art" aria-hidden="true"><MusicIcon size={44} /></span>}>
        {list.length ? <TrackList {...rowProps(list)} /> : <Soon text="As canções deste gênero chegam em breve." />}
      </Collection>
    )
  } else if (view.kind === 'playlist') {
    const playlist = myLists.find(({ id }) => id === view.id)
    const list = (playlist?.faixas ?? []).map((id) => trackById(id)).filter((track): track is Track => !!track)
    body = playlist ? (
      <Collection title={playlist.nome} kicker="Sua playlist" list={list} onPlayAll={(shuffle) => playAll(list, shuffle)} sower={sower}
        cover={<span className="lv-cover lv-genre-art" aria-hidden="true"><HeartIcon size={40} /></span>}
        actions={<PlaylistActions name={playlist.nome}
          onRename={(name) => update(renamePlaylist(playlist.id, name))}
          onDelete={() => { update(deletePlaylist(playlist.id)); back() }} />}>
        {list.length ? <TrackList {...rowProps(list, playlist.id)} /> : <Soon text="Toque em ⋯ ao lado de uma canção para trazê-la para cá." />}
      </Collection>
    ) : <Soon text="Esta playlist foi apagada." />
  } else if (view.kind === 'track') {
    const track = trackById(view.id)
    body = track && (
      <TrackPage track={track} sower={sower} favorite={isFavorite(progress, track.id)}
        playing={player.playing && player.trackId === track.id}
        onPlay={() => play(albumTracks(track.album ?? '').length ? albumTracks(track.album ?? '') : [track], track)}
        onFavorite={() => update(toggleFavorite(track.id))}
        onAdd={() => setPicker(track.id)}
        onAlbum={track.album ? () => open({ kind: 'album', id: track.album! }) : undefined}
        onRead={setReading} onOffer={() => onOffer('louvores')} />
    )
  } else if (query.trim()) {
    body = (
      <section className="lv-section" aria-live="polite">
        <h3 className="lv-h3">{results.length ? `${results.length} ${results.length === 1 ? 'canção' : 'canções'}` : 'Nada encontrado'}</h3>
        {results.length ? <TrackList {...rowProps(results)} /> : <p className="lv-muted">Tente outro título, um gênero ou uma passagem, como “Salmos 23”.</p>}
      </section>
    )
  } else if (tab === 'inicio') {
    const featured = shownAlbums.filter(({ destaque }) => destaque)
    const others = shownAlbums.filter(({ destaque }) => !destaque)
    body = <>
      {!sower && <Locked onOffer={() => onOffer('louvores')} />}
      {featured.length > 0 && (
        <section className="lv-section">
          <h3 className="lv-h3">Em destaque</h3>
          <div className="lv-featured" role="list">
            {featured.map((album) => (
              <button key={album.id} type="button" role="listitem" className="lv-feature" onClick={() => open({ kind: 'album', id: album.id })}>
                <Cover cover={albumCover(album)} id={album.id} size="full" eager />
                <strong>{album.titulo}</strong>
                <small>{countLabel(albumTracks(album.id).length)}</small>
              </button>
            ))}
          </div>
        </section>
      )}
      {shownGenres.length > 0 && (
        <section className="lv-section">
          <h3 className="lv-h3">Gêneros</h3>
          <div className="lv-chips">
            {shownGenres.map((genre) => <button key={genre.id} type="button" className="lv-chip" onClick={() => open({ kind: 'genre', id: genre.id })}>{genre.nome}</button>)}
          </div>
        </section>
      )}
      {others.length > 0 && (
        <section className="lv-section">
          <h3 className="lv-h3">Álbuns</h3>
          <div className="lv-grid">
            {others.map((album) => (
              <button key={album.id} type="button" className="lv-tile" onClick={() => open({ kind: 'album', id: album.id })}>
                <Cover cover={albumCover(album)} id={album.id} />
                <strong>{album.titulo}</strong>
                <small>{countLabel(albumTracks(album.id).length)}</small>
              </button>
            ))}
          </div>
        </section>
      )}
      <section className="lv-section">
        <h3 className="lv-h3">Todas as canções</h3>
        {tracks.length ? <TrackList {...rowProps(tracks)} /> : <Empty />}
      </section>
    </>
  } else if (tab === 'faixas') {
    body = (
      <section className="lv-section">
        {tracks.length ? <>
          <PlayBar onPlayAll={(shuffle) => playAll(tracks, shuffle)} locked={!sower} />
          <TrackList {...rowProps(tracks)} />
        </> : <Empty />}
      </section>
    )
  } else if (tab === 'favoritas') {
    body = (
      <section className="lv-section">
        {favorites.length ? <>
          <PlayBar onPlayAll={(shuffle) => playAll(favorites, shuffle)} locked={!sower} />
          <TrackList {...rowProps(favorites)} />
        </> : <Soon text="Toque no coração de uma canção para guardá-la aqui." icon={<HeartIcon size={24} />} />}
      </section>
    )
  } else {
    body = (
      <section className="lv-section">
        <NewPlaylist onCreate={(name) => { const id = newPlaylistId(); update(createPlaylist(id, name)); open({ kind: 'playlist', id }) }} />
        {myLists.length ? (
          <ul className="lv-lists">
            {myLists.map((list) => {
              const first = trackById(list.faixas[0])
              return (
                <li key={list.id}>
                  <button type="button" className="lv-row" onClick={() => open({ kind: 'playlist', id: list.id })}>
                    {first ? <Cover cover={trackCover(first)} id={first.id} className="lv-row-cover" /> : <span className="lv-cover lv-genre-art lv-row-cover" aria-hidden="true"><HeartIcon size={20} /></span>}
                    <span className="lv-row-copy"><strong>{list.nome}</strong><small>{countLabel(list.faixas.length)}</small></span>
                  </button>
                </li>
              )
            })}
          </ul>
        ) : <p className="lv-muted mt-3">Monte playlists para a manhã, a oração ou o caminho do trabalho.</p>}
      </section>
    )
  }

  return (
    <section className="screen lv-screen" data-testid="louvores" data-player={player.engaged || undefined}>
      <div className="lv-wrap">
        <header className="lv-top">
          <button type="button" onClick={back} aria-label="Voltar" className="lv-icon-btn"><BackIcon /></button>
          {view.kind === 'home' && <span className="lv-top-eyebrow">Acesso Semeador</span>}
        </header>
        {view.kind === 'home' && <>
          <div className="lv-hero">
            <h2 className="lv-title">{texts.titulo}</h2>
            <p className="lv-muted">{texts.texto}</p>
          </div>
          <label className="lv-search">
            <SearchIcon size={18} />
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} enterKeyHint="search"
              placeholder="Título, gênero ou passagem" aria-label="Buscar por título, gênero ou passagem bíblica" />
            {query && <button type="button" aria-label="Limpar busca" className="lv-icon-btn lv-search-clear" onClick={() => setQuery('')}><CloseIcon size={16} /></button>}
          </label>
          {!query.trim() && (
            <div role="tablist" aria-label="Seções dos louvores" className="lv-tabs">
              {TABS.map((item) => (
                <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} className="lv-tab" onClick={() => setTab(item.id)}>{item.label}</button>
              ))}
            </div>
          )}
        </>}
        {body}
      </div>

      <TrackMenu target={menu} favorite={!!menu && isFavorite(progress, menu.track.id)} onClose={() => setMenu(null)}
        onFavorite={(track) => update(toggleFavorite(track.id))}
        onAdd={(track) => { setMenu(null); setPicker(track.id) }}
        onOpen={(track) => { setMenu(null); open({ kind: 'track', id: track.id }) }}
        onAlbum={(track) => { setMenu(null); if (track.album) open({ kind: 'album', id: track.album }) }}
        onRemove={(track, playlist) => { setMenu(null); update(removeFromPlaylist(playlist, track.id)) }} />
      <PlaylistPicker trackId={picker} lists={myLists} onClose={() => setPicker(null)}
        onPick={(id) => { update(addToPlaylist(id, picker!)); toast('Adicionada à playlist'); setPicker(null) }}
        onCreate={(name) => { update(createPlaylist(newPlaylistId(), name, picker!)); toast('Playlist criada'); setPicker(null) }} />
      {reading && (
        <BibleReader book={reading.chapters[0].book} initialChapter={reading.chapters[0].chapter} open passage={reading}
          passageBackLabel="Voltar ao louvor" onClose={() => setReading(null)} />
      )}
    </section>
  )
}

const countLabel = (count: number) => count ? `${count} ${count === 1 ? 'canção' : 'canções'}` : 'Em breve'

function Empty() {
  return (
    <div className="lv-empty" data-testid="louvores-vazio">
      <span className="lv-empty-icon"><MusicIcon size={24} /></span>
      <h3>{texts.vazioTitulo}</h3>
      <p className="lv-muted">{texts.vazioTexto}</p>
    </div>
  )
}

function Soon({ text, icon }: { text: string; icon?: ReactNode }) {
  return <div className="lv-empty">{icon && <span className="lv-empty-icon">{icon}</span>}<p className="lv-muted">{text}</p></div>
}

function Locked({ onOffer }: { onOffer(): void }) {
  return (
    <div className="lv-locked" data-testid="louvores-bloqueado">
      <span className="lv-empty-icon"><LockIcon size={20} /></span>
      <div>
        <h3>{texts.bloqueioTitulo}</h3>
        <p className="lv-muted">{texts.bloqueioTexto}</p>
      </div>
      <button type="button" onClick={onOffer} className="btn-shine min-h-11 rounded-btn px-4 text-sm font-bold">{texts.bloqueioBotao}</button>
    </div>
  )
}

function PlayBar({ onPlayAll, locked }: { onPlayAll(shuffle: boolean): void; locked: boolean }) {
  return (
    <div className="lv-playbar">
      <button type="button" data-sound="none" className="lv-play-big" onClick={() => onPlayAll(false)}>
        {locked ? <LockIcon size={18} /> : <PlayIcon size={18} />} Tocar
      </button>
      <button type="button" data-sound="none" className="lv-pill-btn" onClick={() => onPlayAll(true)}><ShuffleIcon size={18} /> Aleatório</button>
    </div>
  )
}

function Collection({ title, kicker, detail, cover, list, onPlayAll, sower, actions, children }: {
  title: string; kicker: string; detail?: string; cover: ReactNode; list: Track[]; onPlayAll(shuffle: boolean): void; sower: boolean; actions?: ReactNode; children: ReactNode
}) {
  const total = list.reduce((sum, track) => sum + (track.duracao ?? 0), 0)
  return (
    <section className="lv-collection">
      <div className="lv-collection-head">
        {cover}
        <div className="lv-collection-copy">
          <p className="lv-kicker">{kicker}</p>
          <h2 className="lv-title">{title}</h2>
          {detail && <p className="lv-muted">{detail}</p>}
          <p className="lv-meta">{countLabel(list.length)}{total ? ` · ${Math.round(total / 60)} min` : ''}</p>
          {actions}
        </div>
      </div>
      {list.length > 0 && <PlayBar onPlayAll={onPlayAll} locked={!sower} />}
      {children}
    </section>
  )
}

function TrackList({ list, sower, playingId, currentId, onPlay, onOpen, onMore, numbered }: {
  list: Track[]; sower: boolean; playingId: string | null; currentId: string | null; numbered?: boolean
  onPlay(track: Track): void; onOpen(track: Track): void; onMore(track: Track): void
}) {
  return (
    <ul className="lv-tracks">
      {list.map((track, index) => {
        const playing = playingId === track.id
        const locked = !canPlay(track, sower)
        return (
          <li key={track.id} className="lv-track" data-current={currentId === track.id || undefined}>
            <button type="button" data-sound="none" className="lv-track-play" aria-pressed={playing} data-locked={locked || undefined}
              aria-label={locked ? `${track.titulo}: exclusiva para Semeadores` : `${playing ? 'Pausar' : 'Tocar'} ${track.titulo}`}
              onClick={() => onPlay(track)}>
              <Cover cover={trackCover(track)} id={track.id} className="lv-row-cover" />
              <span className="lv-track-state" aria-hidden="true">
                {locked ? <LockIcon size={15} /> : playing ? <span className="now-playing-eq" data-playing><i /><i /><i /><i /></span> : numbered ? <b>{index + 1}</b> : <PlayIcon size={15} />}
              </span>
            </button>
            <button type="button" className="lv-row-copy" onClick={() => onOpen(track)}>
              <strong>{track.titulo}</strong>
              <small>{track.status !== 'publicado' && <em className="lv-draft">{track.status === 'rascunho' ? 'Rascunho' : 'Em revisão'}</em>}{[genreById(track.genero)?.nome, track.referencias[0]].filter(Boolean).join(' · ') || albumById(track.album)?.titulo || 'Louvor'}</small>
            </button>
            {track.duracao ? <span className="lv-duration">{formatDuration(track.duracao)}</span> : null}
            <button type="button" className="lv-icon-btn" aria-label={`Mais opções: ${track.titulo}`} onClick={() => onMore(track)}><MoreIcon /></button>
          </li>
        )
      })}
    </ul>
  )
}

function TrackPage({ track, sower, favorite, playing, onPlay, onFavorite, onAdd, onAlbum, onRead, onOffer }: {
  track: Track; sower: boolean; favorite: boolean; playing: boolean
  onPlay(): void; onFavorite(): void; onAdd(): void; onAlbum?: () => void; onRead(reading: Reading): void; onOffer(): void
}) {
  const album = albumById(track.album)
  const genre = genreById(track.genero)
  const passages = trackPassages(track)
  const allowed = canPlay(track, sower)
  const [lyrics, setLyrics] = useState<Lyrics | null | 'loading'>(allowed && track.letra ? 'loading' : null)
  useEffect(() => {
    if (!allowed || !track.letra) return setLyrics(null)
    let live = true
    setLyrics('loading')
    void loadLyrics(track).then((value) => { if (live) setLyrics(value) })
    return () => { live = false }
  }, [track, allowed])

  return (
    <article className="lv-song">
      <div className="lv-song-head">
        <Cover cover={trackCover(track)} id={track.id} size="full" eager className="lv-song-cover" />
        <div className="lv-collection-copy">
          <p className="lv-kicker">{genre?.nome ?? 'Louvor'}{track.status !== 'publicado' && <em className="lv-draft">{track.status === 'rascunho' ? 'Rascunho' : 'Em revisão'}</em>}</p>
          <h2 className="lv-title">{track.titulo}</h2>
          <p className="lv-meta">
            {album ? <button type="button" className="lv-link" onClick={onAlbum}>{album.titulo}</button> : 'Single'}
            {track.duracao ? ` · ${formatDuration(track.duracao)}` : ''}
          </p>
          <div className="lv-playbar">
            <button type="button" data-sound="none" className="lv-play-big" onClick={onPlay}>
              {!allowed ? <><LockIcon size={18} /> Ouvir</> : playing ? <><PauseIcon size={18} /> Pausar</> : <><PlayIcon size={18} /> Ouvir</>}
            </button>
            <button type="button" className="lv-round-btn" aria-pressed={favorite} aria-label={favorite ? 'Tirar das favoritas' : 'Guardar nas favoritas'} onClick={onFavorite}>
              <HeartIcon size={20} filled={favorite} />
            </button>
            <button type="button" className="lv-round-btn" aria-label="Adicionar a uma playlist" onClick={onAdd}><PlusIcon size={20} /></button>
          </div>
        </div>
      </div>

      {passages.length > 0 && (
        <section className="lv-section">
          <h3 className="lv-h3">Contexto bíblico</h3>
          <div className="lv-chips">
            {passages.map((passage) => (
              <button key={passage.reference} type="button" className="lv-chip lv-chip-ref" onClick={() => onRead(passage)}>{passage.reference}</button>
            ))}
          </div>
        </section>
      )}
      {track.devocional && (
        <section className="lv-section">
          <h3 className="lv-h3">Para meditar</h3>
          <p className="lv-devotional">{track.devocional}</p>
        </section>
      )}
      <section className="lv-section">
        <h3 className="lv-h3">Letra</h3>
        {!allowed ? (
          <button type="button" className="lv-locked-line" onClick={onOffer}><LockIcon size={16} /> A letra completa faz parte do Acesso Semeador.</button>
        ) : lyrics === 'loading' ? <p className="lv-muted">Carregando a letra…</p>
          : lyrics?.linhas.length ? <div className="lv-lyrics-static">{lyrics.linhas.map((line, index) => line.texto ? <p key={index}>{line.texto}</p> : <br key={index} />)}</div>
          : <p className="lv-muted">{texts.semLetra}</p>}
      </section>
    </article>
  )
}

function TrackMenu({ target, favorite, onClose, onFavorite, onAdd, onOpen, onAlbum, onRemove }: {
  target: { track: Track; playlist?: string } | null; favorite: boolean; onClose(): void
  onFavorite(track: Track): void; onAdd(track: Track): void; onOpen(track: Track): void; onAlbum(track: Track): void; onRemove(track: Track, playlist: string): void
}) {
  const titleId = useId()
  const track = target?.track
  return (
    <Sheet open={!!target} onClose={onClose} labelledBy={titleId} tone="dark" className="lv-sheet">
      {track && <div className="lv-menu">
        <div className="lv-menu-head">
          <Cover cover={trackCover(track)} id={track.id} className="lv-row-cover" />
          <strong id={titleId}>{track.titulo}</strong>
        </div>
        <button type="button" onClick={() => onFavorite(track)} aria-pressed={favorite}><HeartIcon size={19} filled={favorite} /> {favorite ? 'Tirar das favoritas' : 'Guardar nas favoritas'}</button>
        <button type="button" onClick={() => onAdd(track)}><PlusIcon size={19} /> Adicionar a uma playlist</button>
        {target?.playlist && <button type="button" onClick={() => onRemove(track, target.playlist!)}><TrashIcon size={19} /> Tirar desta playlist</button>}
        <button type="button" onClick={() => onOpen(track)}><MusicIcon size={19} /> Ver letra e contexto</button>
        {track.album && <button type="button" onClick={() => onAlbum(track)}><PlayIcon size={17} /> Ir para o álbum</button>}
      </div>}
    </Sheet>
  )
}

function PlaylistPicker({ trackId, lists, onClose, onPick, onCreate }: {
  trackId: string | null; lists: ReturnType<typeof playlists>; onClose(): void; onPick(id: string): void; onCreate(name: string): void
}) {
  const titleId = useId()
  return (
    <Sheet open={!!trackId} onClose={onClose} labelledBy={titleId} tone="dark" className="lv-sheet">
      <div className="lv-menu">
        <strong id={titleId} className="lv-menu-title">Adicionar à playlist</strong>
        <NewPlaylist onCreate={onCreate} />
        {lists.map((list) => (
          <button key={list.id} type="button" onClick={() => onPick(list.id)} disabled={!!trackId && list.faixas.includes(trackId)}>
            <HeartIcon size={18} /> {list.nome}<small>{list.faixas.includes(trackId ?? '') ? 'Já está aqui' : countLabel(list.faixas.length)}</small>
          </button>
        ))}
      </div>
    </Sheet>
  )
}

function NewPlaylist({ onCreate }: { onCreate(name: string): void }) {
  const [name, setName] = useState('')
  return (
    <form className="lv-new" onSubmit={(event) => { event.preventDefault(); if (name.trim()) { onCreate(name); setName('') } }}>
      <input value={name} onChange={(event) => setName(event.target.value)} maxLength={40} placeholder="Nome da nova playlist" aria-label="Nome da nova playlist" />
      <button type="submit" className="lv-round-btn" aria-label="Criar playlist" disabled={!name.trim()}><PlusIcon size={20} /></button>
    </form>
  )
}

function PlaylistActions({ name, onRename, onDelete }: { name: string; onRename(name: string): void; onDelete(): void }) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(name)
  const [confirm, setConfirm] = useState(false)
  if (editing) {
    return (
      <form className="lv-new mt-2" onSubmit={(event) => { event.preventDefault(); onRename(value); setEditing(false) }}>
        <input value={value} onChange={(event) => setValue(event.target.value)} maxLength={40} aria-label="Novo nome da playlist" />
        <button type="submit" className="lv-pill-btn">Salvar</button>
      </form>
    )
  }
  return (
    <div className="lv-inline-actions">
      <button type="button" className="lv-link" onClick={() => { setValue(name); setEditing(true) }}>Renomear</button>
      {confirm
        ? <button type="button" className="lv-link lv-danger" onClick={onDelete}>Toque de novo para apagar</button>
        : <button type="button" className="lv-link" onClick={() => setConfirm(true)}>Apagar</button>}
    </div>
  )
}
