import { Fragment, useMemo } from 'react'
import { cn } from '@/shared/lib/cn'

/**
 * A small, safe Markdown renderer for assignment instructions and announcements.
 * Supports: # ## ### headings, paragraphs, - / * / 1. lists, > quotes, ``` code blocks, `inline code`,
 * **bold**, *italic*, [links](https://…) and --- rules. Raw HTML is never rendered (everything is React text).
 * Links: only http(s), mailto and relative paths; external ones open in a new tab with rel=noopener.
 *   <Markdown source={assignment.instructions} />
 */

const SAFE_URL = /^(https?:\/\/|mailto:|\/(?!\/)|#)/i

function inline(text, keyBase) {
  const out = []
  // order matters: code first so its content is not parsed further
  const re = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*\s][^*]*\*|_[^_\s][^_]*_)|(\[[^\]]+\]\([^)\s]+\))/g
  let last = 0
  let m
  let i = 0
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const token = m[0]
    const key = `${keyBase}-${i++}`
    if (m[1]) out.push(<code key={key} className="rounded bg-surface-hover px-1 py-0.5 font-mono text-[0.9em] text-ink">{token.slice(1, -1)}</code>)
    else if (m[2]) out.push(<strong key={key} className="font-semibold text-ink">{inline(token.slice(2, -2), key)}</strong>)
    else if (m[3]) out.push(<em key={key}>{inline(token.slice(1, -1), key)}</em>)
    else if (m[4]) {
      const [, label, href] = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token)
      if (SAFE_URL.test(href)) {
        const external = /^https?:/i.test(href)
        out.push(
          <a key={key} href={href} className="font-medium text-action underline-offset-2 hover:underline" {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
            {label}
          </a>,
        )
      } else out.push(label)
    }
    last = m.index + token.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

function parse(source) {
  const lines = String(source ?? '').replace(/\r\n?/g, '\n').split('\n')
  const blocks = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (/^```/.test(line)) {
      const body = []
      i++
      while (i < lines.length && !/^```/.test(lines[i])) body.push(lines[i++])
      i++
      blocks.push({ type: 'code', text: body.join('\n') })
    } else if (/^#{1,4}\s/.test(line)) {
      const level = line.match(/^#+/)[0].length
      blocks.push({ type: 'h', level, text: line.replace(/^#+\s*/, '') })
      i++
    } else if (/^(-{3,}|\*{3,})\s*$/.test(line)) {
      blocks.push({ type: 'hr' })
      i++
    } else if (/^\s*([-*+]|\d+[.)])\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line)
      const items = []
      while (i < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*+]|\d+[.)])\s+/, ''))
      blocks.push({ type: ordered ? 'ol' : 'ul', items })
    } else if (/^>\s?/.test(line)) {
      const body = []
      while (i < lines.length && /^>\s?/.test(lines[i])) body.push(lines[i++].replace(/^>\s?/, ''))
      blocks.push({ type: 'quote', text: body.join(' ') })
    } else if (!line.trim()) {
      i++
    } else {
      const body = []
      while (i < lines.length && lines[i].trim() && !/^(```|#{1,4}\s|>\s?|\s*([-*+]|\d+[.)])\s+|-{3,}\s*$)/.test(lines[i])) body.push(lines[i++])
      blocks.push({ type: 'p', text: body.join('\n') })
    }
  }
  return blocks
}

const H = { 1: 'mt-6 text-xl', 2: 'mt-6 text-lg', 3: 'mt-5 text-base', 4: 'mt-4 text-sm' }

export function Markdown({ source, className }) {
  const blocks = useMemo(() => parse(source), [source])
  return (
    <div className={cn('min-w-0 break-words text-sm leading-relaxed text-ink-muted [&>*:first-child]:mt-0', className)}>
      {blocks.map((b, i) => {
        const key = `b${i}`
        if (b.type === 'h') {
          const Tag = `h${Math.min(b.level + 1, 5)}`
          return (
            <Tag key={key} className={cn('mb-2 font-display font-semibold text-ink', H[b.level])}>
              {inline(b.text, key)}
            </Tag>
          )
        }
        if (b.type === 'code')
          return (
            <pre key={key} className="mt-3 overflow-x-auto rounded-lg border border-line bg-surface-sunk p-3 font-mono text-13 leading-relaxed text-ink">
              <code>{b.text}</code>
            </pre>
          )
        if (b.type === 'hr') return <hr key={key} className="my-5 border-line" />
        if (b.type === 'quote')
          return (
            <blockquote key={key} className="mt-3 rounded-md bg-surface-sunk px-3.5 py-2.5 text-ink-muted">
              {inline(b.text, key)}
            </blockquote>
          )
        if (b.type === 'ul' || b.type === 'ol') {
          const Tag = b.type
          return (
            <Tag key={key} className={cn('mt-3 space-y-1 pl-5', b.type === 'ul' ? 'list-disc marker:text-ink-subtle' : 'list-decimal marker:text-ink-subtle')}>
              {b.items.map((it, j) => (
                <li key={`${key}-${j}`}>{inline(it, `${key}-${j}`)}</li>
              ))}
            </Tag>
          )
        }
        return (
          <p key={key} className="mt-3">
            {b.text.split('\n').map((ln, j) => (
              <Fragment key={`${key}-${j}`}>
                {j ? <br /> : null}
                {inline(ln, `${key}-${j}`)}
              </Fragment>
            ))}
          </p>
        )
      })}
    </div>
  )
}
