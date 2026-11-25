import { Hammer } from 'lucide-react'
import { Card } from '@/shared/ui/Card'
import { EmptyState } from '@/shared/ui/EmptyState'
import { PageHeader } from '@/shared/ui/PageHeader'
import { PageContainer } from './PageContainer'

/** Temporary body for routes whose feature is not built yet. Feature agents replace the page that uses it. */
export function PlaceholderPage({ title, subtitle, icon, back, badge, children, width }) {
  return (
    <PageContainer width={width}>
      <PageHeader title={title} subtitle={subtitle} icon={icon} back={back} badge={badge} />
      {children}
      <Card>
        <EmptyState icon={Hammer} tone="neutral" title="Coming soon" description="This screen is being built. The navigation, layout and data contract are already in place." />
      </Card>
    </PageContainer>
  )
}
