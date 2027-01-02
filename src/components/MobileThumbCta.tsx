import { useEffect, useState, type ReactNode } from 'react'
import { watchKeyboard, type KeyboardDocument, type KeyboardWindow } from '../lib/keyboard'

/** Reuses the sticky thumb-zone bar from the gig detail page and hides it while typing. */
export default function MobileThumbCta({ children, className = '' }: { children: ReactNode; className?: string }) {
  const [keyboardOpen, setKeyboardOpen] = useState(false)

  useEffect(() => watchKeyboard(
    window as unknown as KeyboardWindow,
    document as unknown as KeyboardDocument,
    setKeyboardOpen,
  ), [])

  const classes = ['mobile-thumb-cta', 'page-mobile-thumb-cta', className, keyboardOpen ? 'keyboard-hidden' : '']
    .filter(Boolean).join(' ')
  return <div className={classes}>{children}</div>
}
