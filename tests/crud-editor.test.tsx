import { describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { CrudList, type SectionDef } from '../src/components/admin/CrudEditor.js'
import { AdminToastProvider } from '../src/components/admin/toast.js'

/**
 * Client UX request (2026-08-23): creating an item must not hide it.
 * Previously «+ Добавить» appended a COLLAPSED item at the end of the list —
 * the admin had to scroll and expand it manually. Contract now:
 *  1. «Добавить» inserts the new item at the TOP of the list, expanded.
 *  2. «Дублировать» inserts the copy below the source, expanded, scrolled into view.
 */

const def: SectionDef = {
  key: 'features',
  title: 'Преимущества',
  blank: () => ({ id: `new-${Math.random().toString(36).slice(2)}`, title: '', text: '' }),
  fields: [
    { key: 'title', label: 'Заголовок', kind: 'text', required: true },
    { key: 'text', label: 'Описание', kind: 'textarea', required: true },
  ],
}

function mount(items: Record<string, unknown>[]) {
  // jsdom lacks scrollIntoView — install a stub we can assert against.
  const scrollSpy = vi.fn()
  ;(HTMLElement.prototype as unknown as { scrollIntoView: unknown }).scrollIntoView = scrollSpy
  // Stateful host: without a real parent the list never re-renders on change.
  function Host() {
    const [items, setItems] = useState(items0)
    return <CrudList def={def} items={items} onChange={setItems} />
  }
  const items0 = items.map((x) => ({ ...x }))
  const utils = render(
    <AdminToastProvider>
      <Host />
    </AdminToastProvider>,
  )
  return { ...utils, scrollSpy }
}

function clickButton(name: string | RegExp) {
  act(() => {
    fireEvent.click(screen.getByRole('button', { name }))
  })
}


const EXISTING = [{ id: 'a1', title: 'Первая', text: 'текст' }]

describe('CrudList create/duplicate UX', () => {
  it('«Добавить» puts the new item FIRST in the list and EXPANDED', () => {
    mount(EXISTING.map((x) => ({ ...x })))

    clickButton('+ Добавить')

    // Expanded: field editors for the blank item are rendered without any click
    const textareas = screen.getAllByRole('textbox')
    expect(textareas.length).toBeGreaterThan(0)

    // First position: the first rendered summary is the new blank record…
    // The blank has empty title → shows fallback «Запись #N»; the existing
    // «Первая» must come AFTER it in DOM order.
    const summaries = screen.getAllByText(/Запись #|Первая/)
    expect(summaries[0]).toHaveTextContent('Запись #')
    expect(summaries[summaries.length - 1]).toHaveTextContent('Первая')
  })

  it('«Дублировать» expands the copy and scrolls it into view', () => {
    const { scrollSpy } = mount(EXISTING.map((x) => ({ ...x })))

    clickButton('Дублировать')

    // Copy is expanded → its textarea editor is on screen
    expect(screen.getAllByRole('textbox').length).toBeGreaterThan(0)
    // And the browser was asked to reveal it
    expect(scrollSpy).toHaveBeenCalled()
  })

  it('existing items stay collapsed after a duplicate elsewhere', () => {
    const two = [
      { id: 'a1', title: 'Первая', text: 'текст' },
      { id: 'a2', title: 'Вторая', text: 'текст2' },
    ]
    mount(two.map((x) => ({ ...x })))
    // Дублировать on the FIRST item
    act(() => {
      fireEvent.click(screen.getAllByRole('button', { name: 'Дублировать' })[0])
    })
    // Only ONE expanded editor block appears (the copy), originals stay collapsed:
    // collapsed items show the «развернуть» hint.
    const hints = screen.getAllByText(/развернуть$/)
    expect(hints.length).toBe(2)
  })
})
