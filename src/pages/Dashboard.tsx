import { useState } from 'react'
import { Link } from 'react-router-dom'
import { TrendingUp, ShoppingBag, Star, Clock, Plus, Eye, Edit2, MoreHorizontal } from 'lucide-react'
import { gigs } from '../data/mock'

type Tab = 'overview' | 'orders' | 'gigs' | 'earnings'

const mockOrders = [
  { id: 'o1', gig: gigs[0], status: 'in_progress', price: 90, buyer: 'Lucas M.', date: 'Jun 1, 2024' },
  { id: 'o2', gig: gigs[1], status: 'delivered', price: 54, buyer: 'Yuki T.', date: 'May 28, 2024' },
  { id: 'o3', gig: gigs[3], status: 'completed', price: 15, buyer: 'Carlos B.', date: 'May 20, 2024' },
]

const statusColors: Record<string, string> = {
  in_progress: 'var(--accent)',
  delivered: 'var(--primary-light)',
  completed: 'var(--success)',
  pending: 'var(--text-muted)',
  cancelled: 'var(--error)',
}

const statusLabels: Record<string, string> = {
  in_progress: 'In Progress',
  delivered: 'Delivered',
  completed: 'Completed',
  pending: 'Pending',
  cancelled: 'Cancelled',
}

export default function Dashboard() {
  const [tab, setTab] = useState<Tab>('overview')

  const totalEarned = mockOrders.filter(o => o.status === 'completed').reduce((sum, o) => sum + o.price, 0)
  const activeOrders = mockOrders.filter(o => o.status === 'in_progress').length
  const avgRating = 4.85

  return (
    <div className="container" style={{ paddingTop: 32, paddingBottom: 32 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 32, gap: 16, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 26, marginBottom: 4 }}>My Dashboard</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>Manage your orders, gigs, and earnings</p>
        </div>
        <Link to="/post-gig" className="btn btn-primary">
          <Plus size={16} /> Create New Gig
        </Link>
      </div>

      {/* Stats */}
      <div className="grid-stats-4" style={{ marginBottom: 32 }}>
        {[
          { label: 'Total Earned', value: `π ${totalEarned}`, icon: <TrendingUp size={20} color="var(--success)" />, change: '+12%' },
          { label: 'Active Orders', value: activeOrders, icon: <ShoppingBag size={20} color="var(--primary-light)" />, change: '' },
          { label: 'Avg Rating', value: `${avgRating} ★`, icon: <Star size={20} color="var(--accent)" fill="var(--accent)" />, change: '' },
          { label: 'Pending Review', value: '2', icon: <Clock size={20} color="var(--warning)" />, change: '' },
        ].map(stat => (
          <div key={stat.label} style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-md)',
            padding: '20px',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <div style={{ width: 40, height: 40, background: 'rgba(255,255,255,0.05)', borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {stat.icon}
              </div>
              {stat.change && (
                <span style={{ fontSize: 12, color: 'var(--success)', background: 'rgba(16,185,129,0.1)', padding: '2px 8px', borderRadius: 999 }}>
                  {stat.change}
                </span>
              )}
            </div>
            <p style={{ fontSize: 24, fontWeight: 700, marginBottom: 4, fontFamily: 'Space Grotesk' }}>{stat.value}</p>
            <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>{stat.label}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="scroll-row" style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--border)', marginBottom: 28 }}>
        {(['overview', 'orders', 'gigs', 'earnings'] as Tab[]).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            style={{
              padding: '10px 20px',
              fontSize: 14,
              fontWeight: 500,
              background: 'none',
              border: 'none',
              borderBottom: tab === t ? '2px solid var(--primary)' : '2px solid transparent',
              color: tab === t ? 'var(--primary-light)' : 'var(--text-secondary)',
              cursor: 'pointer',
              textTransform: 'capitalize',
              transition: 'all 0.2s',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {(tab === 'overview' || tab === 'orders') && (
        <div>
          <h2 style={{ fontSize: 18, marginBottom: 16 }}>Recent Orders</h2>
          <div className="table-wrap" style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-md)',
          }}>
            <table className="data-table">
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  {['Gig', 'Buyer', 'Status', 'Price', 'Date', ''].map(h => (
                    <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {mockOrders.map(order => (
                  <tr key={order.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <img src={order.gig.image} alt="" style={{ width: 40, height: 32, borderRadius: 6, objectFit: 'cover' }} />
                        <span style={{ fontSize: 13, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {order.gig.title}
                        </span>
                      </div>
                    </td>
                    <td style={{ padding: '14px 16px', fontSize: 13, color: 'var(--text-secondary)' }}>{order.buyer}</td>
                    <td style={{ padding: '14px 16px' }}>
                      <span style={{
                        fontSize: 12,
                        padding: '3px 10px',
                        borderRadius: 999,
                        color: statusColors[order.status],
                        background: `${statusColors[order.status]}18`,
                      }}>
                        {statusLabels[order.status]}
                      </span>
                    </td>
                    <td style={{ padding: '14px 16px', fontSize: 14, fontWeight: 600, color: 'var(--primary-light)' }}>
                      <span className="pi-symbol">π</span> {order.price}
                    </td>
                    <td style={{ padding: '14px 16px', fontSize: 13, color: 'var(--text-muted)' }}>{order.date}</td>
                    <td style={{ padding: '14px 16px' }}>
                      <button className="btn btn-ghost" style={{ padding: '6px 8px' }}><MoreHorizontal size={15} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'gigs' && (
        <div>
          <h2 style={{ fontSize: 18, marginBottom: 16 }}>My Gigs</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16 }}>
            {gigs.slice(0, 4).map(gig => (
              <div key={gig.id} style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-md)',
                overflow: 'hidden',
              }}>
                <img src={gig.image} alt={gig.title} style={{ width: '100%', height: 140, objectFit: 'cover' }} />
                <div style={{ padding: '14px' }}>
                  <p style={{ fontSize: 14, fontWeight: 500, marginBottom: 8, lineHeight: 1.4 }}>{gig.title}</p>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, color: 'var(--accent)' }}>
                      <Star size={12} fill="var(--accent)" />
                      {gig.rating.toFixed(1)}
                      <span style={{ color: 'var(--text-muted)' }}>({gig.reviewCount})</span>
                    </div>
                    <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--primary-light)' }}>
                      <span className="pi-symbol">π</span> {gig.price}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                    <Link to={`/gig/${gig.id}`} className="btn btn-ghost" style={{ flex: 1, justifyContent: 'center', padding: '7px', fontSize: 13 }}>
                      <Eye size={13} /> Preview
                    </Link>
                    <button className="btn btn-outline" style={{ flex: 1, justifyContent: 'center', padding: '7px', fontSize: 13 }}>
                      <Edit2 size={13} /> Edit
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'earnings' && (
        <div>
          <h2 style={{ fontSize: 18, marginBottom: 16 }}>Earnings Overview</h2>
          <div className="grid-earnings-2">
            <div style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-md)',
              padding: 24,
            }}>
              <p style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 8 }}>Total Lifetime Earnings</p>
              <p style={{ fontSize: 36, fontWeight: 700, color: 'var(--primary-light)', fontFamily: 'Space Grotesk' }}>
                <span className="pi-symbol">π</span> 2,847
              </p>
              <p style={{ color: 'var(--success)', fontSize: 13, marginTop: 8 }}>+18% from last month</p>
            </div>
            <div style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-md)',
              padding: 24,
            }}>
              <p style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 8 }}>Available to Withdraw</p>
              <p style={{ fontSize: 36, fontWeight: 700, color: 'var(--success)', fontFamily: 'Space Grotesk' }}>
                <span className="pi-symbol">π</span> 342
              </p>
              <button className="btn btn-primary" style={{ marginTop: 12, fontSize: 13 }}>
                Withdraw to Pi Wallet
              </button>
            </div>
          </div>

          <div style={{
            marginTop: 24,
            background: 'var(--bg-card)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-md)',
            padding: 24,
          }}>
            <h3 style={{ fontSize: 16, marginBottom: 20 }}>Monthly Breakdown</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {[
                { month: 'June 2024', amount: 342, orders: 8 },
                { month: 'May 2024', amount: 890, orders: 21 },
                { month: 'April 2024', amount: 640, orders: 15 },
                { month: 'March 2024', amount: 975, orders: 24 },
              ].map(row => (
                <div key={row.month} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                  <div>
                    <p style={{ fontSize: 14, fontWeight: 500 }}>{row.month}</p>
                    <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{row.orders} orders</p>
                  </div>
                  <p style={{ fontSize: 16, fontWeight: 700, color: 'var(--primary-light)' }}>
                    <span className="pi-symbol">π</span> {row.amount}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
