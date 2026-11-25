import { cn } from '@/shared/lib/cn'

const WIDTHS = { md: 'max-w-3xl', lg: 'max-w-5xl', xl: 'max-w-7xl', full: 'max-w-none' }

/**
 * The page column: consistent gutters and max width. Every page renders inside one.
 *   <PageContainer><PageHeader … />…</PageContainer>        (width: md 768 · lg 1024 · xl 1280 default · full)
 */
export function PageContainer({ width = 'xl', className, children }) {
  return <div className={cn('mx-auto w-full px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8', WIDTHS[width], className)}>{children}</div>
}
