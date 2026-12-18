import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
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
import { useAuth } from './context/AuthContext'

function Protected({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <PageLoader />
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />
  return <>{children}</>
}

function PageLoader() {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '50vh', color: 'var(--text-muted)' }}>
      Loading...
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        <Navbar />
        <main style={{ flex: 1 }}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/browse" element={<Browse />} />
            <Route path="/browse/:category" element={<Browse />} />
            <Route path="/gig/:id" element={<GigDetail />} />
            <Route path="/seller/:id" element={<Profile />} />
            <Route path="/login" element={<Login />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/dashboard" element={<Protected><Dashboard /></Protected>} />
            <Route path="/onboarding" element={<Protected><Onboarding /></Protected>} />
            <Route path="/post-gig" element={<Protected><PostGig /></Protected>} />
            <Route path="/order/:id" element={<Protected><OrderDetail /></Protected>} />
            <Route path="/saved" element={<Protected><Saved /></Protected>} />
          </Routes>
        </main>
        <Footer />
      </div>
    </BrowserRouter>
  )
}
