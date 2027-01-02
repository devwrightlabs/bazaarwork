import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate, Link, useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import Home from './pages/Home'
import Browse from './pages/Browse'
import GigDetail from './pages/GigDetail'
import Profile from './pages/Profile'
import Dashboard from './pages/Dashboard'
import PostGig from './pages/PostGig'
import Login from './pages/Login'
import Onboarding from './pages/Onboarding'
import OrderDetail from './pages/OrderDetail'
import Saved from './pages/Saved'
import Terms from './pages/Terms'
import Privacy from './pages/Privacy'
import Refund from './pages/Refund'
import Support from './pages/Support'
import AdminFeatures from './pages/AdminFeatures'
import { FeaturesProvider } from './context/FeaturesContext'
import { useAuth } from './context/AuthContext'
import { DetailPageSkeleton, EmptyState } from './components/ScreenStates'

function Protected({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <PageLoader />
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />
  return <>{children}</>
}


function titleForPath(pathname: string): string | null {
  if (pathname === '/') return 'BazaarWork — Pi Network Freelance Marketplace'
  if (pathname === '/browse' || pathname.startsWith('/browse/')) return 'Browse Gigs — BazaarWork'
  if (pathname.startsWith('/gig/')) return null
  if (pathname.startsWith('/seller/')) return 'Seller Profile — BazaarWork'
  if (pathname === '/login' || pathname === '/auth') return 'Sign In with Pi — BazaarWork'
  if (pathname === '/support') return 'Support & Feedback — BazaarWork'
  if (pathname === '/admin/features' || pathname === '/admin/flags') return 'Feature Flags — BazaarWork'
  if (pathname === '/dashboard') return 'Dashboard — BazaarWork'
  if (pathname === '/orders' || pathname.startsWith('/orders/') || pathname.startsWith('/order/')) return 'Orders — BazaarWork'
  if (pathname === '/briefs' || pathname.startsWith('/briefs/')) return 'Job Briefs — BazaarWork'
  if (pathname === '/onboarding') return 'Become a Seller — BazaarWork'
  if (pathname === '/post-gig') return 'Post a Gig — BazaarWork'
  if (pathname === '/saved') return 'Saved Gigs — BazaarWork'
  if (pathname === '/terms') return 'Terms of Service — BazaarWork'
  if (pathname === '/privacy') return 'Privacy Policy — BazaarWork'
  if (pathname === '/refund') return 'Refund Policy — BazaarWork'
  return 'Page Not Found — BazaarWork'
}

function setRobotsNoindex(on: boolean) {
  const existing = document.querySelector('meta[name="robots"]')
  if (on) {
    let meta = existing as HTMLMetaElement | null
    if (!meta) {
      meta = document.createElement('meta')
      meta.setAttribute('name', 'robots')
      document.head.appendChild(meta)
    }
    meta.setAttribute('content', 'noindex, nofollow')
  } else if (existing && (existing.getAttribute('content') || '').includes('noindex')) {
    existing.remove()
  }
}

function setCanonical(href: string | null) {
  const link = document.querySelector('link[rel="canonical"]')
  if (!href) {
    link?.remove()
    return
  }
  let canonical = link as HTMLLinkElement | null
  if (!canonical) {
    canonical = document.createElement('link')
    canonical.setAttribute('rel', 'canonical')
    document.head.appendChild(canonical)
  }
  canonical.setAttribute('href', href)
}

function RouteTitle() {
  const { pathname } = useLocation()
  useEffect(() => {
    const next = titleForPath(pathname)
    if (next) document.title = next
    const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
    const notFound = next === 'Page Not Found — BazaarWork'
    if (notFound) {
      setRobotsNoindex(true)
      setCanonical(null)
      return
    }
    // Gig pages manage robots/canonical themselves once the gig lookup finishes,
    // so a missing gig is not given a canonical for a nonexistent URL.
    if (pathname.startsWith('/gig/')) return
    setRobotsNoindex(false)
    const href = 'https://bazaarwork-app.pages.dev' + (clean === '/' ? '/' : clean)
    setCanonical(href)
  }, [pathname])
  return null
}

function NotFound() {
  return (
    <div className="container" style={{ paddingTop: 64, paddingBottom: 64 }}>
      <EmptyState
        headingLevel={1}
        title="Page not found"
        description="That link doesn't match any service or page on BazaarWork. Head back to explore Pi freelancers."
        action={<Link style={{ minHeight: 44, minWidth: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }} to="/" className="btn btn-primary">Back to Home</Link>}
      />
    </div>
  )
}

function PageLoader() {
  return <DetailPageSkeleton />
}

export default function App() {
  return (
    <FeaturesProvider>
    <BrowserRouter>
      <div style={{ minHeight: '100vh', width: '100%', overflowX: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <a href="#main" className="skip-to-content">Skip to content</a>
        <RouteTitle />
        <Navbar />
        <main id="main" tabIndex={-1} style={{ flex: 1, width: '100%', minWidth: 0 }}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/browse" element={<Browse />} />
            <Route path="/browse/:category" element={<Browse />} />
            <Route path="/gig/:id" element={<GigDetail />} />
            <Route path="/seller/:id" element={<Profile />} />
            <Route path="/login" element={<Login />} />
            <Route path="/auth" element={<Login />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/refund" element={<Refund />} />
            <Route path="/support" element={<Support />} />
            <Route path="/admin/features" element={<AdminFeatures />} />
            <Route path="/admin/flags" element={<AdminFeatures />} />
            <Route path="/dashboard" element={<Protected><Dashboard /></Protected>} />
            <Route path="/onboarding" element={<Protected><Onboarding /></Protected>} />
            <Route path="/post-gig" element={<Protected><PostGig /></Protected>} />
            <Route path="/order/:id" element={<Protected><OrderDetail /></Protected>} />
            <Route path="/saved" element={<Protected><Saved /></Protected>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </main>
        <Footer />
      </div>
    </BrowserRouter>
    </FeaturesProvider>
  )
}
