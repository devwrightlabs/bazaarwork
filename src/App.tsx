import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import Home from './pages/Home'
import Browse from './pages/Browse'
import GigDetail from './pages/GigDetail'
import Profile from './pages/Profile'
import Dashboard from './pages/Dashboard'
import PostGig from './pages/PostGig'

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
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/post-gig" element={<PostGig />} />
          </Routes>
        </main>
        <Footer />
      </div>
    </BrowserRouter>
  )
}
