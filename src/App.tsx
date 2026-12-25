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

function NotFound() {
  return (
    <div className="container" style={{ paddingTop: 64, paddingBottom: 64 }}>
      <EmptyState
        title="Page not found"
        description="That link doesn't match any service or page on BazaarWork. Head back to explore Pi freelancers."
        action={<Link to="/" className="btn btn-primary">Back to Home</Link>}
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
        <Navbar />
        <main style={{ flex: 1, width: '100%', minWidth: 0 }}>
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
