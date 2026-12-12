import { describe, it, expect } from 'vitest'
import { renderMarkdown } from '../src/lib/markdown'

describe('renderMarkdown', () => {
  it('renders headings by level', () => {
    expect(renderMarkdown('# ПУБЛИЧНАЯ ОФЕРТА')).toBe('<h1>ПУБЛИЧНАЯ ОФЕРТА</h1>')
    expect(renderMarkdown('## 1. ОБЩИЕ ПОЛОЖЕНИЯ')).toBe('<h2>1. ОБЩИЕ ПОЛОЖЕНИЯ</h2>')
  })

  it('groups consecutive lines into one paragraph', () => {
    expect(renderMarkdown('Первая строка\nВторая строка')).toBe('<p>Первая строка Вторая строка</p>')
  })

  it('renders bullet lists', () => {
    expect(renderMarkdown('•	фамилия, имя;\n•	телефон')).toBe(
      '<ul><li>фамилия, имя;</li><li>телефон</li></ul>',
    )
  })

  it('renders bold and escapes raw html', () => {
    expect(renderMarkdown('**жирный** и <script>x</script>')).toBe(
      '<p><strong>жирный</strong> и &lt;script&gt;x&lt;/script&gt;</p>',
    )
  })

  it('returns empty string for empty input', () => {
    expect(renderMarkdown('')).toBe('')
  })
})
