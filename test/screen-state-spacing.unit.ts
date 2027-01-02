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
  ['src/pages/Browse.tsx', '{/* Empty state */}', '{/* Gig grid */}'],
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
import ts from 'typescript'
import { readdirSync } from 'node:fs'

function tsxFiles(dir: URL): URL[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const child = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dir)
    return entry.isDirectory() ? tsxFiles(child) : entry.name.endsWith('.tsx') ? [child] : []
  })
}

const src = new URL('../src/', import.meta.url)
const taps = new Map<string, number>()
for (const file of tsxFiles(src)) {
  const name = 'src/' + file.href.slice(src.href.length)
  const source = readFileSync(file, 'utf8')
  const sf = ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)

  function visit(node: ts.Node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText()
      if (['Link', 'NavLink', 'a'].includes(tag)) {
        let shared = name === 'src/components/ScreenStates.tsx'
        for (let parent: ts.Node | undefined = node.parent; parent; parent = parent.parent) {
          if (ts.isJsxElement(parent) && ['EmptyState', 'ErrorState'].includes(parent.openingElement.tagName.getText())) shared = true
          if (ts.isJsxSelfClosingElement(parent) && ['EmptyState', 'ErrorState'].includes(parent.tagName.getText())) shared = true
        }
        const savedStart = source.indexOf('{/* Empty state */}')
        const savedEnd = source.indexOf('<SavedSearchesSection />')
        const saved = name === 'src/pages/Saved.tsx' && node.getStart() > savedStart && node.getStart() < savedEnd
        if (shared || saved || name === 'src/pages/Browse.tsx') {
          const label = name + ':' + (sf.getLineAndCharacterOfPosition(node.getStart()).line + 1)
          const attr = node.attributes.properties.find(
            (p): p is ts.JsxAttribute => ts.isJsxAttribute(p) && p.name.getText() === 'style',
          )
          const style = attr?.initializer && ts.isJsxExpression(attr.initializer) ? attr.initializer.expression : undefined
          assert.ok(style && ts.isObjectLiteralExpression(style), label + ' needs an explicit tap-target style')
          const props = new Map<string, string>()
          for (const p of style.properties) {
            if (ts.isPropertyAssignment(p)) props.set(p.name.getText(), p.initializer.getText().replace(/['"]/g, ''))
          }
          assert.equal(props.get('minHeight'), '44', label + ' minHeight')
          assert.equal(props.get('minWidth'), '44', label + ' minWidth')
          assert.equal(props.get('alignItems'), 'center', label + ' alignItems')
          const sidebarRow = name === 'src/pages/Browse.tsx' && ['space-between', 'flex-start'].includes(props.get('justifyContent') ?? '')
          if (sidebarRow) {
            assert.equal(props.get('display'), 'flex', label + ' display')
          } else {
            assert.equal(props.get('display'), 'inline-flex', label + ' display')
            assert.equal(props.get('justifyContent'), 'center', label + ' justifyContent')
          }
          taps.set(name, (taps.get(name) ?? 0) + 1)
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
}
assert.deepEqual(Object.fromEntries(Array.from(taps.entries()).sort()), {
  'src/App.tsx': 1,
  'src/pages/Browse.tsx': 7,
  'src/pages/Dashboard.tsx': 1,
  'src/pages/GigDetail.tsx': 1,
  'src/pages/Home.tsx': 1,
  'src/pages/Profile.tsx': 1,
  'src/pages/Saved.tsx': 1,
  'src/pages/Support.tsx': 1,
})
console.log('ok - shared state, Browse, and Saved links have explicit 44px tap targets')

const spacingFailures: string[] = []
function expectValue(actual: string | undefined, expected: string, label: string) {
  if (actual !== expected) spacingFailures.push(label + ': expected ' + expected + ', got ' + String(actual))
}
const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')
function cssRule(selector: string): Map<string, string> {
  const result = new Map<string, string>()
  for (const chunk of css.split('}')) {
    const open = chunk.lastIndexOf('{')
    if (open < 0) continue
    const preceding = chunk.slice(0, open)
    const name = preceding.slice(preceding.lastIndexOf('{') + 1).trim()
    if (name !== selector) continue
    for (const declaration of chunk.slice(open + 1).split(';')) {
      const colon = declaration.indexOf(':')
      if (colon >= 0) result.set(declaration.slice(0, colon).trim(), declaration.slice(colon + 1).trim())
    }
  }
  return result
}
function parseTsx(name: string) {
  return ts.createSourceFile(name, readFileSync(new URL('../' + name, import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
}
type JsxOpen = ts.JsxOpeningElement | ts.JsxSelfClosingElement
function findJsx(root: ts.Node, predicate: (node: JsxOpen) => boolean): JsxOpen[] {
  const found: JsxOpen[] = []
  function visit(node: ts.Node) {
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && predicate(node)) found.push(node)
    ts.forEachChild(node, visit)
  }
  visit(root)
  return found
}
function jsxAttr(node: JsxOpen, name: string): ts.JsxAttribute | undefined {
  return node.attributes.properties.find((p): p is ts.JsxAttribute => ts.isJsxAttribute(p) && p.name.getText() === name)
}
function inlineStyle(node: JsxOpen): Map<string, string> {
  const result = new Map<string, string>()
  const init = jsxAttr(node, 'style')?.initializer
  const expr = init && ts.isJsxExpression(init) ? init.expression : undefined
  if (expr && ts.isObjectLiteralExpression(expr)) {
    for (const p of expr.properties) {
      if (ts.isPropertyAssignment(p)) result.set(p.name.getText(), p.initializer.getText().replaceAll("'", '').replaceAll('"', ''))
    }
  }
  return result
}
function elementContent(node: JsxOpen): string {
  return ts.isJsxOpeningElement(node) ? node.parent.getText() : node.getText()
}
const globalButton = cssRule('.btn')

const savedSearches = findJsx(parseTsx('src/components/SavedSearches.tsx'),
  n => jsxAttr(n, 'className')?.initializer?.getText() === '"saved-searches-empty"')
assert.equal(savedSearches.length, 1)
const savedEmpty = savedSearches[0].parent
const savedHeading = findJsx(savedEmpty, n => n.tagName.getText() === 'h3')
const savedParagraph = findJsx(savedEmpty, n => n.tagName.getText() === 'p')
const savedButton = findJsx(savedEmpty, n => n.tagName.getText() === 'Link')
assert.equal(savedHeading.length, 1)
assert.equal(savedParagraph.length, 1)
assert.equal(savedButton.length, 1)

expectValue(cssRule('.saved-searches-empty').get('padding'), '24px 16px', 'Saved searches empty container padding')
const headingStyle = inlineStyle(savedHeading[0])
expectValue(headingStyle.get('margin'), '8px 0 8px', 'Saved searches empty heading margin')
const paragraphStyle = inlineStyle(savedParagraph[0])
expectValue(paragraphStyle.get('marginBottom') ?? cssRule('.saved-searches-empty p').get('margin-bottom'), '16px', 'Saved searches empty paragraph bottom margin')
const savedButtonStyle = inlineStyle(savedButton[0])
expectValue(savedButtonStyle.get('padding') ?? globalButton.get('padding'), '8px 24px', 'Saved searches empty button padding')
expectValue(savedButtonStyle.get('gap') ?? globalButton.get('gap'), '8', 'Saved searches empty button gap')

const dashboardEmpty = findJsx(parseTsx('src/pages/Dashboard.tsx'), n => n.tagName.getText() === 'EmptyState')
const dashboardSource = readFileSync(new URL('../src/pages/Dashboard.tsx', import.meta.url), 'utf8')
assert.ok(dashboardSource.includes('Orders You Placed'))
assert.ok(dashboardSource.includes('Orders You Received'))
for (const label of ['Explore Gigs', 'Explore Marketplace']) {
  const matches = dashboardEmpty.flatMap(n => {
    const action = jsxAttr(n, 'action')
    return action ? findJsx(action, child => ['Link', 'button', 'a'].includes(child.tagName.getText()) && elementContent(child).includes(label)) : []
  })
  assert.equal(matches.length, 1, label)
  const style = inlineStyle(matches[0])
  expectValue(style.get('padding') ?? globalButton.get('padding'), '8px 24px', 'Dashboard ' + label + ' padding')
}
assert.deepEqual(spacingFailures, [], 'empty-state spacing assertions')
console.log('ok - saved searches and dashboard empty-state actions use 8-point spacing')
