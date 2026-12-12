import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { LegalEditor } from '../src/components/admin/LegalEditor'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('LegalEditor', () => {
  it('shows the current markdown and reports edits', () => {
    const onChange = vi.fn()
    render(<LegalEditor legal={{ offerMarkdown: '# Оферта' }} onChange={onChange} />)

    const area = screen.getByLabelText('Публичная оферта') as HTMLTextAreaElement
    expect(area.value).toBe('# Оферта')

    fireEvent.change(area, { target: { value: '# Оферта, редакция 2' } })
    expect(onChange).toHaveBeenCalledWith({ offerMarkdown: '# Оферта, редакция 2' })
  })

  it('pulls the current text from the server', async () => {
    const onChange = vi.fn()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ offerMarkdown: '# Из CMS', consentMarkdown: '# Согласие' }),
      })),
    )

    render(<LegalEditor legal={{}} onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: /загрузить текущий текст/i }))

    await screen.findByText(/текст загружен/i)
    expect(onChange).toHaveBeenCalledWith({
      offerMarkdown: '# Из CMS',
      consentMarkdown: '# Согласие',
    })
  })
})
