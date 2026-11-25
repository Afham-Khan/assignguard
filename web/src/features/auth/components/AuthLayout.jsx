import { ClipboardCheck, Fingerprint, ReceiptText, ScanSearch } from 'lucide-react'
import { Link } from 'react-router'
import { useAppConfig } from '@/core/appConfig'
import { Logo } from '@/shared/brand/Logo'
import { Reveal, Stagger, StaggerItem } from '@/shared/motion'
import { Avatar } from '@/shared/ui/Avatar'
import { Badge } from '@/shared/ui/Badge'
import { IconTile } from '@/shared/ui/IconTile'
import { ScoreBadge } from '@/shared/ui/ScoreBadge'

const FACTS = [
  { icon: ReceiptText, title: 'A receipt for every upload', body: 'Each version gets a code and a SHA-256 hash anyone can verify.' },
  { icon: Fingerprint, title: 'Similarity, explained', body: 'Winnowing fingerprints show the exact matched passages, never just a number.' },
  { icon: ClipboardCheck, title: 'Rubric grading you approve', body: 'Score by criteria; drafted feedback is only sent once you approve it.' },
]

const MATCHES = [
  { a: 'Ayesha Khan', b: 'Bilal Ahmed', passages: 4, score: 47.5 },
  { a: 'Hamza Raza', b: 'Sara Iqbal', passages: 1, score: 12.3 },
]

/** A static, illustrative slice of the product built from the real primitives: a receipt and two similarity rows. */
function ProductPreview() {
  return (
    <div aria-hidden="true" className="pointer-events-none flex select-none flex-col gap-3">
      <div className="rounded-xl border border-line bg-surface p-4 shadow-raised">
        <div className="flex items-start gap-3">
          <IconTile icon={ReceiptText} tone="success" size="sm" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-semibold text-ink">Submission received</p>
              <Badge tone="success" size="sm">
                Verified
              </Badge>
            </div>
            <p className="mt-0.5 truncate text-xs text-ink-muted">SE-312 · Essay 2: Sanctum SPA auth</p>
          </div>
        </div>
        <dl className="mt-3.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 border-t border-line pt-3 text-xs">
          <dt className="text-ink-muted">Receipt</dt>
          <dd className="font-mono font-medium text-ink">AG-7Q2F-KD9M</dd>
          <dt className="text-ink-muted">SHA-256</dt>
          <dd className="truncate font-mono text-ink">3f9a1c0e8b4d2a7f…a29180c21e</dd>
          <dt className="text-ink-muted">Submitted</dt>
          <dd className="text-ink">Today, 14:05 · version 2</dd>
        </dl>
      </div>

      <div className="rounded-xl border border-line bg-surface shadow-raised">
        <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
          <ScanSearch className="size-4 text-ink-subtle" />
          <p className="text-xs font-semibold text-ink">Similarity · Essay 2</p>
          <span className="ml-auto text-2xs text-ink-subtle">Threshold 40%</span>
        </div>
        <ul className="divide-y divide-line">
          {MATCHES.map((m) => (
            <li key={m.a} className="flex items-center gap-3 px-4 py-2.5">
              <span className="flex -space-x-1.5">
                <Avatar name={m.a} size="xs" className="ring-2 ring-surface" />
                <Avatar name={m.b} size="xs" className="ring-2 ring-surface" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium text-ink">
                  {m.a.split(' ')[0]} &amp; {m.b.split(' ')[0]}
                </span>
                <span className="block text-2xs text-ink-muted">
                  {m.passages} matched {m.passages === 1 ? 'passage' : 'passages'}
                </span>
              </span>
              <ScoreBadge score={m.score} threshold={40} showBand size="sm" />
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

/**
 * Split layout for sign-in screens: dark brand panel (≥ 768px; product facts from 1024px) + the form column.
 * Phones get the form only, with the logo on top.
 */
export function AuthLayout({ title, subtitle, children, footer }) {
  const institution = useAppConfig().config?.institution_name
  return (
    <div className="min-screen-h grid bg-surface md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <aside className="relative hidden flex-col gap-8 overflow-hidden bg-sidebar px-8 py-8 text-sidebar-ink md:flex lg:px-10 xl:px-14">
        <Link
          to="/login"
          className="inline-flex self-start rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-4 focus-visible:ring-offset-sidebar"
          aria-label="AssignGuard"
        >
          <Logo tone="sidebar" />
        </Link>

        <div className="my-auto w-full max-w-[440px] self-center">
          <Reveal>
            <h2 className="text-balance font-display text-2xl font-semibold leading-[1.2] tracking-[-0.02em] text-sidebar-ink lg:text-[30px]">
              Coursework you can trust, from upload to grade.
            </h2>
          </Reveal>

          <Reveal delay={0.08} className="mt-7">
            <ProductPreview />
          </Reveal>

          <Stagger as="ul" delay={0.16} gap={0.05} className="mt-8 hidden flex-col gap-3.5 lg:flex">
            {FACTS.map(({ icon: Icon, title: factTitle, body }) => (
              <StaggerItem as="li" key={factTitle} className="flex gap-3">
                <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-sidebar-line bg-sidebar-active text-sidebar-ink">
                  <Icon className="size-4" strokeWidth={1.8} aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-sidebar-ink">{factTitle}</span>
                  <span className="mt-0.5 block text-13 leading-relaxed text-sidebar-muted">{body}</span>
                </span>
              </StaggerItem>
            ))}
          </Stagger>
        </div>

      </aside>

      <main className="flex min-w-0 flex-col px-5 pb-8 pt-safe sm:px-8">
        <div className="flex h-16 items-center md:hidden">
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
        {institution ? <p className="text-center text-xs text-ink-subtle">{institution}</p> : null}
      </main>
    </div>
  )
}

export const authLinkClass = 'rounded font-medium text-action underline-offset-4 hover:underline'
