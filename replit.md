# BazaarWork

A freelance marketplace for Pi Network — hire talent, pay in Pi.

## Overview

BazaarWork is the first freelance marketplace built on Pi Network. Users can browse gigs, hire freelancers, and pay using Pi cryptocurrency. The platform features escrow-protected payments, seller profiles, category browsing, and a full gig creation flow.

## Tech Stack

- **Frontend**: React 18 + TypeScript + Vite
- **Routing**: React Router v6
- **Icons**: Lucide React
- **Styling**: Custom CSS with CSS variables (dark theme)
- **Port**: 5000 (webview)

## Project Structure

```
src/
  components/     # Shared UI components (Navbar, Footer, GigCard)
  pages/          # Route-level page components
  data/           # Mock data (sellers, gigs, categories, reviews)
  types/          # TypeScript interfaces
```

## Pages

- `/` — Home page with hero, categories, featured gigs, and testimonials
- `/browse` — Browse all gigs with filters (category, price, rating, delivery)
- `/browse/:category` — Category-filtered gig listing
- `/gig/:id` — Gig detail page with packages and order flow
- `/seller/:id` — Seller profile with stats and reviews
- `/dashboard` — Seller dashboard with orders, gigs, and earnings
- `/post-gig` — Multi-step gig creation form

## Running

```bash
npm run dev
```

Runs on port 5000 at `0.0.0.0`.

## User Preferences

- Dark space-themed UI with purple/violet accent colors
- Pi Network branding throughout (π symbol, Pi-centric copy)
- No emojis in UI (except category icons in data)
