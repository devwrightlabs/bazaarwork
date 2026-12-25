export default function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      style={{ flexShrink: 0, display: 'block' }}
    >
      <defs>
        <linearGradient id="bwWarmGrad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F59E0B" />
          <stop offset="55%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#6C3CE1" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="9" fill="url(#bwWarmGrad)" />
      {/* Handle */}
      <path d="M13 13V10.5C13 9.4 13.9 8.5 15 8.5H21C22.1 8.5 23 9.4 23 10.5V13" stroke="#FFFBF2" strokeWidth="2.2" strokeLinecap="round" />
      {/* Briefcase / Marketplace body */}
      <rect x="7.5" y="13" width="21" height="14.5" rx="3.2" fill="#FFFBF2" fillOpacity="0.16" stroke="#FFFBF2" strokeWidth="2.1" />
      {/* Clasp / Escrow lock node */}
      <path d="M7.5 18.8H28.5" stroke="#FFFBF2" strokeWidth="1.8" strokeOpacity="0.85" />
      <rect x="15.5" y="16.5" width="5" height="4.8" rx="1.4" fill="#FFFBF2" />
    </svg>
  )
}
