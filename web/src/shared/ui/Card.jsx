import { cn } from '@/shared/lib/cn'

/**
 * A surface for one topic.
 *   <Card><CardHeader title="Rubric" description="4 criteria · 20 points" actions={<Button size="sm">Edit</Button>} />
 *     <CardBody>…</CardBody></Card>
 * `padded` puts the content straight in with padding (no header).
 */
export function Card({ as: Comp = 'section', padded, className, children, ...rest }) {
  return (
    <Comp className={cn('min-w-0 rounded-xl border border-line bg-surface shadow-card', padded && 'p-5', className)} {...rest}>
      {children}
    </Comp>
  )
}

export function CardHeader({ title, description, icon: IconCmp, actions, className }) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-line px-5 py-4', className)}>
      <div className="flex min-w-0 items-start gap-2.5">
        {IconCmp ? <IconCmp className="mt-0.5 size-[18px] shrink-0 text-ink-subtle" aria-hidden="true" /> : null}
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold text-ink">{title}</h2>
          {description ? <p className="mt-0.5 text-13 text-ink-muted">{description}</p> : null}
        </div>
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  )
}

export function CardBody({ className, children }) {
  return <div className={cn('px-5 py-4', className)}>{children}</div>
}

export function CardFooter({ className, children }) {
  return <div className={cn('flex items-center justify-end gap-2 border-t border-line px-5 py-3', className)}>{children}</div>
}
