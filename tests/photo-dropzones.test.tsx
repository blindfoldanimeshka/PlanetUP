import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ImageDropzone, ImageListDropzone } from '../src/components/admin/PhotoDropzones.js'
import { AdminToastProvider } from '../src/components/admin/toast.js'
import type React from 'react'

/**
 * Production bug (client report 2026-08-23): photo Replace/Delete controls
 * were rendered inside a `opacity-0 group-hover:opacity-100` overlay, so on
 * touch devices (no hover) there was NO visible way to change an existing
 * photo — the admin perceived it as "photos cannot be changed in any
 * section". These tests pin the fix: action controls must exist in the DOM
 * and MUST NOT be gated behind an opacity-0 hover reveal.
 */

const HOVER_GATE = /opacity-0/

function withProvider(ui: React.ReactElement) {
  return <AdminToastProvider>{ui}</AdminToastProvider>
}

describe('ImageDropzone action visibility', () => {
  it('shows Заменить/Удалить for an existing photo without hover', () => {
    const { container } = render(withProvider(
      <ImageDropzone
        value="https://example.blob.vercel-storage.com/cms/x.webp"
        onChange={() => {}}
        label="Фото"
      />,
    ))

    expect(screen.getByRole('button', { name: 'Заменить' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Удалить' })).toBeInTheDocument()

    // The wrapper holding both actions must not start invisible.
    const gated = container.querySelectorAll('[class*="opacity-0"]')
    const actionTexts = ['Заменить', 'Удалить']
    for (const el of gated) {
      const text = el.textContent ?? ''
      if (actionTexts.some((t) => text.includes(t))) {
        throw new Error(
          `Action buttons are hidden behind a hover gate (opacity-0): "${el.className}"`,
        )
      }
    }
    expect(HOVER_GATE.test(container.innerHTML)).toBe(false)
  })

  it('shows the upload dropzone when no photo is set', () => {
    render(withProvider(<ImageDropzone value="" onChange={() => {}} label="Обложка" required />))
    expect(screen.getByRole('button', { name: /Загрузить изображение: Обложка/ })).toBeInTheDocument()
  })
})

describe('ImageListDropzone item deletion visibility', () => {
  it('shows per-photo delete button without hover', () => {
    const { container } = render(withProvider(
      <ImageListDropzone
        value={['https://example.blob.vercel-storage.com/cms/a.webp']}
        onChange={() => {}}
        label="Фотографии альбома"
      />,
    ))

    expect(screen.getByRole('button', { name: 'Удалить фото' })).toBeInTheDocument()
    expect(HOVER_GATE.test(container.innerHTML)).toBe(false)
  })
})
