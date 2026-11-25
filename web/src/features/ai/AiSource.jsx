import { FileText, Sparkles } from 'lucide-react'
import { useAppConfig } from '@/core/appConfig'
import { Badge, Tooltip } from '@/shared/ui'

/** Where an AI helper's result came from: Gemini, or the rule-based template when Gemini is off or failed. */
export function AiSourceBadge({ source, size }) {
  return source === 'gemini' ? (
    <Badge tone="action" icon={Sparkles} size={size}>
      Gemini
    </Badge>
  ) : (
    <Badge tone="neutral" icon={FileText} size={size}>
      Template
    </Badge>
  )
}

/** Before asking: what the helper is expected to use (app-config `ai_available`). Nothing until config loads. */
export function AiExpectedBadge() {
  const { config } = useAppConfig()
  if (!config) return null
  const gemini = Boolean(config.ai_available)
  return (
    <Tooltip content={gemini ? 'Gemini writes the draft. If it fails, the rule-based template is used.' : 'Gemini is off on this server, so the rule-based template is used.'}>
      <span className="inline-flex" tabIndex={0}>
        <AiSourceBadge source={gemini ? 'gemini' : 'template'} size="sm" />
      </span>
    </Tooltip>
  )
}

const REASONS = {
  'not-configured': 'Gemini is not configured on this server, so the rule-based template was used.',
  disabled: 'AI help is turned off in the admin settings, so the rule-based template was used.',
  timeout: 'Gemini did not answer in time, so the rule-based template was used.',
  'provider-error': 'Gemini returned an error, so the rule-based template was used.',
  'malformed-response': 'Gemini returned an unusable answer, so the rule-based template was used.',
}

/** One calm line under a draft explaining a template fallback. */
export function AiFallbackNote({ source, reason }) {
  if (source === 'gemini') return <p className="text-13 text-ink-muted">Drafted by Gemini. Read and edit it before you use it.</p>
  const text = REASONS[reason] ?? (reason ? `Gemini was not used (${String(reason).replace(/[-_]/g, ' ')}), so the rule-based template was used.` : 'Built from the rubric template.')
  return <p className="text-13 text-ink-muted">{text}</p>
}
