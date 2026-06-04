import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Search, Menu, X, LogOut, LayoutDashboard } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const navigate = useNavigate()
  const { user, signOut } = useAuth()

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    if (searchQuery.trim()) {
      navigate(`/browse?q=${encodeURIComponent(searchQuery.trim())}`)
      setMenuOpen(false)
    }
  }

  const handleSignOut = async () => {
    await signOut()
    setMenuOpen(false)
    navigate('/')
  }

  const categories = ['Development', 'Design', 'Writing', 'Marketing', 'Video & Audio', 'Translation', 'Business', 'Consulting']

  return (
    <nav style={{
      background: 'rgba(10, 11, 20, 0.95)',
      backdropFilter: 'blur(20px)',
      borderBottom: '1px solid rgba(255,255,255,0.07)',
      position: 'sticky',
      top: 0,
      zIndex: 100,
    }}>
      <div className="container navbar-inner">
        {/* Logo */}
        <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <div style={{
            width: 34,
            height: 34,
            background: 'linear-gradient(135deg, #6C3CE1, #8B5CF6)',
            borderRadius: 10,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 18,
            fontFamily: 'Georgia, serif',
            fontStyle: 'italic',
            color: 'white',
            fontWeight: 'bold',
          }}>π</div>
          <span style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 18, color: 'var(--text-primary)' }}>
            Bazaar<span style={{ color: 'var(--primary-light)' }}>Work</span>
          </span>
        </Link>

        {/* Search */}
        <form onSubmit={handleSearch} className="nav-search">
          <div style={{
            display: 'flex',
            alignItems: 'center',
            background: 'var(--bg-surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-sm)',
            flex: 1,
            overflow: 'hidden',
          }}>
            <Search size={16} style={{ marginLeft: 12, color: 'var(--text-muted)', flexShrink: 0 }} />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search for any service..."
              style={{
                background: 'none',
                border: 'none',
                outline: 'none',
                color: 'var(--text-primary)',
                fontSize: 14,
                padding: '10px 12px',
                flex: 1,
                width: '100%',
                minWidth: 0,
              }}
            />
            <button type="submit" className="btn btn-primary" style={{ borderRadius: 0, padding: '10px 16px', fontSize: 13 }}>
              Search
            </button>
          </div>
        </form>

        {/* Desktop nav links */}
        <div className="nav-actions">
          <Link to="/browse" className="btn btn-ghost" style={{ fontSize: 14, padding: '8px 14px' }}>
            Browse
          </Link>
          <Link to={user ? '/post-gig' : '/login'} className="btn btn-ghost" style={{ fontSize: 14, padding: '8px 14px' }}>
            Sell
          </Link>
          {user ? (
            <>
              <Link to="/dashboard" className="btn btn-outline" style={{ fontSize: 14, padding: '8px 14px' }}>
                <LayoutDashboard size={15} /> Dashboard
              </Link>
              <Link to={`/seller/${user.id}`} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <img
                  src={user.avatar}
                  alt={user.displayName}
                  style={{ width: 34, height: 34, borderRadius: '50%', border: '2px solid var(--primary)' }}
                />
              </Link>
              <button className="btn btn-ghost" style={{ padding: '8px 10px' }} onClick={handleSignOut} aria-label="Sign out">
                <LogOut size={16} />
              </button>
            </>
          ) : (
            <Link to="/login" className="btn btn-primary" style={{ fontSize: 14 }}>
              <span className="pi-symbol">π</span> Sign In
            </Link>
          )}
        </div>

        {/* Mobile menu toggle */}
        <button
          className="btn btn-ghost nav-mobile-toggle"
          style={{ padding: '8px 10px', marginLeft: 'auto' }}
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Toggle menu"
        >
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="nav-mobile-menu">
          <form onSubmit={handleSearch} style={{ display: 'flex', marginBottom: 6 }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-sm)',
              flex: 1,
              overflow: 'hidden',
            }}>
              <Search size={16} style={{ marginLeft: 12, color: 'var(--text-muted)', flexShrink: 0 }} />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search for any service..."
                style={{
                  background: 'none',
                  border: 'none',
                  outline: 'none',
                  color: 'var(--text-primary)',
                  fontSize: 14,
                  padding: '11px 12px',
                  flex: 1,
                  width: '100%',
                  minWidth: 0,
                }}
              />
              <button type="submit" className="btn btn-primary" style={{ borderRadius: 0, padding: '11px 16px', fontSize: 13 }}>
                Go
              </button>
            </div>
          </form>
          <Link to="/browse" className="btn btn-ghost" style={{ justifyContent: 'flex-start', fontSize: 14 }} onClick={() => setMenuOpen(false)}>
            Browse Gigs
          </Link>
          <Link to={user ? '/post-gig' : '/login'} className="btn btn-ghost" style={{ justifyContent: 'flex-start', fontSize: 14 }} onClick={() => setMenuOpen(false)}>
            Sell a Service
          </Link>
          {user ? (
            <>
              <Link to="/dashboard" className="btn btn-outline" style={{ justifyContent: 'center', fontSize: 14 }} onClick={() => setMenuOpen(false)}>
                Dashboard
              </Link>
              <button className="btn btn-primary" style={{ justifyContent: 'center', fontSize: 14 }} onClick={handleSignOut}>
                <LogOut size={15} /> Sign Out
              </button>
            </>
          ) : (
            <Link to="/login" className="btn btn-primary" style={{ justifyContent: 'center', fontSize: 14 }} onClick={() => setMenuOpen(false)}>
              <span className="pi-symbol">π</span> Sign In
            </Link>
          )}
        </div>
      )}

      {/* Category bar */}
      <div style={{
        borderTop: '1px solid rgba(255,255,255,0.04)',
        background: 'rgba(17, 18, 36, 0.8)',
      }}>
        <div className="container nav-categories">
          {categories.map((cat) => (
            <Link
              key={cat}
              to={`/browse/${cat.toLowerCase().replace(/\s+/g, '-')}`}
              style={{
                padding: '5px 14px',
                fontSize: 13,
                color: 'var(--text-secondary)',
                borderRadius: 'var(--radius-sm)',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.color = 'var(--text-primary)'
                e.currentTarget.style.background = 'rgba(255,255,255,0.05)'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.color = 'var(--text-secondary)'
                e.currentTarget.style.background = 'none'
              }}
            >
              {cat}
            </Link>
          ))}
        </div>
      </div>
    </nav>
  )
}
