import { lazy, Suspense } from 'react'
import { Skeleton } from '@/shared/ui'

const Chart = lazy(() => import('@/shared/ui/DistributionChart').then((m) => ({ default: m.DistributionChart })))

/** Recharts loads only when a chart is on screen (students never download it). */
export function DistributionChart(props) {
  return (
    <Suspense fallback={<Skeleton className="h-[226px] w-full" />}>
      <Chart {...props} />
    </Suspense>
  )
}
