import { Check, Copy } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { IconButton } from './IconButton'

const copyText = async (text) => {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* fall through to the textarea path (older Safari, insecure origins) */
  }
  try {
    const el = document.createElement('textarea')
    el.value = text
    el.setAttribute('readonly', '')
    el.style.position = 'fixed'
    el.style.opacity = '0'
    document.body.appendChild(el)
    el.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(el)
    return ok
  } catch {
    return false
  }
}

/**
 * Copies a value (receipt code, hash, join code) and confirms with a check for 1.6s.
 *   <CopyButton value={receipt.sha256} label="Copy SHA-256" />
 */
export function CopyButton({ value, label = 'Copy', copiedLabel = 'Copied', size = 'sm', variant = 'ghost', className }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const onClick = async () => {
    if (!value) return
    if (!(await copyText(String(value)))) {
      toast.error("Couldn't copy", { description: 'Select the text and copy it manually.' })
      return
    }
    setCopied(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setCopied(false), 1600)
  }

  return (
    <>
      <IconButton
        icon={copied ? Check : Copy}
        label={copied ? copiedLabel : label}
        size={size}
        variant={variant}
        onClick={onClick}
        className={copied ? `text-success hover:text-success ${className ?? ''}` : className}
      />
      <span className="sr-only" aria-live="polite">
        {copied ? copiedLabel : ''}
      </span>
    </>
  )
}
