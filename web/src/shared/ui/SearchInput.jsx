import { Search, X } from 'lucide-react'
import { forwardRef, useEffect, useRef, useState } from 'react'
import { cn } from '@/shared/lib/cn'
import { CONTROL_HEIGHT } from './Button'
import { Kbd } from './Kbd'

/**
 * Toolbar search: icon, debounced (250ms), clear (×), Escape clears, optional "/" hotkey (the global palette leaves "/" to it).
 *   <SearchInput value={q} onValueChange={setQ} placeholder="Search students" />
 */
export const SearchInput = forwardRef(function SearchInput(
  { value, onValueChange, debounceMs = 250, size = 'md', hotkey, placeholder = 'Search', className, containerClassName, ...rest },
  forwarded,
) {
  const [text, setText] = useState(value ?? '')
  const ref = useRef(null)
  const timer = useRef(null)
  const latest = useRef(onValueChange)
  latest.current = onValueChange

  useEffect(() => setText(value ?? ''), [value])
  useEffect(() => () => clearTimeout(timer.current), [])

  useEffect(() => {
    if (!hotkey) return undefined
    const onKey = (e) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.target?.closest?.('input, textarea, select, [contenteditable=true]')) return
      e.preventDefault()
      ref.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [hotkey])

  const emit = (next, now = false) => {
    clearTimeout(timer.current)
    if (now) latest.current(next)
    else timer.current = setTimeout(() => latest.current(next), debounceMs)
  }

  return (
    <div className={cn('relative w-full sm:w-64', containerClassName)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden="true" />
      <input
        ref={(el) => {
          ref.current = el
          if (typeof forwarded === 'function') forwarded(el)
          else if (forwarded) forwarded.current = el
        }}
        type="search"
        value={text}
        placeholder={placeholder}
        aria-label={rest['aria-label'] ?? placeholder}
        data-hotkey={hotkey ? '/' : undefined}
        onChange={(e) => {
          setText(e.target.value)
          emit(e.target.value, e.target.value === '')
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && text) {
            e.stopPropagation()
            setText('')
            emit('', true)
          }
          if (e.key === 'Enter') emit(text, true)
        }}
        className={cn(
          'w-full rounded-md border border-line-strong bg-surface pl-9 pr-9 text-sm text-ink shadow-xs placeholder:text-ink-subtle',
          'transition-[border-color,box-shadow] duration-150 hover:border-ink-subtle focus:border-action focus:outline-none focus:ring-[3px] focus:ring-action-line',
          '[&::-webkit-search-cancel-button]:hidden',
          CONTROL_HEIGHT[size],
          className,
        )}
        {...rest}
      />
      {text ? (
        <button
          type="button"
          onClick={() => {
            setText('')
            emit('', true)
            ref.current?.focus()
          }}
          aria-label="Clear search"
          className="absolute right-1.5 top-1/2 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded text-ink-subtle touch-target hover:bg-surface-hover hover:text-ink coarse:size-9"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      ) : hotkey ? (
        <span className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 fine:block">
          <Kbd>/</Kbd>
        </span>
      ) : null}
    </div>
  )
})
