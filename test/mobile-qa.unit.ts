import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import React, { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom/server'
import GigCard from '../src/components/GigCard'
import MobileThumbCta from '../src/components/MobileThumbCta'
import Login from '../src/pages/Login'
import Home from '../src/pages/Home'
import Profile from '../src/pages/Profile'
import Navbar from '../src/components/Navbar'
import { AuthProvider } from '../src/context/AuthContext'
import { deliveryLabel } from '../src/lib/deliveryLabel'
import { BROWSE_LOAD_ERROR, SAVED_LOAD_ERROR } from '../shared/loadErrors'
import type { Gig } from '../src/types'

const storage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }
Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true })
Object.defineProperty(globalThis, 'sessionStorage', { value: storage, configurable: true })

Object.defineProperty(globalThis, 'React', { value: React, configurable: true })

let passed = 0
function test(name: string, fn: () => void) {
  fn()
  passed++
  console.log('ok - ' + name)
}
const source = (path: string) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const css = source('src/index.css')
function render(node: ReactNode, path = '/') {
  return renderToStaticMarkup(createElement(AuthProvider, null,
    createElement(StaticRouter, { location: path }, node)))
}
const count = (text: string, pattern: RegExp) => (text.match(pattern) ?? []).length

const gig = {
  id: 'gig-test', sellerId: 'seller', title: 'Design a website', description: '', category: 'design',
  image: '/image.png', tags: [], packages: { basic: { name: 'Basic', price: 12.5, description: '', deliveryDays: 2, revisions: 1, features: [] } },
  deliveryDays: 2, active: true, featured: false, rating: 0, reviewCount: 0, createdAt: '',
  seller: { id: 'seller', username: 'seller', displayName: 'Seller', avatar: '/avatar.png', level: 'New', verifiedSkills: [] },
} as unknown as Gig

test('marketplace gig cards render one Pi price and enable the mobile price-first layout', () => {
  const html = render(createElement(GigCard, { gig, priceFirst: true }))
  assert.match(html, /class="card price-first-card"/)
  assert.equal(count(html, /class="gig-card-price"/g), 1)
  const price = html.match(/<div class="gig-card-price"[\s\S]*?<\/div><\/div>/)?.[0] ?? html
  assert.ok(price.includes('12.5'))
  assert.ok(html.includes('Powered by PegPay'))
  assert.ok(!/[$π]|USD/.test(html))
  const desktopDefault = render(createElement(GigCard, { gig }))
  assert.ok(!desktopDefault.includes('price-first-card'))
})

test('home, browse and seller profile opt their gig cards into price-first layout', () => {
  for (const file of ['src/pages/Home.tsx', 'src/pages/Browse.tsx', 'src/pages/Profile.tsx']) {
    assert.match(source(file), /<GigCard[\s\S]{0,160}?\bpriceFirst\b/, file)
  }
  assert.match(source('src/pages/Profile.tsx'), /<div className="profile-main-col"/)
})

test('mobile price order places price above title while desktop cards keep their original layout', () => {
  const start = css.indexOf('@media (max-width: 640px) {\n  .price-first-card .gig-card-link')
  assert.ok(start >= 0)
  const mobile = css.slice(start)
  const order = (selector: string) => {
    const i = mobile.indexOf(selector + ' {')
    assert.ok(i >= 0, selector)
    const block = mobile.slice(i, mobile.indexOf('}', i))
    const match = block.match(/order:\s*(\d+)/)
    assert.ok(match, selector)
    return Number(match[1])
  }
  assert.ok(order('.price-first-card .gig-card-price') < order('.price-first-card .gig-card-title'))
  assert.ok(order('.home-hero-gig-price') < order('.home-hero-gig-title'))
  assert.match(mobile, /\.price-first-card \.gig-card-link\s*\{[^}]*align-items:\s*stretch/)
  assert.equal(css.slice(0, start).includes('.price-first-card .gig-card-price'), false)
})

test('shared mobile thumb CTA reuses the gig detail sticky bar', () => {
  const html = renderToStaticMarkup(createElement(MobileThumbCta, null, createElement('button', null, 'Explore Gigs')))
  assert.match(html, /class="mobile-thumb-cta page-mobile-thumb-cta"/)
  assert.match(css, /\.mobile-thumb-cta\s*\{\s*display:\s*none/)
  assert.match(css, /\.mobile-thumb-cta\s*\{[^}]*position:\s*fixed[^}]*safe-area-inset-bottom/)
  assert.match(css, /\.mobile-thumb-cta\.page-mobile-thumb-cta\s*\{[^}]*calc\(8px \+ env\(safe-area-inset-bottom/)
  assert.match(css, /body:has\(\.page-mobile-thumb-cta:not\(\.keyboard-hidden\)\) footer\s*\{[^}]*padding-bottom/)
})

test('homepage renders one sticky Explore Gigs action and hides duplicate inline actions on mobile', () => {
  const html = render(createElement(Home))
  assert.equal(count(html, /page-mobile-thumb-cta/g), 1)
  assert.match(html, /page-mobile-thumb-cta"><a[^>]*href="\/browse"[^>]*>Explore Gigs/)
  assert.equal(count(html, /desktop-inline-order-cta/g), 2)
  assert.match(html, /home-hero-signin/)
})

test('login renders exactly one sign-in action, positioned by the shared sticky bar', () => {
  const html = render(createElement(Login), '/login')
  assert.equal(count(html, /<button\b/g), 1)
  assert.match(html, /login-thumb-cta"><button[^>]*>[\s\S]*Sign in with Pi/)
  assert.match(css, /\.login-thumb-cta\s*\{\s*display:\s*block/)
  assert.match(source('src/components/Navbar.tsx'), /\)\s*:\s*loginActive\s*\?\s*null\s*:\s*\(/)
})

test('homepage menu shows only one sign-in action while open', () => {
  assert.match(css, /body:has\(#mobile-nav-menu\) \.home-hero-signin\s*\{\s*display:\s*none\s*!important/)
  assert.match(render(createElement(Navbar)), /aria-label="Toggle menu"/)
})

test('seller profiles provide sticky actions for loaded, missing and failed profiles', () => {
  const profile = source('src/pages/Profile.tsx')
  assert.equal(count(profile, /<MobileThumbCta>/g), 3)
  assert.match(profile, /Contact \{user\.displayName\.split/)
  assert.match(profile, /className="btn btn-primary desktop-inline-order-cta"[^\n]*onClick=\{handleContact\}/)
  assert.match(profile, /className="btn btn-primary desktop-inline-order-cta">Browse Gigs/)
  assert.match(profile, /retryClassName="desktop-inline-order-cta"/)
})

test('sellers without deliveries show no misleading on-time score', () => {
  assert.equal(deliveryLabel({ totalDeliveredOrders: 0, onTimeDeliveryScore: 100 }), 'No deliveries yet')
  assert.equal(deliveryLabel({ onTimeDeliveryScore: 100 }), 'No deliveries yet')
  assert.equal(deliveryLabel({ totalDeliveredOrders: 3, onTimeDeliveryScore: 67 }), '67% On-Time Delivery Score')
  assert.equal(deliveryLabel({ totalDeliveredOrders: 1, onTimeDeliveryScore: 0 }), '0% On-Time Delivery Score')
  assert.match(source('src/pages/Profile.tsx'), /text: deliveryLabel\(user\)/)
})

test('only the application shell defines a main landmark', () => {
  assert.equal(count(source('src/App.tsx'), /<main\b/g), 1)
  for (const file of ['Home', 'Profile', 'Browse', 'Login', 'Saved']) {
    assert.equal(count(source('src/pages/' + file + '.tsx'), /<main\b/g), 0, file)
  }
  assert.equal(count(render(createElement(Home)), /<main\b/g), 0)
  assert.equal(count(render(createElement(Profile)), /<main\b/g), 0)
})

test('browse and saved errors use reassuring messages and hide misleading counts', () => {
  assert.equal(BROWSE_LOAD_ERROR, 'Check your connection and try again. Your searches are safe.')
  assert.equal(SAVED_LOAD_ERROR, 'Check your connection and try again. Your saved gigs are safe.')
  for (const [file, name] of [['Browse', 'BROWSE_LOAD_ERROR'], ['Saved', 'SAVED_LOAD_ERROR']]) {
    const page = source('src/pages/' + file + '.tsx')
    assert.ok(page.includes('setError(' + name + ')'), file)
    assert.ok(!page.includes('err instanceof Error ? err.message'), file)
  }
  assert.match(source('src/pages/Browse.tsx'), /\{\(!error \|\| loading\) && \(/)
  assert.match(source('src/pages/Saved.tsx'), /\{!error && \(/)
})

console.log(passed + ' mobile QA tests passed')
