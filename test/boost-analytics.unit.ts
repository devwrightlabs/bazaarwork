import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import React, { Children, createElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import BoostAnalytics, { fetchBoostAnalytics, type BoostAnalyticsStatus } from '../src/components/BoostAnalytics'
import { api } from '../src/lib/api'
import type { GigBoost } from '../src/types'

Object.defineProperty(globalThis, 'React', { value: React, configurable: true })

const boost: GigBoost = {
  id: 'boost-1',
  gigId: 'gig-1',
  sellerId: 'seller-1',
  placement: 'homepage_spotlight',
  pricePi: 95,
  impressions: 137,
  clicks: 23,
  startsAt: '',
  expiresAt: '',
  status: 'active',
  createdAt: '',
}

function render(status: BoostAnalyticsStatus, boosts: GigBoost[] = []) {
  return renderToStaticMarkup(createElement(BoostAnalytics, { status, boosts, onRetry: () => {} }))
}

function findButton(node: ReactNode): ReactElement<{ onClick: () => void; children?: ReactNode }> | undefined {
  for (const child of Children.toArray(node)) {
    if (!isValidElement<{ onClick: () => void; children?: ReactNode }>(child)) continue
    if (typeof child.type === 'function') {
      const found = findButton((child.type as (props: typeof child.props) => ReactNode)(child.props))
      if (found) return found
    } else if (child.type === 'button') {
      return child
    } else {
      const found = findButton(child.props.children)
      if (found) return found
    }
  }
  return undefined
}

const originalFetch = globalThis.fetch
const requests: string[] = []
let responses: Response[] = []
globalThis.fetch = async (input) => {
  requests.push(String(input))
  const next = responses.shift()
  assert.ok(next, 'unexpected request')
  return next
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const load = () => fetchBoostAnalytics(() => api.myBoosts())

try {
  responses = [json({ error: 'Internal database detail: private stack trace' }, 500)]
  const failed = await load()
  assert.deepEqual(failed, { status: 'error' })
  const error = render(failed.status)
  assert.ok(error.includes('role="alert"'))
  assert.ok(error.includes("Couldn&#x27;t load boost analytics"))
  assert.ok(error.includes('Check your connection and try again.'))
  assert.ok(error.includes('Try again'))
  assert.ok(!error.includes('Internal database detail'))
  assert.ok(!error.includes('No boost analytics yet'))
  console.log('ok - failed boost analytics show a friendly error card without server details')

  responses = [json({ boosts: [boost] })]
  let retried: ReturnType<typeof load> | undefined
  const button = findButton(createElement(BoostAnalytics, {
    status: 'error',
    boosts: [],
    onRetry: () => { retried = load() },
  }))
  assert.ok(button)
  button.props.onClick()
  assert.ok(retried)
  assert.deepEqual(await retried, { status: 'success', boosts: [boost] })
  assert.deepEqual(requests, ['/api/boosts/gigs/me', '/api/boosts/gigs/me'])
  const dashboard = readFileSync(new URL('../src/pages/Dashboard.tsx', import.meta.url), 'utf8')
  assert.ok(dashboard.includes('<BoostAnalytics status={boostStatus} boosts={myBoosts} onRetry={() => { void loadBoosts() }} />'))
  assert.ok(dashboard.includes('const result = await fetchBoostAnalytics(() => api.myBoosts())'))
  console.log('ok - Retry refetches boost analytics and recovers')

  responses = [json({ boosts: [] })]
  const emptyResult = await load()
  assert.deepEqual(emptyResult, { status: 'success', boosts: [] })
  const empty = render('success', [])
  assert.ok(empty.includes('No boost analytics yet'))
  assert.ok(empty.includes('its impressions and clicks will appear here'))
  assert.ok(!empty.includes('role="alert"'))
  console.log('ok - sellers without boosts see an empty state')

  responses = [json({}), json({ boosts: null })]
  assert.deepEqual(await load(), { status: 'error' })
  assert.deepEqual(await load(), { status: 'error' })
  assert.deepEqual(await fetchBoostAnalytics(async () => { throw new Error('network failure') }), { status: 'error' })

  const loading = render('loading')
  assert.ok(loading.includes('skeleton-shimmer'))
  assert.ok(loading.includes('aria-busy="true"'))
  assert.ok(loading.includes('Loading boost analytics'))
  assert.ok(!loading.includes('No boost analytics yet'))
  assert.ok(!loading.toLowerCase().includes('spinner'))
  console.log('ok - malformed responses are errors and loading shows a shimmer skeleton')

  const success = render('success', [boost])
  assert.ok(success.includes('title="Homepage spotlight · 95 Pi"'))
  assert.ok(success.includes('text-overflow:ellipsis'))
  assert.ok(success.indexOf('Homepage spotlight · 95 Pi</span>') < success.indexOf('137 impressions'))
  assert.ok(success.includes('137 impressions'))
  assert.ok(!success.includes('No boost analytics yet'))
  console.log('ok - successful boost analytics truncate the label above the metrics')

  const formatted = render('success', [{ ...boost, impressions: 123456789, clicks: 9876543 }])
  const text = (html: string) => html.split('<!-- -->').join('')
  assert.ok(text(formatted).includes('123,456,789 impressions · 9,876,543 clicks'))
  assert.ok(!formatted.includes('123456789'))
  assert.ok(!formatted.includes('9876543'))
  const zero = render('success', [{ ...boost, impressions: 0, clicks: 0 }])
  assert.ok(text(zero).includes('0 impressions · 0 clicks'))
  const partial = render('success', [{ ...boost, impressions: undefined, clicks: undefined } as unknown as GigBoost])
  assert.ok(text(partial).includes(' impressions ·  clicks'))
  console.log('ok - boost analytics format impressions and clicks with digit grouping')

  const category = render('success', [{ ...boost, placement: 'category_pin', pricePi: 38 }])
  assert.ok(category.includes('title="Category pin · 38 Pi"'))
  const legacyLabel = 'Extended homepage spotlight placement for testing long labels · 95 Pi'
  const legacy = render('success', [{
    ...boost,
    placement: 'extended_homepage_spotlight_placement_for_testing_long_labels' as GigBoost['placement'],
  }])
  assert.ok(legacy.includes('title="' + legacyLabel + '"'))
  assert.ok(legacy.includes('>' + legacyLabel + '</span>'))
  assert.ok(!legacy.includes('homepage_spotlight'))
  assert.ok(!legacy.includes('_placement'))
  console.log('ok - boost analytics show readable boost types instead of raw keys')
} finally {
  globalThis.fetch = originalFetch
}
