import { useEffect, useRef, useState } from 'react'
import { X, Send, Paperclip, FileText, Trash2, MessageSquare } from 'lucide-react'
import { api, ApiError } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import ChatSafetyBanner from './ChatSafetyBanner'
import type { InquiryAttachment, InquiryMessage } from '../types'
import { findExistingInquiry } from '../lib/inquiryDraft'
import { safeStoredInquiryAttachments } from '../../shared/inquiryAttachments'

interface Props {
  sellerId: string
  sellerName: string
  sellerAvatar?: string
  gigId?: string
  gigTitle?: string
  existingInquiryId?: string
  initialMessage?: string
  onClose: () => void
}

// Second layer: even if a server response still carries an unsafe stored
// attachment link, never render it as a tappable link.
function withSafeMessageAttachments(m: InquiryMessage): InquiryMessage {
  return { ...m, attachments: safeStoredInquiryAttachments(m.attachments) }
}

export default function InquiryChatDrawer({
  sellerId,
  sellerName,
  sellerAvatar,
  gigId,
  gigTitle,
  existingInquiryId,
  initialMessage,
  onClose,
}: Props) {
  const { user } = useAuth()
  const [inquiryId, setInquiryId] = useState<string | null>(existingInquiryId ?? null)
  const [messages, setMessages] = useState<InquiryMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [body, setBody] = useState(initialMessage ?? '')
  const [safetyDismissed, setSafetyDismissed] = useState(false)
  const [attachments, setAttachments] = useState<InquiryAttachment[]>([])
  const [sending, setSending] = useState(false)
  const [redactedNotice, setRedactedNotice] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const endRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let active = true
    ;(async () => {
      setLoading(true)
      setError(null)
      try {
        let id = existingInquiryId ?? null
        if (!id && user) {
          // Look up an existing thread only. Opening the chat must not create one.
          const list = await api.inquiries()
          id = findExistingInquiry(list.inquiries, { userId: user.id, sellerId, gigId })?.id ?? null
        }
        if (!active) return
        setInquiryId(id)
        if (!id) {
          setMessages([])
          return
        }
        const thread = await api.inquiryMessages(id)
        if (active) setMessages(thread.messages.map(withSafeMessageAttachments))
      } catch (e) {
        if (active) setError(e instanceof ApiError ? e.message : 'Could not load conversation.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [sellerId, gigId, existingInquiryId, user?.id])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length])

  const handleFileSelect = (files: FileList | null) => {
    if (!files || files.length === 0) return
    setError(null)
    const remaining = 3 - attachments.length
    const list = Array.from(files).slice(0, remaining)
    for (const file of list) {
      if (file.size > 140 * 1024) {
        setError(`"${file.name}" exceeds the 140 KB inline brief limit. Attach a smaller brief or share a link in your message.`)
        continue
      }
      const reader = new FileReader()
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : ''
        if (!dataUrl) return
        setAttachments((prev) => [
          ...prev,
          {
            name: file.name,
            mimeType: file.type || 'application/octet-stream',
            size: file.size,
            url: dataUrl,
          },
        ])
      }
      reader.readAsDataURL(file)
    }
    if (fileRef.current) fileRef.current.value = ''
  }

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!inquiryId && !user) return
    // Wait for the existing-thread lookup. A late lookup would otherwise reset
    // the drawer and hide a message that was just sent.
    if (loading) return
    if (!body.trim() && attachments.length === 0) return
    setSending(true)
    setError(null)
    try {
      const text = body.trim() || `Attached ${attachments.map((a) => a.name).join(', ')}`
      let threadId = inquiryId
      let message
      let contactRedacted = false
      if (!threadId) {
        // Create the thread only when the buyer presses send.
        const started = await api.startInquiry({ sellerId, gigId, message: text, attachments })
        threadId = started.inquiry.id
        setInquiryId(threadId)
        message = started.message
        contactRedacted = Boolean(started.contactRedacted)
        if (!message) {
          const sent = await api.sendInquiryMessage(threadId, text, attachments)
          message = sent.message
          contactRedacted = Boolean(sent.contactRedacted)
        }
      } else {
        const sent = await api.sendInquiryMessage(threadId, text, attachments)
        message = sent.message
        contactRedacted = Boolean(sent.contactRedacted)
      }
        if (contactRedacted) setRedactedNotice(true)
      if (message) setMessages((prev) => [...prev, withSafeMessageAttachments(message!)])
        if (contactRedacted) setRedactedNotice(true)
      setBody('')
      setAttachments([])
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to send message.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: 'rgba(10, 12, 11, 0.72)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        justifyContent: 'flex-end',
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 440,
          height: '100%',
          background: 'var(--bg-card)',
          borderLeft: '1px solid var(--border)',
          display: 'flex',
          flexDirection: 'column',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ padding: '16px 18px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            {sellerAvatar ? (
              <img src={sellerAvatar} alt={sellerName} style={{ width: 38, height: 38, borderRadius: '50%' }} />
            ) : (
              <div style={{ width: 38, height: 38, borderRadius: '50%', background: 'rgba(13, 110, 110,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <MessageSquare size={18} color="var(--primary-light)" />
              </div>
            )}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {sellerName}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {gigTitle ? `Pre-booking: ${gigTitle}` : 'Pre-Booking Chat & Briefs'}
              </div>
            </div>
          </div>
          <button type="button" onClick={onClose} className="btn btn-outline" style={{ padding: '6px 8px' }} aria-label="Close chat">
            <X size={16} />
          </button>
        </div>

        {/* Messages */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {loading ? (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24, fontSize: 13 }}>Loading conversation…</div>
          ) : messages.length === 0 ? (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 28, fontSize: 13, lineHeight: 1.6 }}>
              <MessageSquare size={28} style={{ margin: '0 auto 10px', opacity: 0.6 }} />
              Ask {sellerName} about scope, timeline, or custom milestones before booking. You can also attach a project brief or reference file below.
            </div>
          ) : (
            messages.map((m) => {
              const mine = m.senderId === user?.id
              return (
                <div
                  key={m.id}
                  style={{
                    alignSelf: mine ? 'flex-end' : 'flex-start',
                    maxWidth: '84%',
                    background: mine ? 'rgba(13, 110, 110, 0.24)' : 'rgba(255, 255, 255, 0.05)',
                    border: mine ? '1px solid rgba(217, 145, 59, 0.45)' : '1px solid var(--border)',
                    borderRadius: 12,
                    padding: '10px 13px',
                  }}
                >
                  <div style={{ fontSize: 13, lineHeight: 1.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{m.body}</div>
                  {safeStoredInquiryAttachments(m.attachments).length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
                      {safeStoredInquiryAttachments(m.attachments).map((att, idx) => (
                        <a
                          key={idx}
                          href={att.url}
                          download={att.name}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            fontSize: 12,
                            color: 'var(--accent)',
                            padding: '5px 8px',
                            borderRadius: 8,
                            background: 'rgba(245, 166, 35, 0.1)',
                            border: '1px solid rgba(245, 166, 35, 0.3)',
                            textDecoration: 'none',
                          }}
                        >
                          <FileText size={13} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{att.name}</span>
                          <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>({Math.max(1, Math.round(att.size / 1024))} KB)</span>
                        </a>
                      ))}
                    </div>
                  )}
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4, textAlign: mine ? 'right' : 'left' }}>
                    {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
              )
            })
          )}
          <div ref={endRef} />
        </div>

        <div style={{ padding: '0 14px' }}>
          <ChatSafetyBanner
            text={body}
            incoming={messages.map((m) => m.body)}
            dismissed={safetyDismissed}
            onDismiss={() => setSafetyDismissed(true)}
          />
        </div>

        {/* Composer */}
        <form onSubmit={sendMessage} style={{ padding: 14, borderTop: '1px solid var(--border)', background: 'var(--bg-dark)' }}>
          {redactedNotice && (
          <div style={{ padding: '8px 14px', background: 'rgba(217, 145, 59, 0.12)', borderTop: '1px solid rgba(217, 145, 59, 0.25)', fontSize: 12, color: 'var(--accent)' }}>
            Contact details were masked automatically — keep chat in BazaarWork until order completion for escrow protection.
          </div>
        )}
        {error && (
            <div style={{ fontSize: 12, color: 'var(--error)', marginBottom: 8 }}>{error}</div>
          )}
          {attachments.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
              {attachments.map((att, idx) => (
                <span
                  key={idx}
                  className="badge"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(13, 110, 110,0.18)', fontSize: 12 }}
                >
                  <FileText size={11} /> {att.name}
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                    style={{ background: 'none', border: 'none', color: 'var(--error)', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                    aria-label="Remove attachment"
                  >
                    <Trash2 size={11} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
            <input
              ref={fileRef}
              type="file"
              accept=".txt,.md,.pdf,.png,.jpg,.jpeg,.webp,.json,.csv"
              multiple
              style={{ display: 'none' }}
              onChange={(e) => handleFileSelect(e.target.files)}
            />
            <button
              type="button"
              className="btn btn-outline"
              style={{ padding: '10px 11px' }}
              title="Attach project brief or file (up to 140 KB)"
              onClick={() => fileRef.current?.click()}
              disabled={attachments.length >= 3}
            >
              <Paperclip size={16} />
            </button>
            <textarea
              className="input"
              rows={2}
              value={body}
              onChange={(e) => { setBody(e.target.value); setSafetyDismissed(false) }}
              placeholder="Write a message or describe your project brief…"
              style={{ flex: 1, resize: 'none', fontSize: 13 }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  void sendMessage(e as unknown as React.FormEvent)
                }
              }}
            />
            <button type="submit" className="btn btn-accent" style={{ padding: '10px 14px' }} disabled={loading || sending || (!body.trim() && attachments.length === 0)}>
              <Send size={16} />
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
