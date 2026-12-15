import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { readerAudio } from '../sound/readerAudio'
import { ReadingSoundtrack } from './ReadingSoundtrack'

vi.mock('../../content/reading-tracks.json', () => ({
  default: [
    { id: 'sample', title: 'Trilha de teste', src: '/sample.mp3', mood: 'contemplativo' },
    { id: 'other', title: 'Outra atmosfera', src: '/other.mp3', mood: 'epico' },
    { id: 'next', title: 'Próxima trilha', src: '/next.mp3', mood: 'contemplativo' },
  ],
}))

function spyMedia() {
  const played: HTMLMediaElement[] = []
  const paused: HTMLMediaElement[] = []
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
    played.push(this)
    return Promise.resolve()
  })
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (this: HTMLMediaElement) {
    paused.push(this)
  })
  return { play, pause, played, paused }
}

afterEach(() => {
  readerAudio.stopAll()
  readerAudio.soundtrack.setContinuous(false)
  readerAudio.soundtrack.setVolume(25)
  vi.restoreAllMocks()
})

it('ducks under the narration and keeps playing after the reader closes', async () => {
  const media = spyMedia()
  const props = { passageKey: 'lc:24:13-27', onSave: vi.fn() }
  const { rerender } = render(<ReadingSoundtrack {...props} active narrating={false} />)
  fireEvent.click(screen.getByText('Trilha de leitura'))
  fireEvent.change(screen.getByRole('slider', { name: 'Volume' }), { target: { value: '60' } })
  fireEvent.click(screen.getByRole('button', { name: 'Tocar trilha' }))
  expect(media.play).toHaveBeenCalledOnce()
  const audio = media.played[0]
  expect(audio.loop).toBe(true)
  await act(async () => { fireEvent.play(audio) })
  expect(screen.getByRole('button', { name: 'Pausar trilha' })).toBeTruthy()
  expect(audio.volume).toBeCloseTo(0.6)
  fireEvent.click(screen.getByRole('button', { name: 'Salvar trilha neste trecho' }))
  expect(props.onSave).toHaveBeenCalledWith('sample')
  rerender(<ReadingSoundtrack {...props} active narrating savedTrack="sample" />)
  expect(audio.volume).toBeCloseTo(0.18)
  fireEvent.click(screen.getByRole('button', { name: 'Remover trilha salva' }))
  expect(props.onSave).toHaveBeenLastCalledWith(null)
  rerender(<ReadingSoundtrack {...props} active narrating={false} />)
  expect(audio.volume).toBeCloseTo(0.6)
  const pausesBefore = media.pause.mock.calls.length
  rerender(<ReadingSoundtrack {...props} active={false} narrating={false} />)
  expect(media.pause).toHaveBeenCalledTimes(pausesBefore)
  expect(readerAudio.getState().soundtrack).toMatchObject({ playing: true, engaged: true })
})

it('advances within the atmosphere and stops after the last track', () => {
  const media = spyMedia()
  render(<ReadingSoundtrack active narrating={false} passageKey="lc:24" onSave={vi.fn()} />)
  fireEvent.click(screen.getByText('Trilha de leitura'))
  fireEvent.change(screen.getByRole('combobox', { name: 'Filtrar por atmosfera' }), { target: { value: 'contemplativo' } })
  fireEvent.click(screen.getByRole('button', { name: 'Avançar' }))
  expect(readerAudio.getState().soundtrack.track?.id).toBe('next')
  expect(media.play).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Voltar para a trilha anterior' }))
  expect(readerAudio.getState().soundtrack.track?.id).toBe('sample')
  expect(media.play).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Reprodução contínua da trilha' }))
  fireEvent.click(screen.getByRole('button', { name: 'Tocar trilha' }))
  const audio = media.played[0]
  expect(audio.loop).toBe(false)
  act(() => { fireEvent.ended(audio) })
  expect(readerAudio.getState().soundtrack.track?.id).toBe('next')
  expect(audio.getAttribute('src')).toBe('/next.mp3')
  expect(media.play).toHaveBeenCalledTimes(2)
  act(() => { fireEvent.ended(audio) })
  expect(media.play).toHaveBeenCalledTimes(2)
})
