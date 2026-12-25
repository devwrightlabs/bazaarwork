import { useEffect, useState } from 'react'
import { FileText } from 'lucide-react'
import { FeatureGate } from '../../context/FeaturesContext'
import { api } from '../../lib/api'
import type { ProposalTemplate } from '../../../shared/featureFlags'

function ProposalTemplatesInner({ onSelect }: { onSelect?: (body: string) => void }) {
  const [templates, setTemplates] = useState<ProposalTemplate[]>([])

  useEffect(() => {
    api.proposalTemplates()
      .then((res) => setTemplates(res.templates ?? []))
      .catch(() => setTemplates([]))
  }, [])

  if (templates.length === 0) return null

  return (
    <div style={{
      background: 'var(--bg-card)',
      border: '1px solid var(--border-light)',
      borderRadius: 'var(--radius-md)',
      padding: 16,
      marginBottom: 16,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <FileText size={16} color="var(--primary-light)" />
        <strong style={{ fontSize: 13 }}>Quick Pitch Templates</strong>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {templates.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            className="btn btn-outline"
            style={{ minHeight: 44, fontSize: 12, padding: '8px 12px' }}
            onClick={() => onSelect?.(tpl.body)}
          >
            {tpl.title}
          </button>
        ))}
      </div>
    </div>
  )
}

export default function ProposalTemplatesBanner({ onSelect }: { onSelect?: (body: string) => void }) {
  return (
    <FeatureGate flag="proposal_templates" fallback={null}>
      <ProposalTemplatesInner onSelect={onSelect} />
    </FeatureGate>
  )
}
