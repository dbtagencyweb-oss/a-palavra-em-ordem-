import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ProgressProvider } from '../store/ProgressContext'
import type { MyGroup } from '../access/group'
import { ShareSheet } from './ShareSheet'
import { passageLink, PASSAGE_PARAM } from './shareLinks'

const group = vi.hoisted(() => ({ current: { papel: null } as MyGroup }))
vi.mock('../access/group', () => ({
  groupLink: (codigo: string) => `https://app.test/igreja/${codigo}`,
  useChurchGroup: () => ({ group: group.current }),
}))
vi.mock('qrcode', () => ({ toString: () => Promise.resolve('<svg></svg>') }))

const copied = vi.fn<(text: string) => Promise<void>>()

beforeEach(() => {
  group.current = { papel: null }
  copied.mockReset().mockResolvedValue()
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: copied } })
  Object.defineProperty(navigator, 'share', { configurable: true, value: undefined })
})

async function open(reference?: string) {
  render(<ShareSheet open onClose={() => {}} reference={reference} />, { wrapper: ProgressProvider })
  await screen.findByRole('dialog')
}

describe('share links', () => {
  it('carries the passage in the link the app opens on', () => {
    const url = new URL(passageLink('João 3:16', 'https://app.test'))
    expect(url.searchParams.get(PASSAGE_PARAM)).toBe('João 3:16')
    expect(url.searchParams.get('utm_source')).toBe('compartilhar')
  })
})

describe('ShareSheet', () => {
  it('starts from the passage it was opened with and copies its link', async () => {
    await open('Salmos 23')
    expect(screen.getByLabelText('Referência')).toHaveProperty('value', 'Salmos 23')
    expect(screen.getByText('Vai abrir Salmos 23')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Copiar link' }))
    await vi.waitFor(() => expect(copied).toHaveBeenCalled())
    expect(copied.mock.calls[0][0]).toContain(`${PASSAGE_PARAM}=Salmos+23`)
  })

  it('does not make a link for a reference it does not know', async () => {
    await open('Livro de Nada 9')
    expect(screen.getByRole('button', { name: 'Copiar link' })).toHaveProperty('disabled', true)
  })

  it('invites to the app when the person leads no group', async () => {
    await open()
    fireEvent.click(screen.getByRole('radio', { name: 'Convite para o app' }))
    expect(screen.queryByRole('radiogroup', { name: 'Convidar para' })).toBeNull()
  })

  it("lets a leader invite to their church group, or just to the app", async () => {
    group.current = { papel: 'lider', ativo: true, nome: 'Igreja Esperança', codigo: 'esperanca-7k2' }
    await open()
    fireEvent.click(screen.getByRole('radio', { name: 'Convite' }))
    expect(screen.getByRole('radio', { name: /Grupo Igreja Esperança/ }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Copiar link' }))
    await vi.waitFor(() => expect(copied).toHaveBeenCalledTimes(1))
    expect(copied.mock.calls[0][0]).toContain('https://app.test/igreja/esperanca-7k2')

    fireEvent.click(screen.getByRole('radio', { name: /Só o app/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Copiar link' }))
    await vi.waitFor(() => expect(copied).toHaveBeenCalledTimes(2))
    expect(copied.mock.calls[1][0]).not.toContain('/igreja/')
  })
})
