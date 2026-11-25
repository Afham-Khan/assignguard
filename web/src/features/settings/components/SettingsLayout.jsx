import { ShieldCheck, UserRound } from 'lucide-react'
import { PageContainer } from '@/shared/layout/PageContainer'
import { Reveal } from '@/shared/motion'
import { PageHeader } from '@/shared/ui/PageHeader'
import { SectionTabs } from '@/shared/ui/SectionTabs'

const TABS = [
  { to: '/settings/profile', label: 'Profile', icon: UserRound },
  { to: '/settings/security', label: 'Security', icon: ShieldCheck },
]

/** Shared frame for /settings/*: one header, route tabs, then the page's sections. */
export function SettingsLayout({ children }) {
  return (
    <PageContainer width="lg">
      <PageHeader title="Account settings" subtitle="Manage your details, password and signed-in devices." />
      <SectionTabs aria-label="Account settings" items={TABS} className="mb-8" />
      <div className="flex flex-col gap-10">{children}</div>
    </PageContainer>
  )
}

/** One settings topic: title + help on the left (≥ 1024px), the card on the right. Stacks below. */
export function SettingsSection({ title, description, children, delay = 0 }) {
  return (
    <Reveal delay={delay} as="section" className="grid gap-4 lg:grid-cols-[minmax(0,240px)_minmax(0,1fr)] lg:gap-10">
      <div className="min-w-0">
        <h2 className="font-display text-base font-semibold text-ink">{title}</h2>
        {description ? <p className="mt-1 text-13 leading-relaxed text-ink-muted">{description}</p> : null}
      </div>
      <div className="min-w-0">{children}</div>
    </Reveal>
  )
}
