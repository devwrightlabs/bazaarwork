import assert from 'node:assert/strict'
import React, { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom/server'
import GigCard from '../src/components/GigCard'
import { isKeyboardOpen, isTextEntry, watchKeyboard, type KeyboardDocument, type KeyboardWindow } from '../src/lib/keyboard'
import { deliveryLabel, onTimeScore } from '../src/lib/deliveryLabel'
import { computeOnTimeScore, compareOnTimeScores } from '../shared/marketplace'
import type { Gig } from '../src/types'

Object.defineProperty(globalThis, 'React', { value: React, configurable: true })

let passed = 0
async function test(name: string, fn: () => void | Promise<void>) {
  await fn()
  passed++
  console.log('ok - ' + name)
}
const tick = () => new Promise(resolve => setTimeout(resolve, 5))

class Tracked {
  listeners = new Map<string, Set<(event: Event) => void>>()
  addEventListener(type: string, listener: (event: Event) => void) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set())
    this.listeners.get(type)!.add(listener)
  }
  removeEventListener(type: string, listener: (event: Event) => void) {
    this.listeners.get(type)?.delete(listener)
  }
  emit(type: string, target: unknown = null, relatedTarget: unknown = null) {
    const event = { type, target, relatedTarget } as unknown as Event
    for (const listener of this.listeners.get(type) ?? []) listener(event)
  }
  count() {
    let n = 0
    for (const set of this.listeners.values()) n += set.size
    return n
  }
}
class Viewport extends Tracked {
  height = 844
  scale = 1
}
class Win extends Tracked {
  innerHeight = 844
  innerWidth = 390
  visualViewport: Viewport | null = new Viewport()
}
class Doc extends Tracked {
  activeElement: EventTarget | null = null
}

const input = (type = 'text', extra: Record<string, unknown> = {}) =>
  ({ tagName: 'INPUT', type, ...extra }) as unknown as EventTarget

function setup(withViewport = true) {
  const win = new Win()
  const doc = new Doc()
  if (!withViewport) win.visualViewport = null
  const changes: boolean[] = []
  const stop = watchKeyboard(
    win as unknown as KeyboardWindow,
    doc as unknown as KeyboardDocument,
    open => changes.push(open),
  )
  return { win, doc, changes, stop }
}

await test('keyboard detection uses a shrink of more than 150px', () => {
  assert.equal(isKeyboardOpen({ innerHeight: 844, visualHeight: 844 }), false)
  assert.equal(isKeyboardOpen({ innerHeight: 844, visualHeight: 764 }), false)
  assert.equal(isKeyboardOpen({ innerHeight: 844, visualHeight: 694 }), false)
  assert.equal(isKeyboardOpen({ innerHeight: 844, visualHeight: 693 }), true)
  assert.equal(isKeyboardOpen({ innerHeight: 844, visualHeight: 520 }), true)
  assert.equal(isKeyboardOpen({ innerHeight: 844, visualHeight: null }), false)
})

await test('pinch zoom is not treated as an on-screen keyboard', () => {
  assert.equal(isKeyboardOpen({ innerHeight: 844, visualHeight: 422, scale: 2 }), false)
  assert.equal(isKeyboardOpen({ innerHeight: 844, visualHeight: 250, scale: 2 }), true)
})

await test('visual viewport resize hides and restores the CTA, and cleanup removes listeners', async () => {
  const { win, doc, changes, stop } = setup()
  const field = input('search')
  doc.activeElement = field
  doc.emit('focusin', field)
  assert.deepEqual(changes, [])
  win.visualViewport!.height = 500
  win.visualViewport!.emit('resize')
  assert.deepEqual(changes, [true])
  // The keyboard can close while the input remains focused.
  win.visualViewport!.height = 844
  win.visualViewport!.emit('resize')
  assert.deepEqual(changes, [true, false])
  doc.emit('focusout', field)
  stop()
  await tick()
  assert.equal(win.count() + doc.count() + win.visualViewport!.count(), 0)
  win.visualViewport!.height = 400
  win.visualViewport!.emit('resize')
  assert.deepEqual(changes, [true, false])
})

await test('layout viewport resizing while typing is detected', async () => {
  const { win, doc, changes, stop } = setup()
  const field = input()
  doc.activeElement = field
  doc.emit('focusin', field)
  win.innerHeight = 500
  win.visualViewport!.height = 500
  win.emit('resize')
  assert.deepEqual(changes, [true])
  win.innerHeight = 844
  win.visualViewport!.height = 844
  win.emit('resize')
  assert.deepEqual(changes, [true, false])
  doc.activeElement = null
  doc.emit('focusout', field)
  await tick()
  stop()
})

await test('without visualViewport, text focus is the fallback', async () => {
  const { win, doc, changes, stop } = setup(false)
  const first = input('email')
  const second = { tagName: 'TEXTAREA' } as unknown as EventTarget
  const button = { tagName: 'BUTTON' } as unknown as EventTarget

  doc.activeElement = first
  doc.emit('focusin', first)
  assert.deepEqual(changes, [true])

  doc.activeElement = second
  doc.emit('focusout', first, second)
  doc.emit('focusin', second)
  await tick()
  assert.deepEqual(changes, [true])

  doc.activeElement = button
  doc.emit('focusout', second, null)
  await tick()
  assert.deepEqual(changes, [true, false])

  doc.activeElement = first
  doc.emit('focusin', first)
  doc.activeElement = null
  doc.emit('focusout', first)
  stop()
  await tick()
  assert.equal(win.count() + doc.count(), 0)
})

await test('only editable text controls trigger the fallback', () => {
  for (const type of ['text', 'search', 'email', 'tel', 'url', 'password', 'number']) assert.equal(isTextEntry(input(type)), true, type)
  for (const type of ['checkbox', 'radio', 'button', 'submit', 'range', 'file']) assert.equal(isTextEntry(input(type)), false, type)
  assert.equal(isTextEntry(input('text', { readOnly: true })), false)
  assert.equal(isTextEntry(input('text', { disabled: true })), false)
  assert.equal(isTextEntry({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget), true)
  assert.equal(isTextEntry(null), false)
})

await test('delivery labels distinguish no deliveries, unknown rates, and real percentages', () => {
  assert.equal(deliveryLabel({ totalDeliveredOrders: 0, onTimeDeliveryScore: null }), 'No deliveries yet')
  assert.equal(deliveryLabel({ totalDeliveredOrders: 0, onTimeDeliveryScore: 100 }), 'No deliveries yet')
  assert.equal(deliveryLabel({}), 'No deliveries yet')
  assert.equal(deliveryLabel({ totalDeliveredOrders: 2, onTimeDeliveryScore: null }), 'On-time rate not yet available')
  assert.equal(deliveryLabel({ totalDeliveredOrders: 2 }), 'On-time rate not yet available')
  assert.equal(deliveryLabel({ totalDeliveredOrders: 2, onTimeDeliveryScore: undefined }), 'On-time rate not yet available')
  assert.equal(deliveryLabel({ totalDeliveredOrders: 2, onTimeDeliveryScore: 0 }), '0% On-Time Delivery Score')
  assert.equal(deliveryLabel({ totalDeliveredOrders: 2, onTimeDeliveryScore: 50 }), '50% On-Time Delivery Score')
  assert.equal(deliveryLabel({ totalDeliveredOrders: 2, onTimeDeliveryScore: 100 }), '100% On-Time Delivery Score')
})

await test('shared delivery computation returns null when no rate is available', () => {
  assert.deepEqual(computeOnTimeScore([]), { onTimeDeliveryScore: null, onTimeOrders: 0, totalDeliveredOrders: 0 })
  const fundedAt = '2026-12-01T00:00:00Z'
  const early = { fundedAt, deliveredAt: '2026-12-02T00:00:00Z', deliveryDays: 2 }
  const late = { fundedAt, deliveredAt: '2026-12-05T00:00:00Z', deliveryDays: 2 }
  const invalid = { fundedAt: 'invalid', deliveredAt: '2026-12-02T00:00:00Z', deliveryDays: 2 }
  assert.equal(computeOnTimeScore([invalid]).onTimeDeliveryScore, null)
  assert.equal(computeOnTimeScore([early]).onTimeDeliveryScore, 100)
  assert.equal(computeOnTimeScore([late]).onTimeDeliveryScore, 0)
  assert.equal(computeOnTimeScore([early, late]).onTimeDeliveryScore, 50)
  assert.equal(computeOnTimeScore([early, late, invalid]).onTimeDeliveryScore, 50)
})

await test('gig card DOM puts the single price before the title without nested controls or headings', () => {
  const gig = {
    id: 'g1', sellerId: 's1', title: 'Design a unique website', description: '', category: 'design',
    image: '/cover.png', tags: [],
    packages: { basic: { name: 'Basic', price: 42, description: '', deliveryDays: 3, revisions: 1, features: [] } },
    deliveryDays: 3, active: true, featured: false, rating: 0, reviewCount: 0, createdAt: '',
    seller: { id: 's1', username: 'seller', displayName: 'Seller Person', avatar: '/avatar.png', level: 'New' },
  } as unknown as Gig
  const html = renderToStaticMarkup(createElement(StaticRouter, { location: '/browse' },
    createElement(GigCard, { gig, priceFirst: true })))
  const price = html.indexOf('class="gig-card-price"')
  const title = html.indexOf('class="gig-card-title"')
  assert.ok(price >= 0 && title >= 0 && price < title)
  const cover = html.match(/<img[^>]*>/)?.[0] ?? ''
  assert.ok(cover.includes('alt=""'))
  assert.ok(html.indexOf('42 Pi') < html.indexOf('Design a unique website'))
  assert.ok(html.indexOf('42') < html.indexOf('Design a unique website</p>'))
  assert.equal((html.match(/class="gig-card-price"/g) ?? []).length, 1)
  const linkEnd = html.indexOf('</a>')
  assert.ok(linkEnd > title)
  assert.equal((html.slice(0, linkEnd).match(/<(a|button|input|select|textarea)[ >]/g) ?? []).length, 1)
  assert.equal((html.match(/<h[1-6][ >]/g) ?? []).length, 0)
  assert.ok(!html.includes('aria-hidden="true" class="gig-card-price"'))
})

await test('unknown delivery scores never render as numeric or invalid percentages', () => {
  for (const value of [null, undefined, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    const seller = { totalDeliveredOrders: 3, onTimeDeliveryScore: value }
    assert.equal(onTimeScore(seller), null)
    const label = deliveryLabel(seller)
    assert.equal(label, 'On-time rate not yet available')
    assert.doesNotMatch(label, /NaN|null%|undefined%|0%|100%|Infinity/)
  }
})

await test('sorting by on-time score puts unknown scores after every real score, including zero', () => {
  const sellers = [
    { id: 'null', onTimeDeliveryScore: null },
    { id: 'zero', onTimeDeliveryScore: 0 },
    { id: 'undefined', onTimeDeliveryScore: undefined },
    { id: 'high', onTimeDeliveryScore: 95 },
    { id: 'nan', onTimeDeliveryScore: Number.NaN },
    { id: 'mid', onTimeDeliveryScore: 40 },
  ]
  const ids = [...sellers].sort((a, b) => compareOnTimeScores(a.onTimeDeliveryScore, b.onTimeDeliveryScore)).map(s => s.id)
  assert.deepEqual(ids, ['high', 'mid', 'zero', 'null', 'undefined', 'nan'])
  for (const missing of [null, undefined, Number.NaN]) {
    for (const real of [0, 1, 50, 100]) {
      assert.ok(compareOnTimeScores(missing, real) > 0)
      assert.ok(compareOnTimeScores(real, missing) < 0)
    }
  }
})

console.log(passed + ' mobile polish tests passed')
