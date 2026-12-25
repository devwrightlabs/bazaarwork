import { initDb, pool, db } from './db'
import { users, gigs, type GigPackages } from '../shared/schema'
import type { PortfolioItem } from '../shared/marketplace'
import { sql } from 'drizzle-orm'
import { pathToFileURL } from 'node:url'

type SeedSeller = {
  username: string
  displayName: string
  avatar: string
  level: string
  country: string
  bio: string
  completedOrders: number
  responseTime: string
  skills: string[]
  foundingFreelancer: boolean
  verifiedSkills: string[]
  portfolio: PortfolioItem[]
  rating: number
  shopName: string
}

const sellers: SeedSeller[] = [
  {
    username: 'alexrivera',
    displayName: 'Alex Rivera',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Alex',
    level: 'New',
    country: 'Philippines',
    bio: 'Full-stack developer with 5+ years building Web3 and blockchain apps. Pi Network enthusiast since Day 1.',
    completedOrders: 0,
    responseTime: '1 hour',
    skills: ['React', 'Node.js', 'Solidity', 'TypeScript'],
    foundingFreelancer: true,
    verifiedSkills: ['Pi SDK Auth & Payments', 'React & TypeScript', 'Node.js & PostgreSQL'],
    portfolio: [
      { id: 'pf_alex_1', title: 'PiSwap Decentralized Exchange', description: 'Non-custodial Pi token swap with instant Pi Browser authentication and live pool analytics.', category: 'Development', imageUrl: 'https://images.unsplash.com/photo-1639762681485-074b7f938ba0?w=800&q=80', linkUrl: 'https://bazaarwork-app.pages.dev' },
      { id: 'pf_alex_2', title: 'Pioneer Escrow Checkout SDK', description: 'Drop-in milestone escrow widget used by 14 Pi ecosystem storefronts.', category: 'Development', imageUrl: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=800&q=80', linkUrl: 'https://bazaarwork-app.pages.dev' },
    ],
    rating: 0,
    shopName: 'Rivera Web3 Studio',
  },
  {
    username: 'priyasharma',
    displayName: 'Priya Sharma',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Priya',
    level: 'New',
    country: 'India',
    bio: 'UI/UX designer crafting clean, modern interfaces for crypto and fintech products.',
    completedOrders: 0,
    responseTime: '2 hours',
    skills: ['Figma', 'Webflow', 'Branding', 'UI/UX'],
    foundingFreelancer: true,
    verifiedSkills: ['Figma Design Systems', 'Crypto Wallet UX', 'Brand Identity'],
    portfolio: [
      { id: 'pf_priya_1', title: 'Lumina Pi Mobile Wallet Redesign', description: 'End-to-end mobile UX refresh increasing checkout conversion by 34%.', category: 'Design', imageUrl: 'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=800&q=80', linkUrl: 'https://bazaarwork-app.pages.dev' },
      { id: 'pf_priya_2', title: 'Pi Bazaar Brand System', description: 'Logo, color tokens, typography scale, and component library for Web3 commerce.', category: 'Design', imageUrl: 'https://images.unsplash.com/photo-1561070791-2526d30994b5?w=800&q=80', linkUrl: 'https://bazaarwork-app.pages.dev' },
    ],
    rating: 0,
    shopName: 'Pixel & Pi Design',
  },
  {
    username: 'marcochen',
    displayName: 'Marco Chen',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Marco',
    level: 'New',
    country: 'Taiwan',
    bio: 'Smart contract auditor and DeFi developer. Building secure blockchain apps.',
    completedOrders: 0,
    responseTime: '3 hours',
    skills: ['Solidity', 'Rust', 'Audit', 'DeFi'],
    foundingFreelancer: false,
    verifiedSkills: ['Smart Contract Security Audit', 'DeFi Tokenomics', 'Rust & Solidity'],
    portfolio: [
      { id: 'pf_marco_1', title: 'VaultPi Escrow Audit Report', description: 'Comprehensive formal review uncovering 3 critical reentrancy edge cases before mainnet launch.', category: 'Security', imageUrl: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=800&q=80', linkUrl: 'https://bazaarwork-app.pages.dev' },
    ],
    rating: 0,
    shopName: 'ChainGuard Audits',
  },
  {
    username: 'fatimaalrashid',
    displayName: 'Fatima Al-Rashid',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Fatima',
    level: 'New',
    country: 'UAE',
    bio: 'Content strategist and crypto copywriter. I make complex ideas simple and compelling.',
    completedOrders: 0,
    responseTime: '30 min',
    skills: ['Copywriting', 'SEO', 'Content Strategy', 'Web3'],
    foundingFreelancer: true,
    verifiedSkills: ['Web3 Whitepapers', 'Pi Ecosystem Growth', 'Technical Copywriting'],
    portfolio: [
      { id: 'pf_fatima_1', title: 'Pi Merchant Onboarding Playbook', description: 'Conversion-focused landing copy and 12-part Fireside launch series.', category: 'Writing', imageUrl: 'https://images.unsplash.com/photo-1471107340929-a87cd0f5b5f3?w=800&q=80', linkUrl: 'https://bazaarwork-app.pages.dev' },
      { id: 'pf_fatima_2', title: 'DeFi Protocol Launch Campaign', description: 'Grew Pioneer community from 400 to 12,000 active members in 6 weeks.', category: 'Marketing', imageUrl: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=800&q=80', linkUrl: 'https://bazaarwork-app.pages.dev' },
    ],
    rating: 0,
    shopName: 'Clarity Crypto Content',
  },
  {
    username: 'jamesokonkwo',
    displayName: 'James Okonkwo',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=James',
    level: 'New',
    country: 'Nigeria',
    bio: 'Mobile developer specializing in Pi apps and cross-platform solutions with Flutter.',
    completedOrders: 0,
    responseTime: '2 hours',
    skills: ['Flutter', 'Dart', 'React Native', 'iOS', 'Android'],
    foundingFreelancer: false,
    verifiedSkills: ['Flutter Cross-Platform', 'Pi Browser WebView', 'Mobile Performance'],
    portfolio: [
      { id: 'pf_james_1', title: 'PiPay Local Merchant App', description: 'Cross-platform Flutter point-of-sale app supporting instant QR Pi payments.', category: 'Mobile', imageUrl: 'https://images.unsplash.com/photo-1512941937669-90a1b58e7e9c?w=800&q=80', linkUrl: 'https://bazaarwork-app.pages.dev' },
    ],
    rating: 0,
    shopName: 'Okonkwo Mobile Labs',
  },
]

function mkPackages(base: number, days: number): GigPackages {
  return {
    basic: {
      name: 'Basic',
      description: 'A focused starter package to get you going.',
      price: base,
      deliveryDays: days,
      revisions: 1,
      features: ['1 concept', 'Core deliverable', `${days}-day delivery`],
    },
    standard: {
      name: 'Standard',
      description: 'The most popular option with more depth and revisions.',
      price: Math.round(base * 1.8),
      deliveryDays: days + 2,
      revisions: 3,
      features: ['Everything in Basic', 'Source files', 'Priority support', '3 revisions'],
    },
    pro: {
      name: 'Pro',
      description: 'The complete end-to-end solution with priority turnaround.',
      price: Math.round(base * 3),
      deliveryDays: days + 4,
      revisions: 10,
      features: ['Everything in Standard', 'Full source & IP ownership', 'Priority turnaround', '10 revisions + post-delivery support'],
    },
  }
}

const gigSeeds = [
  { sellerIdx: 0, title: 'Build a Full-Stack Pi Network dApp with React & Node.js', description: 'I will develop a complete decentralized application on Pi Network, including wallet integration, Pi SDK authentication, and custom smart contract interactions.', category: 'development', price: 50, rating: 0, reviewCount: 0, deliveryDays: 7, tags: ['Pi Network', 'React', 'Node.js', 'Web3'], image: 'https://images.unsplash.com/photo-1639762681485-074b7f938ba0?w=600&q=80', featured: true },
  { sellerIdx: 1, title: 'Design a Modern Crypto Wallet UI/UX in Figma', description: 'Professional UI/UX design for your Pi wallet or crypto app. Includes wireframes, full hi-fi mockups, and developer handoff.', category: 'design', price: 30, rating: 0, reviewCount: 0, deliveryDays: 4, tags: ['UI Design', 'Figma', 'Crypto', 'Wallet'], image: 'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=600&q=80', featured: true },
  { sellerIdx: 2, title: 'Smart Contract Audit & Security Review', description: 'Thorough security audit of your Solidity or Rust smart contracts. I will identify vulnerabilities, gas optimizations, and provide a detailed report.', category: 'development', price: 80, rating: 0, reviewCount: 0, deliveryDays: 5, tags: ['Smart Contract', 'Security', 'Solidity', 'Audit'], image: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=600&q=80', featured: false },
  { sellerIdx: 3, title: 'Write Compelling Web3 & Crypto Content', description: 'SEO-optimized blog posts, whitepapers, and landing page copy for your blockchain project. 100% original, no AI fluff.', category: 'writing', price: 15, rating: 0, reviewCount: 0, deliveryDays: 2, tags: ['Content Writing', 'Web3', 'SEO', 'Crypto'], image: 'https://images.unsplash.com/photo-1471107340929-a87cd0f5b5f3?w=600&q=80', featured: true },
  { sellerIdx: 4, title: 'Build a Cross-Platform Pi App with Flutter', description: 'Native-feel mobile app for Pi Network using Flutter. iOS, Android, and web from a single codebase with Pi SDK integration.', category: 'development', price: 60, rating: 0, reviewCount: 0, deliveryDays: 10, tags: ['Flutter', 'Mobile', 'Pi Network', 'Cross-Platform'], image: 'https://images.unsplash.com/photo-1512941937669-90a1b58e7e9c?w=600&q=80', featured: false },
  { sellerIdx: 1, title: 'Brand Identity Design for Your Pi Project', description: 'Complete branding package: logo, color palette, typography, and brand guidelines. Built for the Web3 era.', category: 'design', price: 45, rating: 0, reviewCount: 0, deliveryDays: 5, tags: ['Branding', 'Logo', 'Identity', 'Design'], image: 'https://images.unsplash.com/photo-1561070791-2526d30994b5?w=600&q=80', featured: false },
  { sellerIdx: 3, title: 'Pi Network Marketing Strategy & Community Growth', description: 'Full marketing playbook for your Pi project: social media strategy, community management, and growth hacking tactics.', category: 'marketing', price: 25, rating: 0, reviewCount: 0, deliveryDays: 3, tags: ['Marketing', 'Social Media', 'Community', 'Growth'], image: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=600&q=80', featured: false },
  { sellerIdx: 2, title: 'DeFi Protocol Architecture & Technical Consulting', description: 'Expert consulting for your DeFi project on Pi Network. Architecture review, tokenomics, and implementation roadmap.', category: 'development', price: 120, rating: 0, reviewCount: 0, deliveryDays: 3, tags: ['DeFi', 'Consulting', 'Architecture', 'Tokenomics'], image: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=600&q=80', featured: false },
]

export async function runSeed() {
  console.log('Clearing existing gigs and seeded sellers...')
  await db.execute(sql`TRUNCATE TABLE ${gigs} CASCADE`)
  // Remove previously seeded/dev-login users so re-seeding yields a clean demo.
  await db.execute(sql`DELETE FROM ${users} WHERE pi_uid LIKE 'mock_%' OR pi_uid LIKE 'seed_%'`)

  const sellerIds: string[] = []
  for (const s of sellers) {
    const piUid = `mock_${s.username}`
    const [row] = await db
      .insert(users)
      .values({
        piUid,
        username: s.username,
        displayName: s.displayName,
        avatar: s.avatar,
        bio: s.bio,
        country: s.country,
        isClient: true,
        isFreelancer: true,
        freelancerStatus: 'approved',
        shopName: s.shopName,
        foundingFreelancer: s.foundingFreelancer,
        skills: s.skills,
        verifiedSkills: s.verifiedSkills,
        portfolio: s.portfolio,
        responseTime: s.responseTime,
        level: s.level,
        sellerRating: s.rating,
        sellerReviewCount: 0,
        completedOrders: s.completedOrders,
      })
      .onConflictDoUpdate({
        target: users.piUid,
        set: { shopName: s.shopName, isFreelancer: true, freelancerStatus: 'approved' },
      })
      .returning()
    sellerIds.push(row.id)
  }

  for (const g of gigSeeds) {
    await db.insert(gigs).values({
      sellerId: sellerIds[g.sellerIdx],
      title: g.title,
      description: g.description,
      category: g.category,
      image: g.image,
      tags: g.tags,
      packages: mkPackages(g.price, g.deliveryDays),
      deliveryDays: g.deliveryDays,
      featured: g.featured,
      rating: g.rating,
      reviewCount: g.reviewCount,
    })
  }

  console.log(`Seeded ${sellers.length} sellers and ${gigSeeds.length} gigs.`)
}

// Standalone runner: only when executed directly (`tsx server/seed.ts` /
// `npm run seed:local`), never when imported by the server for auto-seed.
// Also require the entry filename to be seed.*: when bundled into dist-server/index.js,
// import.meta.url equals the bundle path, which would otherwise run the seed and exit the server.
const entryFile = process.argv[1] ? pathToFileURL(process.argv[1]).pathname : ''
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && entryFile.split(/[\\/]/).pop()?.startsWith('seed.')) {
  initDb()
    .then(runSeed)
    .then(async () => {
      if (pool) await pool.end()
      process.exit(0)
    })
    .catch(async (err) => {
      console.error('Seed failed:', err)
      if (pool) await pool.end()
      process.exit(1)
    })
}
