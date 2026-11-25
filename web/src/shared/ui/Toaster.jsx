import { AlertCircle, CheckCircle2, Info, TriangleAlert } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { Toaster as Sonner } from 'sonner'
import { useTheme } from '@/core/theme'
import { Spinner } from './Spinner'

/**
 * Sonner, themed with our tokens. Use `toast` from 'sonner' anywhere:
 *   toast.success('Submission received', { description: 'Receipt AG-7Q2F-KD9M' })
 *   toast.error(res.message)
 */
const DESKTOP = '(min-width: 640px)'
const subscribe = (cb) => {
  const mq = window.matchMedia(DESKTOP)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}
const isDesktop = () => window.matchMedia(DESKTOP).matches

/** Top-right on desktop (clear of sticky save bars); bottom-center on phones, above the safe area. */
export function Toaster() {
  const { resolved } = useTheme()
  const desktop = useSyncExternalStore(subscribe, isDesktop, () => true)
  return (
    <Sonner
      theme={resolved}
      position={desktop ? 'top-right' : 'bottom-center'}
      gap={8}
      offset={{ top: 'calc(var(--topbar-h) + 12px)', right: 16, bottom: 16, left: 16 }}
      mobileOffset={{ bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))', left: 12, right: 12 }}
      icons={{
        success: <CheckCircle2 className="size-[18px] text-success" aria-hidden="true" />,
        error: <AlertCircle className="size-[18px] text-danger" aria-hidden="true" />,
        warning: <TriangleAlert className="size-[18px] text-warning" aria-hidden="true" />,
        info: <Info className="size-[18px] text-info" aria-hidden="true" />,
        loading: <Spinner size="sm" label={false} className="text-ink-muted" />,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            'group flex w-full items-start gap-3 rounded-xl border border-line bg-surface p-3.5 pr-4 text-sm text-ink shadow-menu sm:w-[360px]',
          icon: 'mt-px flex size-[18px] shrink-0 items-center justify-center',
          content: 'flex min-w-0 flex-1 flex-col gap-0.5',
          title: 'font-medium text-ink',
          description: 'text-13 text-ink-muted',
          actionButton: 'ml-auto shrink-0 rounded-md bg-action px-2.5 py-1 text-xs font-semibold text-on-action hover:bg-action-hover',
          cancelButton: 'shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold text-ink-muted hover:bg-surface-hover',
          closeButton: 'border border-line bg-surface text-ink-muted hover:text-ink',
        },
      }}
    />
  )
}
