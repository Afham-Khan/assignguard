import { ShieldCheck } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { Logo } from '@/shared/brand/Logo'
import { Card } from '@/shared/ui/Card'
import { EmptyState } from '@/shared/ui/EmptyState'
import { Reveal } from '@/shared/motion'

/** Public receipt verification (/verify/:code). Placeholder until the receipts feature lands (GET /receipts/{code}). */
export default function VerifyReceiptPage() {
  const { code } = useParams()
  return (
    <div className="min-screen-h bg-canvas px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-xl">
        <Link to="/" className="inline-flex rounded-md" aria-label="AssignGuard home">
          <Logo size="sm" />
        </Link>
        <Reveal className="mt-10">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-subtle">Receipt verification</p>
          <h1 className="mt-1 font-mono text-2xl font-semibold text-ink">{code}</h1>
          <Card className="mt-6">
            <EmptyState icon={ShieldCheck} tone="neutral" title="Coming soon" description="Receipt verification is being built." />
          </Card>
        </Reveal>
      </div>
    </div>
  )
}
