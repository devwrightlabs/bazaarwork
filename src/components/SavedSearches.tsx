import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { onAuthSessionInvalidated } from '../lib/authSync'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { BellRing, BookmarkPlus, Check, Pencil, RefreshCw, Search, Trash2, X } from 'lucide-react'
import { api } from '../lib/api'
import type { Category } from '../types'
import {
  MAX_SAVED_SEARCHES,
  defaultSearchName,
  describeFilters,
  findSavedSearchFor,
  hasActiveFilters,
  loadSavedSearches,
  markSavedSearchChecked,
  newMatchesSince,
  removeSavedSearch,
  renameSavedSearch,
  saveSearch,
  savedSearchPath,
  SAVED_SEARCHES_KEY,
  savedSearchesKey,
  writeSavedSearches,
  type SavedSearch,
  type SearchFilters,
} from '../lib/savedSearches'

type NewState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'done'; counts: Record<string, number> }

const tap: CSSProperties = { minHeight: 44, minWidth: 44 }

export function useSavedSearchUid(): string | null {
  const { user, loading, authSyncPending } = useAuth()
  return !loading && !authSyncPending && user && savedSearchesKey(user.piUid) ? user.piUid : null
}

function useSavedSearches(uid: string) {
  const [list, setList] = useState<SavedSearch[]>(() => loadSavedSearches(uid))
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === savedSearchesKey(uid) || e.key === SAVED_SEARCHES_KEY) setList(loadSavedSearches(uid))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [uid])
  return [list, setList] as const
}

function useNewMatches(list: SavedSearch[]) {
  const [state, setState] = useState<NewState>({ status: 'idle' })
  const runId = useRef(0)
  const controllerRef = useRef<AbortController | null>(null)
  const active = useRef(false)

  useLayoutEffect(() => {
    active.current = true
    const stop = () => {
      active.current = false
      runId.current++
      controllerRef.current?.abort()
      controllerRef.current = null
    }
    const unsubscribe = onAuthSessionInvalidated(stop)
    return () => {
      unsubscribe()
      stop()
    }
  }, [])

  const check = useCallback(async () => {
    if (!active.current) return
    controllerRef.current?.abort()
    controllerRef.current = null
    const id = ++runId.current
    if (list.length === 0) {
      setState({ status: 'done', counts: {} })
      return
    }
    const controller = new AbortController()
    controllerRef.current = controller
    setState({ status: 'loading' })
    try {
      const results = await Promise.all(
        list.map(async (s) => {
          if (controller.signal.aborted || !active.current) throw new DOMException('Aborted', 'AbortError')
          const gigs = await api.gigs({
            category: s.category || undefined,
            q: s.query || undefined,
            minBudget: s.minBudget > 0 ? s.minBudget : undefined,
            maxBudget: s.maxBudget < 500 ? s.maxBudget : undefined,
          }, controller.signal)
          return [s.id, newMatchesSince(gigs, s, s.lastCheckedAt).length] as const
        }),
      )
      if (id !== runId.current || !active.current) return
      setState({ status: 'done', counts: Object.fromEntries(results) })
    } catch {
      controller.abort()
      if (id === runId.current && active.current) setState({ status: 'error' })
    }
  }, [list])
  useEffect(() => {
    void check()
    return () => {
      runId.current++
      controllerRef.current?.abort()
      controllerRef.current = null
    }
  }, [check])
  return { state, recheck: check }
}

function useCategoryNames() {
  const [categories, setCategories] = useState<Category[]>([])
  useEffect(() => {
    let active = true
    api.categories().then((c) => { if (active) setCategories(c) }).catch(() => {})
    return () => { active = false }
  }, [])
  return useMemo(() => new Map(categories.map((c) => [c.slug, c.name])), [categories])
}

function newLabel(count: number): string {
  return count === 1 ? '1 new gig' : count + ' new gigs'
}

/** Compact chip rail shown at the top of /browse. */
type ChipsProps = { current: SearchFilters; refreshKey: number }

// Remount on account changes so lists, drafts, messages, and Undo never carry over.
export function SavedSearchChips(props: ChipsProps) {
  const uid = useSavedSearchUid()
  return uid ? <SavedSearchChipsForUser key={uid} uid={uid} {...props} /> : null
}

function SavedSearchChipsForUser({ current, refreshKey, uid }: ChipsProps & { uid: string }) {
  const [list, setList] = useSavedSearches(uid)
  const names = useCategoryNames()
  const { state } = useNewMatches(list)
  useEffect(() => { setList(loadSavedSearches(uid)) }, [refreshKey, setList, uid])
  if (list.length === 0) return null
  const currentSaved = findSavedSearchFor(current, list)
  return (
    <section className="saved-search-rail" aria-label="Saved searches">
      <span className="saved-search-rail-label">Saved searches</span>
      <div className="saved-search-rail-scroll">
        {list.map((s) => {
          const count = state.status === 'done' ? state.counts[s.id] ?? 0 : 0
          const active = currentSaved?.id === s.id
          return (
            <Link
              key={s.id}
              to={savedSearchPath(s)}
              className={'saved-search-chip' + (active ? ' is-active' : '')}
              aria-current={active ? 'true' : undefined}
              title={describeFilters(s, names.get(s.category)).join(' · ')}
            >
              <Search size={14} aria-hidden="true" />
              <span className="saved-search-chip-name">{s.name}</span>
              {count > 0 && <span className="saved-search-new" aria-label={newLabel(count) + ' since you last checked'}>{count} new</span>}
            </Link>
          )
        })}
      </div>
    </section>
  )
}

/** "Save this search" control for /browse, with inline naming and result states. */
type SaveButtonProps = {
  filters: SearchFilters
  categoryName?: string
  onChanged: () => void
}

export function SaveSearchButton(props: SaveButtonProps) {
  const uid = useSavedSearchUid()
  const { loading } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  if (uid) return <SaveSearchButtonForUser key={uid} uid={uid} {...props} />
  return (
    <div className="save-search">
      <button
        type="button"
        className="save-search-btn"
        style={tap}
        disabled={loading}
        onClick={() => navigate('/login', { state: { from: location.pathname + location.search } })}
      >
        <BookmarkPlus size={16} aria-hidden="true" /> Save this search
      </button>
      <span className="save-search-hint">Sign in with Pi to save searches.</span>
    </div>
  )
}

function SaveSearchButtonForUser({ filters, categoryName, onChanged, uid }: SaveButtonProps & { uid: string }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const [saved, setSaved] = useState(() => Boolean(findSavedSearchFor(filters, loadSavedSearches(uid))))
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    setSaved(Boolean(findSavedSearchFor(filters, loadSavedSearches(uid))))
    setMessage(null)
    setOpen(false)
  }, [filters.category, filters.query, filters.minBudget, filters.maxBudget, filters.sort, filters.minRating, filters.deliveryDays, uid])

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  const active = hasActiveFilters(filters)

  const start = () => {
    setName(defaultSearchName(filters, categoryName))
    setMessage(null)
    setOpen(true)
  }

  const confirm = (e: React.FormEvent) => {
    e.preventDefault()
    const result = saveSearch(uid, filters, { name, categoryName })
    if (result.ok) {
      setSaved(true)
      setOpen(false)
      setMessage({
        kind: 'success',
        text: result.duplicate
          ? 'This search is already saved as "' + result.search.name + '".'
          : 'Saved "' + result.search.name + '". We will show how many new gigs match next time.',
      })
      onChanged()
      return
    }
    setMessage({
      kind: 'error',
      text:
        result.reason === 'limit'
          ? 'You already have ' + MAX_SAVED_SEARCHES + ' saved searches. Remove one on the Saved page to add another.'
          : result.reason === 'empty'
            ? 'Choose a category, search, or filter before saving.'
            : 'Could not save this search on this device. Check that browser storage is available, then try again.',
    })
  }

  return (
    <div className="save-search">
      {!open ? (
        <button
          type="button"
          className="save-search-btn"
          style={tap}
          onClick={start}
          disabled={!active || saved}
          aria-describedby={!active ? 'save-search-hint' : undefined}
        >
          {saved ? <Check size={16} aria-hidden="true" /> : <BookmarkPlus size={16} aria-hidden="true" />}
          {saved ? 'Search saved' : 'Save this search'}
        </button>
      ) : (
        <form className="save-search-form" onSubmit={confirm}>
          <label htmlFor="save-search-name" className="save-search-label">Name this search</label>
          <input
            id="save-search-name"
            ref={inputRef}
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
            style={tap}
          />
          <div className="save-search-actions">
            <button type="submit" className="btn btn-primary" style={tap}>Save search</button>
            <button type="button" className="save-search-cancel" style={tap} onClick={() => setOpen(false)}>
              <X size={16} aria-hidden="true" /> Cancel
            </button>
          </div>
        </form>
      )}
      {!active && !open && (
        <span id="save-search-hint" className="save-search-hint">Pick a category, search, or filter to save it.</span>
      )}
      {message && (
        <p role={message.kind === 'error' ? 'alert' : 'status'} className={'save-search-msg is-' + message.kind}>
          {message.text}
        </p>
      )}
    </div>
  )
}

/** Full "Saved searches" section for the Saved page. */
export function SavedSearchesSection() {
  const uid = useSavedSearchUid()
  if (uid) return <SavedSearchesSectionForUser key={uid} uid={uid} />
  return (
    <section className="saved-searches-section" aria-labelledby="saved-searches-heading">
      <div className="saved-searches-head">
        <div>
          <h2 id="saved-searches-heading" style={{ fontSize: 20, fontWeight: 700 }}>Saved searches</h2>
          <p className="saved-searches-lead">Sign in with Pi to see your saved searches.</p>
        </div>
      </div>
    </section>
  )
}

function SavedSearchesSectionForUser({ uid }: { uid: string }) {
  const [list, setList] = useSavedSearches(uid)
  const names = useCategoryNames()
  const { state, recheck } = useNewMatches(list)
  const [editing, setEditing] = useState<string | null>(null)
  const [draftName, setDraftName] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [removed, setRemoved] = useState<SavedSearch | null>(null)

  const totalNew = state.status === 'done' ? Object.values(state.counts).reduce((a, b) => a + b, 0) : 0

  const remove = (s: SavedSearch) => {
    setList(removeSavedSearch(uid, s.id))
    setRemoved(s)
    setNotice('Removed "' + s.name + '".')
  }

  const undoRemove = () => {
    if (!removed) return
    const current = loadSavedSearches(uid)
    if (current.length >= MAX_SAVED_SEARCHES) {
      setNotice('Could not restore "' + removed.name + '" because you already have ' + MAX_SAVED_SEARCHES + ' saved searches.')
      return
    }
    if (writeSavedSearches(uid, [removed, ...current.filter((s) => s.id !== removed.id)])) {
      setList(loadSavedSearches(uid))
      setNotice('Restored "' + removed.name + '".')
    } else {
      setNotice('Could not restore "' + removed.name + '" on this device.')
    }
    setRemoved(null)
  }

  const saveRename = (e: React.FormEvent, id: string) => {
    e.preventDefault()
    setList(renameSavedSearch(uid, id, draftName))
    setEditing(null)
  }

  return (
    <section className="saved-searches-section" aria-labelledby="saved-searches-heading">
      <div className="saved-searches-head">
        <div>
          <h2 id="saved-searches-heading" style={{ fontSize: 20, fontWeight: 700 }}>Saved searches</h2>
          <p className="saved-searches-lead">
            Tired of re-typing the same filters? Save a search once, then reopen it in one tap and see which matching gigs are new since your last visit.
          </p>
        </div>
        {list.length > 0 && (
          <button type="button" className="save-search-btn" style={tap} onClick={() => void recheck()} disabled={state.status === 'loading'}>
            <RefreshCw size={16} aria-hidden="true" /> Check for new gigs
          </button>
        )}
      </div>

      {list.length > 0 && state.status === 'loading' && (
        <p role="status" className="saved-searches-status">Checking your saved searches for new gigs…</p>
      )}
      {list.length > 0 && state.status === 'done' && (
        <p role="status" className="saved-searches-status">
          {totalNew > 0
            ? newLabel(totalNew) + ' across your saved searches since you last checked.'
            : 'No new gigs since you last checked your saved searches.'}
        </p>
      )}
      {state.status === 'error' && list.length > 0 && (
        <div role="alert" className="saved-searches-error">
          Couldn't check for new gigs. Your saved searches are still here.
          <button type="button" className="save-search-btn" style={tap} onClick={() => void recheck()}>Try again</button>
        </div>
      )}

      {notice && (
        <p role="status" className="saved-searches-status">
          {notice}
          {removed && (
            <button type="button" className="saved-search-link-btn" style={tap} onClick={undoRemove}>Undo</button>
          )}
        </p>
      )}

      {list.length === 0 ? (
        <div className="saved-searches-empty">
          <BellRing size={32} aria-hidden="true" style={{ opacity: 0.5 }} />
          <h3 style={{ fontSize: 16, margin: '8px 0 8px' }}>No saved searches yet</h3>
          <p>Set filters on Browse, then tap Save this search.</p>
          <Link to="/browse" className="btn btn-primary" style={{ ...tap, display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 24px' }}>
            <Search size={15} aria-hidden="true" /> Browse gigs
          </Link>
        </div>
      ) : (
        <ul className="saved-searches-list">
          {list.map((s) => {
            const count = state.status === 'done' ? state.counts[s.id] ?? 0 : 0
            const parts = describeFilters(s, names.get(s.category))
            return (
              <li key={s.id} className="saved-search-card">
                {editing === s.id ? (
                  <form className="save-search-form" onSubmit={(e) => saveRename(e, s.id)}>
                    <label className="save-search-label" htmlFor={'rename-' + s.id}>Search name</label>
                    <input id={'rename-' + s.id} value={draftName} maxLength={80} onChange={(e) => setDraftName(e.target.value)} style={tap} autoFocus />
                    <div className="save-search-actions">
                      <button type="submit" className="btn btn-primary" style={tap}>Save name</button>
                      <button type="button" className="save-search-cancel" style={tap} onClick={() => setEditing(null)}>Cancel</button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="saved-search-card-main">
                      <div className="saved-search-card-title">
                        <span>{s.name}</span>
                        {count > 0 && <span className="saved-search-new">{newLabel(count)}</span>}
                      </div>
                      <div className="saved-search-parts">
                        {parts.map((p) => <span key={p} className="saved-search-part">{p}</span>)}
                      </div>
                      <div className="saved-search-meta">
                        Last checked {new Date(s.lastCheckedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                      </div>
                    </div>
                    <div className="saved-search-card-actions">
                      <Link
                        to={savedSearchPath(s)}
                        className="btn btn-primary"
                        style={{ ...tap, display: 'inline-flex', alignItems: 'center' }}
                        onClick={() => markSavedSearchChecked(uid, s.id)}
                      >
                        {count > 0 ? 'See ' + newLabel(count) : 'Open search'}
                      </Link>
                      <button
                        type="button"
                        className="saved-search-icon-btn"
                        style={tap}
                        aria-label={'Rename saved search ' + s.name}
                        onClick={() => { setEditing(s.id); setDraftName(s.name) }}
                      >
                        <Pencil size={16} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="saved-search-icon-btn"
                        style={tap}
                        aria-label={'Remove saved search ' + s.name}
                        onClick={() => remove(s)}
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {list.length > 0 && (
        <p className="saved-searches-foot">{list.length} of {MAX_SAVED_SEARCHES} saved searches · stored on this device for your account</p>
      )}
    </section>
  )
}

