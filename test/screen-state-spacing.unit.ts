import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import React, { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { EmptyState, ErrorState } from '../src/components/ScreenStates'

Object.defineProperty(globalThis, 'React', { value: React, configurable: true })

function checkSpacing(styles: string, label: string) {
  let checked = 0
  for (const match of styles.matchAll(/(?:^|[;{,\s])((?:padding|margin)(?:-(?:top|right|bottom|left))?(?:Top|Right|Bottom|Left)?|gap|row-gap|column-gap|rowGap|columnGap)\s*:\s*('[^']*'|"[^"]*"|[^;,}]+)/g)) {
    const value = match[2].replace(/['"]/g, '').trim()
    for (const token of value.split(/[\s?]+/)) {
      if (token === 'auto' || !/^-?\d+(\.\d+)?(px)?$/.test(token)) continue
      const n = parseFloat(token)
      assert.equal(n % 8, 0, label + ': ' + match[1] + ' = ' + value)
      checked++
    }
  }
  return checked
}

const shared: Array<[string, ReactElement]> = [
  ['empty', createElement(EmptyState, { title: 'Empty', description: 'Nothing here' })],
  ['empty with action', createElement(EmptyState, { title: 'Empty', description: 'Nothing here', action: createElement('button', null, 'Go') })],
  ['empty h1', createElement(EmptyState, { title: 'Empty', description: 'Nothing here', headingLevel: 1 })],
  ['empty h2', createElement(EmptyState, { title: 'Empty', description: 'Nothing here', headingLevel: 2 })],
  ['error', createElement(ErrorState, { onRetry: () => {} })],
  ['error without retry', createElement(ErrorState)],
]
for (const [name, element] of shared) {
  const html = renderToStaticMarkup(element)
  const styles = Array.from(html.matchAll(/style="([^"]*)"/g), m => m[1]).join(';')
  assert.ok(checkSpacing(styles, name) >= 4, name)
  assert.ok(html.includes('padding:32px 24px'), name)
}
const retry = renderToStaticMarkup(createElement(ErrorState, { onRetry: () => {} }))
assert.ok(retry.includes('padding:8px 24px;gap:8px;min-height:44px;min-width:44px'))

for (const [file, start, end] of [
  ['src/pages/Saved.tsx', '{/* Error */}', '<SavedSearchesSection />'],
  ['src/pages/Browse.tsx', '{/* Empty state */}', 'No gigs found'],
]) {
  const source = readFileSync(new URL('../' + file, import.meta.url), 'utf8')
  const a = source.indexOf(start)
  const b = source.indexOf(end, a)
  assert.ok(a >= 0 && b > a, file)
  let section = source.slice(a, b)
  // The loading skeleton on Saved is separate from its error and empty states.
  const loading = section.indexOf('{/* Loading skeleton */}')
  const empty = section.indexOf('{/* Empty state */}')
  if (loading >= 0 && empty > loading) section = section.slice(0, loading) + section.slice(empty)
  assert.ok(checkSpacing(section, file) >= 2, file)
  assert.ok(section.includes("padding: '80px 16px'"), file)
}

console.log('ok - shared, Browse, and Saved error and empty states use 8-point spacing')
