import { ClipboardCheck, Fingerprint, ReceiptText } from 'lucide-react'
import { Link } from 'react-router'
import { Logo } from '@/shared/brand/Logo'
import { Reveal, Stagger, StaggerItem } from '@/shared/motion'

const FACTS = [
  { icon: ReceiptText, title: 'A receipt for every upload', body: 'Each version gets a code and a SHA-256 hash anyone can verify.' },
  { icon: Fingerprint, title: 'Similarity, explained', body: 'Winnowing fingerprints show the exact matched passages, never just a number.' },
  { icon: ClipboardCheck, title: 'Rubric grading you approve', body: 'Score by criteria; drafted feedback is only sent once you approve it.' },
]

/**
 * Split layout for sign-in screens: dark brand panel (≥ 1024px) + the form column. Phones get the form only,
 * with the logo on top.
 */
export function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="min-screen-h grid bg-surface lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-sidebar px-10 py-10 text-sidebar-ink lg:flex xl:px-14">
        <Link to="/login" className="inline-flex self-start rounded-md" aria-label="AssignGuard">
          <Logo tone="sidebar" />
        </Link>
        <div className="max-w-md">
          <Reveal>
            <h2 className="font-display text-[32px] font-semibold leading-[1.15] tracking-[-0.02em] text-sidebar-ink">Coursework you can trust, from upload to grade.</h2>
            <p className="mt-4 text-[15px] leading-relaxed text-sidebar-muted">
              Submit with proof, check originality inside each course, and grade side by side with a rubric.
            </p>
          </Reveal>
          <Stagger as="ul" delay={0.1} gap={0.06} className="mt-10 flex flex-col gap-5">
            {FACTS.map(({ icon: Icon, title, body }) => (
              <StaggerItem as="li" key={title} className="flex gap-3.5">
                <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-sidebar-line bg-sidebar-active text-sidebar-ink">
                  <Icon className="size-[18px]" strokeWidth={1.8} aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-sidebar-ink">{title}</span>
                  <span className="mt-0.5 block text-13 leading-relaxed text-sidebar-muted">{body}</span>
                </span>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
        <p className="text-xs text-sidebar-muted">AssignGuard · coursework integrity platform</p>
      </aside>

      <main className="flex min-w-0 flex-col px-5 pb-8 pt-safe sm:px-8">
        <div className="flex h-16 items-center lg:hidden">
          <Link to="/login" className="inline-flex rounded-md" aria-label="AssignGuard">
            <Logo size="sm" />
          </Link>
        </div>
        <div className="flex flex-1 items-center justify-center py-8 lg:py-16">
          <Reveal className="w-full max-w-[400px]">
            <h1 className="font-display text-2xl font-semibold tracking-[-0.02em] text-ink">{title}</h1>
            {subtitle ? <p className="mt-1.5 text-sm text-ink-muted">{subtitle}</p> : null}
            <div className="mt-8">{children}</div>
            {footer ? <div className="mt-8 border-t border-line pt-6 text-center text-sm text-ink-muted">{footer}</div> : null}
          </Reveal>
        </div>
      </main>
    </div>
  )
}

export const authLinkClass = 'rounded font-medium text-action underline-offset-4 hover:underline'
