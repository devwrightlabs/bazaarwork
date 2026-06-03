export interface Gig {
  id: string
  title: string
  description: string
  category: string
  seller: Seller
  price: number
  rating: number
  reviewCount: number
  deliveryDays: number
  tags: string[]
  image: string
  featured?: boolean
}

export interface Seller {
  id: string
  name: string
  avatar: string
  level: 'New' | 'Rising' | 'Top Rated' | 'Pro'
  country: string
  bio: string
  completedOrders: number
  responseTime: string
  skills: string[]
  rating: number
}

export interface Category {
  id: string
  name: string
  icon: string
  gigCount: number
  slug: string
}

export interface Order {
  id: string
  gig: Gig
  seller: Seller
  status: 'pending' | 'in_progress' | 'delivered' | 'completed' | 'cancelled'
  price: number
  createdAt: string
  deliveryDate: string
}

export interface Review {
  id: string
  author: string
  avatar: string
  rating: number
  comment: string
  date: string
}
