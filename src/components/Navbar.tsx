import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Search, Menu, X, LogOut, LayoutDashboard, ChevronDown, Briefcase, User, Bookmark } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import BrandMark from './BrandMark'

/** Masks a Pi UID like a credit card: first 4 + ••••• + last 4. */
function maskPiUid(piUid: string): string {
  const clean = piUid.startsWith('mock_') ? piUid.slice(5) : piUid
  if (clean.length <= 8) return clean
  return `${clean.slice(0, 4)}•••••${clean.slice(-4)}`
}

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  const current = (active: boolean) => (active ? 'page' as const : undefined)
  const browseActive = path === '/browse' || path.startsWith('/browse/')
  const sellActive = path === '/post-gig' || path === '/create-gig'
  const loginActive = path === '/login' || path === '/auth'
  const { user, signOut } = useAuth()
  const dropdownRef = useRef<HTMLDivElement>(null)
  const toggleBtnRef = useRef<HTMLButtonElement>(null)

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
    setDropdownOpen(false)
    navigate('/')
  }

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false)
        toggleBtnRef.current?.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [menuOpen])

  // Close dropdown when clicking outside
  useEffect(() => {
    const handle = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [])

  const categories = [
    { label: 'Development', slug: 'development' },
    { label: 'Design', slug: 'design' },
    { label: 'Writing', slug: 'writing' },
    { label: 'Marketing', slug: 'marketing' },
    { label: 'Video & Audio', slug: 'video' },
    { label: 'Music', slug: 'music' },
    { label: 'Translation', slug: 'translation' },
    { label: 'Business', slug: 'business' },
  ]

  return (
    <header className="app-header" style={{
      background: 'rgba(18, 20, 18, 0.95)',
      backdropFilter: 'blur(20px)',
      borderBottom: '1px solid rgba(255,255,255,0.07)',
      position: 'sticky',
      top: 0,
      zIndex: 100,
    }}>
    <nav aria-label="Primary">
      <div className="container navbar-inner">
        {/* Logo */}
        <Link to="/" aria-label="BazaarWork home" aria-current={current(path === '/')} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexShrink: 0, minHeight: 44, minWidth: 44 }}>
          <BrandMark size={34} />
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
              aria-label="Search for any service"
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
          <Link to="/browse" className="btn btn-ghost" style={{ fontSize: 14, padding: '8px 14px' }} aria-current={current(browseActive)}>
            Browse
          </Link>
          <Link to={user ? '/post-gig' : '/login'} className="btn btn-ghost" style={{ fontSize: 14, padding: '8px 14px' }} aria-current={current(sellActive)}>
            Sell
          </Link>

          {user ? (
            <div ref={dropdownRef} style={{ position: 'relative' }}>
              {/* Avatar trigger */}
              <button
                onClick={() => setDropdownOpen(!dropdownOpen)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  background: dropdownOpen ? 'rgba(13, 110, 110,0.15)' : 'transparent',
                  border: '1px solid ' + (dropdownOpen ? 'var(--primary)' : 'var(--border)'),
                  borderRadius: 'var(--radius-sm)',
                  padding: '5px 10px 5px 5px',
                  cursor: 'pointer',
                  transition: 'all 0.15s',
                }}
              >
                <img
                  src={user.avatar}
                  alt={user.displayName}
                  style={{ width: 28, height: 28, borderRadius: '50%', border: '2px solid var(--primary)' }}
                />
                <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500, maxWidth: 90, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {user.username}
                </span>
                <ChevronDown size={13} color="var(--text-muted)" style={{ transform: dropdownOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
              </button>

              {/* Dropdown */}
              {dropdownOpen && (
                <div style={{
                  position: 'absolute',
                  top: 'calc(100% + 8px)',
                  right: 0,
                  width: 260,
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-md)',
                  boxShadow: '0 12px 40px rgba(0,0,0,0.5)',
                  zIndex: 200,
                  overflow: 'hidden',
                }}>
                  {/* Identity card */}
                  <div style={{ padding: '16px', borderBottom: '1px solid var(--border)', background: 'linear-gradient(135deg, rgba(13, 110, 110,0.12), rgba(45, 212, 191,0.04))' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                      <img src={user.avatar} alt={user.displayName} style={{ width: 44, height: 44, borderRadius: '50%', border: '2px solid var(--primary)' }} />
                      <div style={{ minWidth: 0 }}>
                        <p style={{ fontWeight: 600, fontSize: 14, marginBottom: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user.displayName}</p>
                        <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>@{user.username}</p>
                      </div>
                    </div>
                    {/* Masked Pi ID — styled like a payment card chip */}
                    <div style={{
                      background: 'linear-gradient(135deg, rgba(13, 110, 110,0.3), rgba(45, 212, 191,0.15))',
                      border: '1px solid rgba(13, 110, 110,0.4)',
                      borderRadius: 8,
                      padding: '8px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}>
                      <div>
                        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 3, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Pi Identity</p>
                        <p style={{ fontSize: 13, fontFamily: 'monospace', color: 'var(--primary-light)', fontWeight: 600, letterSpacing: '0.04em' }}>
                          {maskPiUid(user.piUid)}
                        </p>
                      </div>
                      <div style={{
                        width: 28,
                        height: 28,
                        background: 'linear-gradient(135deg, #0D6E6E, #2DD4BF)',
                        borderRadius: '50%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 14,
                        fontFamily: 'Georgia, serif',
                        fontStyle: 'italic',
                        color: 'white',
                      }}><User size={15} /></div>
                    </div>
                  </div>

                  {/* Nav items */}
                  <div style={{ padding: '6px' }}>
                    <Link
                      to="/dashboard" aria-current={current(path === '/dashboard')}
                      onClick={() => setDropdownOpen(false)}
                      style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 'var(--radius-sm)', color: 'var(--text-primary)', fontSize: 13, transition: 'background 0.15s' }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.05)')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'none')}
                    >
                      <LayoutDashboard size={15} color="var(--primary-light)" /> Dashboard
                    </Link>
                    <Link
                      to={`/seller/${user.id}`}
                      onClick={() => setDropdownOpen(false)}
                      style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 'var(--radius-sm)', color: 'var(--text-primary)', fontSize: 13, transition: 'background 0.15s' }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.05)')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'none')}
                    >
                      <User size={15} color="var(--text-muted)" /> My Profile
                    </Link>
                    <Link
                      to="/saved" aria-current={current(path === '/saved')}
                      onClick={() => setDropdownOpen(false)}
                      style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 'var(--radius-sm)', color: 'var(--text-primary)', fontSize: 13, transition: 'background 0.15s' }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.05)')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'none')}
                    >
                      <Bookmark size={15} color="#E0A458" /> Saved Gigs
                    </Link>
                    {!user.isFreelancer && (
                      <Link
                        to="/onboarding" aria-current={current(path === '/onboarding')}
                        onClick={() => setDropdownOpen(false)}
                        style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 'var(--radius-sm)', color: 'var(--text-primary)', fontSize: 13, transition: 'background 0.15s' }}
                        onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.05)')}
                        onMouseLeave={(e) => (e.currentTarget.style.background = 'none')}
                      >
                        <Briefcase size={15} color="var(--accent)" /> Become a Seller
                      </Link>
                    )}
                    <div style={{ borderTop: '1px solid var(--border)', margin: '6px 0' }} />
                    <button
                      onClick={handleSignOut}
                      style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 'var(--radius-sm)', color: 'var(--error)', fontSize: 13, background: 'none', border: 'none', cursor: 'pointer', transition: 'background 0.15s', textAlign: 'left' }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(239,68,68,0.08)')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'none')}
                    >
                      <LogOut size={15} /> Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <Link to="/login" className="btn btn-primary" style={{ fontSize: 14 }} aria-current={current(loginActive)}>
              Sign In
            </Link>
          )}
        </div>

        {/* Mobile menu toggle */}
        <button
          ref={toggleBtnRef}
          type="button"
          className="btn btn-ghost nav-mobile-toggle"
          style={{ padding: '8px 10px', marginLeft: 'auto', minWidth: 44, minHeight: 44, justifyContent: 'center' }}
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Toggle menu"
          aria-expanded={menuOpen}
          aria-controls="mobile-nav-menu"
        >
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <nav id="mobile-nav-menu" className="nav-mobile-menu" aria-label="Mobile navigation">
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
                aria-label="Search for any service"
                style={{
                  background: 'none',
                  border: 'none',
                  outline: 'none',
                  color: 'var(--text-primary)',
                  fontSize: 14,
                  padding: '11px 12px',
                  minHeight: 44,
                  boxSizing: 'border-box',
                  flex: 1,
                  width: '100%',
                  minWidth: 0,
                }}
              />
              <button type="submit" className="btn btn-primary" style={{ borderRadius: 0, padding: '11px 16px', fontSize: 13, minHeight: 44, minWidth: 44 }}>
                Go
              </button>
            </div>
          </form>
          <Link to="/browse" className="btn btn-ghost" style={{ justifyContent: 'flex-start', fontSize: 14 }} onClick={() => setMenuOpen(false)} aria-current={current(browseActive)}>
            Browse Gigs
          </Link>
          <Link to={user ? '/post-gig' : '/login'} className="btn btn-ghost" style={{ justifyContent: 'flex-start', fontSize: 14 }} onClick={() => setMenuOpen(false)} aria-current={current(sellActive)}>
            Sell a Service
          </Link>
          {user ? (
            <>
              {/* Mobile identity chip */}
              <div style={{ padding: '10px 0', borderBottom: '1px solid var(--border)', marginBottom: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <img src={user.avatar} alt={user.displayName} style={{ width: 36, height: 36, borderRadius: '50%', border: '2px solid var(--primary)' }} />
                  <div>
                    <p style={{ fontSize: 13, fontWeight: 600 }}>{user.displayName}</p>
                    <p style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'monospace' }}>{maskPiUid(user.piUid)}</p>
                  </div>
                </div>
              </div>
              <Link to="/dashboard" aria-current={current(path === '/dashboard')} className="btn btn-outline" style={{ justifyContent: 'center', fontSize: 14 }} onClick={() => setMenuOpen(false)}>
                Dashboard
              </Link>
              <Link to={`/seller/${user.id}`} className="btn btn-ghost" style={{ justifyContent: 'center', fontSize: 14 }} onClick={() => setMenuOpen(false)}>
                My Profile
              </Link>
              <button className="btn btn-primary" style={{ justifyContent: 'center', fontSize: 14 }} onClick={handleSignOut}>
                <LogOut size={15} /> Sign Out
              </button>
            </>
          ) : loginActive ? null : (
            <Link to="/login" className="btn btn-primary" style={{ justifyContent: 'center', fontSize: 14 }} onClick={() => setMenuOpen(false)} aria-current={current(loginActive)}>
              Sign In with Pi
            </Link>
          )}
        </nav>
      )}

      {/* Category bar */}
      <div style={{
        borderTop: '1px solid rgba(255,255,255,0.04)',
        background: 'rgba(25, 28, 25, 0.8)',
      }}>
        <div className="container nav-categories">
          {categories.map((cat) => (
            <Link
              key={cat.slug}
              to={`/browse/${cat.slug}`}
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
              {cat.label}
            </Link>
          ))}
        </div>
      </div>
    </nav>
    </header>
  )
}
