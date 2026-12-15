import { lazy, Suspense, useEffect, useId, useState } from 'react'
import { Sheet } from '../ui/Sheet'
import { CloseIcon } from '../ui/icons'
import { getPiece, modelUrl, museum, type MuseumPiece } from '../content/museum'
import './immersive.css'

const Viewer = lazy(() => import('./ImmersiveViewer').then(({ ImmersiveViewer }) => ({ default: ImmersiveViewer })))

/** Downloads a model with progress (0–1, or undefined when the size is unknown). */
async function download(url: string, signal: AbortSignal, onProgress: (value: number | undefined) => void) {
  const response = await fetch(url, { signal })
  if (!response.ok || !response.headers.get('content-type')?.startsWith('model/gltf-binary')) throw new Error('Modelo indisponível')
  const total = Number(response.headers.get('content-length')) || 0
  if (!response.body || !total) return response.blob()
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let received = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    received += value.byteLength
    onProgress(received / total)
  }
  return new Blob(chunks as BlobPart[], { type: 'model/gltf-binary' })
}

/** A museum room: one piece in 3D, with its guided tour. */
export function MuseumPieceSheet({ piece, open, onClose }: { piece: MuseumPiece; open: boolean; onClose(): void }) {
  const titleId = useId()
  const [file, setFile] = useState<File>()
  const [error, setError] = useState(false)
  const [progress, setProgress] = useState<number>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!open || !piece.modelo) return
    const request = new AbortController()
    setError(false)
    setProgress(0)
    void download(modelUrl(piece), request.signal, setProgress).then((blob) => {
      if (!request.signal.aborted) setFile(new File([blob], `${piece.modelo}.glb`, { type: 'model/gltf-binary' }))
    }).catch(() => { if (!request.signal.aborted) setError(true) })
    return () => request.abort()
  }, [open, attempt, piece])

  function close() {
    setFile(undefined)
    setError(false)
    onClose()
  }

  const percent = progress === undefined ? undefined : Math.round(progress * 100)

  return <Sheet open={open} onClose={close} labelledBy={titleId} centered expandFromCenter overlayClassName="p-3 immersive-overlay"
      className="immersive-sheet">
      <header className="immersive-sheet-header">
        <div>
          <p className="immersive-eyebrow">{museum.titulo}</p>
          <h2 id={titleId}>{piece.nome}</h2>
        </div>
        <button type="button" aria-label={`Fechar ${museum.titulo}`} onClick={close} className="immersive-close"><CloseIcon /></button>
      </header>
      {file ? <Suspense fallback={<p role="status" className="immersive-state">Preparando a cena…</p>}>
        <Viewer file={file} title={piece.nome} fallback={piece.poster ?? piece.imagem} hotspots={piece.pontos} />
      </Suspense> : <div className="immersive-state">
        {(piece.poster ?? piece.imagem) && <img src={piece.poster ?? piece.imagem} alt="" />}
        <p role="status">{error ? 'O modelo está indisponível no servidor local.' : `Abrindo a sala ${piece.nome}…`}</p>
        {!error && <div className="immersive-progress" role="progressbar" aria-label="Carregando modelo 3D"
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
          <span style={{ transform: `scaleX(${progress ?? .15})` }} />
        </div>}
        {error && <button type="button" onClick={() => setAttempt(attempt + 1)}>Tentar novamente</button>}
      </div>}
      <footer className="immersive-reference">
        <p>{piece.referencia}</p>
        {piece.nota && <p className="immersive-note">{piece.nota}</p>}
      </footer>
  </Sheet>
}

const temple = getPiece('templo-de-salomao')!

/** The Temple room, opened from the maps and the landing page. */
export function TempleViewerSheet({ open, onClose }: { open: boolean; onClose(): void }) {
  return <MuseumPieceSheet piece={temple} open={open} onClose={onClose} />
}
