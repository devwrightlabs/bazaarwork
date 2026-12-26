import { detectChatSafetyRisks } from '../../shared/orderTrust'

export default function ChatSafetyBanner({
  text,
  incoming = [],
  dismissed,
  onDismiss,
}: {
  text: string
  incoming?: string[]
  dismissed: boolean
  onDismiss: () => void
}) {
  const combined = [text, ...incoming].join('\n')
  let result
  try {
    result = detectChatSafetyRisks(combined)
  } catch {
    return null
  }
  if (dismissed || !result.risky) return null
  return (
    <div
      role="alert"
      style={{
        marginBottom: 10,
        padding: 12,
        borderRadius: 10,
        background: '#FEF3C7',
        color: '#92400E',
        border: '1px solid #D97706',
        fontSize: 13,
        lineHeight: 1.45,
      }}
    >
      {result.messages.map((message) => (
        <p key={message} style={{ margin: 0, marginBottom: 6 }}>{message}</p>
      ))}
      <button
        type="button"
        onClick={onDismiss}
        style={{
          minHeight: 44,
          minWidth: 44,
          marginTop: 4,
          padding: '8px 12px',
          borderRadius: 8,
          border: '1px solid #92400E',
          background: 'transparent',
          color: '#92400E',
          fontSize: 13,
          cursor: 'pointer',
        }}
      >
        Keep chatting here
      </button>
    </div>
  )
}
