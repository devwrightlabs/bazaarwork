import type { ReactNode } from 'react'

/** Reuses the sticky thumb-zone bar from the gig detail page. */
export default function MobileThumbCta({ children }: { children: ReactNode }) {
  return <div className="mobile-thumb-cta page-mobile-thumb-cta">{children}</div>
}
