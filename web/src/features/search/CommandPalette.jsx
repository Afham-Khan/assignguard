import * as DialogPrimitive from '@radix-ui/react-dialog'
import { BookOpen, Clock, CornerDownLeft, FileText, GraduationCap, Search, SearchX, Users } from 'lucide-react'
import { Fragment, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { errorMessage } from '@/core/query'
import { navFor } from '@/shared/layout/navigation'
import { cn } from '@/shared/lib/cn'
import { useReturnFocus } from '@/shared/lib/useReturnFocus'
import { overlayClass } from '@/shared/ui/Dialog'
import { EmptyState } from '@/shared/ui/EmptyState'
import { ErrorState } from '@/shared/ui/ErrorState'
import { IconButton } from '@/shared/ui/IconButton'
import { IconTile } from '@/shared/ui/IconTile'
import { Kbd } from '@/shared/ui/Kbd'
import { Skeleton } from '@/shared/ui/Skeleton'
import { Spinner } from '@/shared/ui/Spinner'
import { MIN_QUERY, useSearch } from './useSearch'
import { isMacLike, isTypingTarget, pushRecent, readRecent, splitHighlight } from './searchUtils'

const GROUP_ICON = { courses: BookOpen, assignments: FileText, students: GraduationCap, users: Users }

const SCOPE = {
  student: 'courses and assignments',
  teacher: 'courses, assignments and students',
  admin: 'courses, users and assignments',
}

const anotherDialogOpen = () => Boolean(document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]'))

// A table toolbar SearchInput with `hotkey` already owns "/" on its page (it filters what is on screen).
const pageOwnsSlash = () => Boolean(document.querySelector('input[data-hotkey="/"]'))

/**
 * Topbar search (shell slot): the trigger plus a ⌘K / Ctrl K command palette. "/" opens it too when focus is not in a
 * field and the page has no "/" table search of its own.
 * Empty input: recent results and the role's pages. Typing: matching pages, then GET /search groups (role-scoped by the API).
 */
export function CommandPalette({ user, preview }) {
  const [open, setOpen] = useState(false)
  const openRef = useRef(open)
  const mac = useMemo(() => isMacLike(), [])
  const onCloseAutoFocus = useReturnFocus(open)

  useEffect(() => {
    openRef.current = open
  }, [open])

  useEffect(() => {
    const onKey = (e) => {
      if (e.defaultPrevented || e.isComposing) return
      const isOpen = openRef.current
      const modK = (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && (e.key === 'k' || e.key === 'K')
      const slash = !isOpen && e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !isTypingTarget(e.target) && !pageOwnsSlash()
      if (!modK && !slash) return
      if (!isOpen && anotherDialogOpen()) return
      e.preventDefault()
      setOpen(!isOpen)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search"
        aria-keyshortcuts={mac ? 'Meta+K /' : 'Control+K /'}
        className="hidden h-9 w-56 items-center gap-2 rounded-md border border-line bg-surface pl-3 pr-1.5 text-sm text-ink-subtle shadow-xs transition-colors hover:border-line-strong hover:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action coarse:h-11 md:flex lg:w-64"
      >
        <Search className="size-4 shrink-0" aria-hidden="true" />
        <span className="flex-1 text-left">Search</span>
        <Kbd className="px-1.5">{mac ? '⌘K' : 'Ctrl K'}</Kbd>
      </button>
      <IconButton icon={Search} label="Search" className="md:hidden" onClick={() => setOpen(true)} tooltip={false} />

      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={cn(overlayClass, 'max-sm:hidden')} />
        <DialogPrimitive.Content
          onCloseAutoFocus={onCloseAutoFocus}
          className={cn(
            'fixed inset-0 z-[60] flex flex-col bg-surface pb-safe pt-safe focus:outline-none data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out',
            'sm:bottom-auto sm:top-[12vh] sm:mx-auto sm:max-h-[min(560px,76vh)] sm:w-[calc(100vw-48px)] sm:max-w-[640px] sm:overflow-hidden sm:rounded-xl sm:pb-0 sm:pt-0 sm:shadow-sheet sm:ring-1 sm:ring-line',
            'sm:data-[state=open]:animate-dialog-in sm:data-[state=closed]:animate-dialog-out',
          )}
        >
          <DialogPrimitive.Title className="sr-only">Search</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            Search {SCOPE[user?.role] ?? 'AssignGuard'}, or jump to a page. Use the up and down arrows to move and Enter to open.
          </DialogPrimitive.Description>
          <PaletteBody user={user} preview={preview} onClose={() => setOpen(false)} />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

function Highlight({ text, query }) {
  return splitHighlight(text, query).map((run, i) =>
    run.match ? (
      <mark key={i} className="rounded-[3px] bg-action-soft text-ink">
        {run.text}
      </mark>
    ) : (
      <Fragment key={i}>{run.text}</Fragment>
    ),
  )
}

function SkeletonRows({ rows = 3 }) {
  return (
    <div role="status" aria-label="Searching" className="px-2 py-1">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex min-h-11 items-center gap-3 px-2.5 py-1.5">
          <Skeleton className="size-8 rounded-lg" />
          <div className="flex-1">
            <Skeleton className={cn('h-3.5', i % 2 ? 'w-2/5' : 'w-3/5')} />
            <Skeleton className="mt-1.5 h-3 w-1/4" />
          </div>
        </div>
      ))}
    </div>
  )
}

function PaletteBody({ user, preview, onClose }) {
  const navigate = useNavigate()
  const uid = useId()
  const listRef = useRef(null)
  const [query, setQuery] = useState('')
  const [recent, setRecent] = useState(() => readRecent(user?.id))
  const [cursor, setCursor] = useState({ signature: '', index: 0 })
  const search = useSearch(query, { enabled: !preview })
  const trimmed = query.trim()
  const needle = trimmed.toLowerCase()
  const nav = navFor(user?.role)

  const sections = useMemo(() => {
    const page = (n) => ({ key: n.to, title: n.label, url: n.to, icon: n.icon })
    if (!needle) {
      return [
        { key: 'recent', label: 'Recent', items: recent.map((r) => ({ ...r, key: `recent-${r.url}`, icon: GROUP_ICON[r.group] ?? Clock })) },
        { key: 'goto', label: 'Go to', items: nav.map(page) },
      ].filter((s) => s.items.length)
    }
    const pages = { key: 'pages', label: 'Pages', items: nav.filter((n) => n.label.toLowerCase().includes(needle)).map(page) }
    const groups =
      needle.length >= MIN_QUERY && !search.isError
        ? (search.data?.groups ?? []).map((g) => ({
            key: g.key,
            label: g.label,
            items: g.items.map((it) => ({ ...it, key: `${g.key}-${it.id}`, group: g.key, icon: GROUP_ICON[g.key] ?? FileText })),
          }))
        : []
    return [pages, ...groups].filter((s) => s.items.length)
  }, [needle, recent, nav, search.data, search.isError])

  const flat = useMemo(() => sections.flatMap((s) => s.items), [sections])
  const signature = flat.map((i) => i.key).join('|')
  const optionId = (i) => `${uid}-opt-${i}`
  const listId = `${uid}-list`

  // The highlighted row belongs to one result list; a new list starts at the top again.
  const active = cursor.signature === signature ? cursor.index : 0
  const setActive = (next) => setCursor({ signature, index: typeof next === 'function' ? next(active) : next })

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active, signature])

  const searching = needle.length >= MIN_QUERY && !preview
  const waiting = searching && (!search.settled || search.isFetching)
  const showSkeleton = searching && !search.isError && !search.data
  const showError = searching && search.isError
  const showEmpty = searching && !waiting && !showError && search.data && !flat.length

  const select = (item) => {
    if (!item) return
    if (item.group) setRecent(pushRecent(user?.id, { group: item.group, title: item.title, subtitle: item.subtitle ?? '', url: item.url }))
    onClose()
    navigate(item.url)
  }

  const onKeyDown = (e) => {
    if (e.nativeEvent.isComposing) return
    const n = flat.length
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (n) setActive((i) => (e.key === 'ArrowDown' ? (i + 1) % n : (i - 1 + n) % n))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      select(flat[active])
    }
  }

  let index = -1

  return (
    <>
      <div className="flex h-14 shrink-0 items-center gap-3 border-b border-line px-4">
        <Search className="size-[18px] shrink-0 text-ink-subtle" aria-hidden="true" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Search or jump to…"
          maxLength={100}
          role="combobox"
          aria-label="Search"
          aria-expanded={flat.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={flat.length ? optionId(active) : undefined}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="go"
          className="h-full min-w-0 flex-1 bg-transparent text-base text-ink placeholder:text-ink-subtle focus:outline-none"
        />
        {waiting ? <Spinner size="sm" label="Searching" className="text-ink-subtle" /> : null}
        <DialogPrimitive.Close className="-mr-2 inline-flex h-11 items-center rounded-md px-2 text-sm font-medium text-action focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action sm:hidden">
          Cancel
        </DialogPrimitive.Close>
        <DialogPrimitive.Close aria-label="Close" className="hidden rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action sm:inline-flex">
          <Kbd>Esc</Kbd>
        </DialogPrimitive.Close>
      </div>

      <div ref={listRef} className="min-h-0 flex-auto overflow-y-auto overscroll-contain">
        {flat.length ? (
          <div id={listId} role="listbox" aria-label="Results" className="py-2">
            {sections.map((s) => (
              <div key={s.key} role="group" aria-labelledby={`${uid}-${s.key}`} className="pb-1">
                <div id={`${uid}-${s.key}`} className="px-4 pb-1 pt-2 text-2xs font-semibold uppercase tracking-wide text-ink-subtle">
                  {s.label}
                </div>
                {s.items.map((item) => {
                  index += 1
                  const i = index
                  const selected = i === active
                  return (
                    <div
                      key={item.key}
                      id={optionId(i)}
                      role="option"
                      aria-selected={selected}
                      onMouseMove={() => (selected ? null : setActive(i))}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => select(item)}
                      className={cn('mx-2 flex min-h-11 cursor-pointer select-none items-center gap-3 rounded-lg px-2.5 py-1.5', selected && 'bg-surface-hover')}
                    >
                      <IconTile icon={item.icon} tone="neutral" size="sm" className={cn(selected && 'bg-surface')} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-ink">
                          <Highlight text={item.title} query={trimmed} />
                        </p>
                        {item.subtitle ? (
                          <p className="truncate text-xs text-ink-muted">
                            <Highlight text={item.subtitle} query={trimmed} />
                          </p>
                        ) : null}
                      </div>
                      {selected ? <CornerDownLeft className="size-4 shrink-0 text-ink-subtle max-sm:hidden" aria-hidden="true" /> : null}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        ) : null}

        {showSkeleton ? <SkeletonRows rows={flat.length ? 2 : 3} /> : null}
        {showError ? (
          <ErrorState compact title="Search isn't available right now" description={errorMessage(search.error)} onRetry={() => search.refetch()} retrying={search.isFetching} />
        ) : null}
        {showEmpty ? (
          <EmptyState compact tone="neutral" icon={SearchX} title={`No results for “${trimmed}”`} description={`Try a different word. Search covers your ${SCOPE[user?.role] ?? 'courses'}.`} />
        ) : null}
        {needle && needle.length < MIN_QUERY && !flat.length ? (
          <p className="px-4 py-6 text-center text-sm text-ink-muted">Keep typing to search your {SCOPE[user?.role] ?? 'courses'}.</p>
        ) : null}
        {preview && needle.length >= MIN_QUERY && !flat.length ? (
          <EmptyState compact tone="neutral" icon={Search} title="Preview" description="Search runs for signed-in users." />
        ) : null}
      </div>

      <div className="hidden shrink-0 items-center gap-4 border-t border-line px-4 py-2.5 text-xs text-ink-subtle sm:flex">
        <span className="inline-flex items-center gap-1.5">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd>
          Navigate
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Kbd>↵</Kbd>
          Open
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Kbd>Esc</Kbd>
          Close
        </span>
      </div>
    </>
  )
}
