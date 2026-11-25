import { FileText, RotateCcw, UploadCloud, X } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { formatFileSize } from '@/core/format'
import { cn } from '@/shared/lib/cn'
import { Button } from './Button'
import { ProgressBar } from './ProgressBar'

const extOf = (name = '') => {
  const i = name.lastIndexOf('.')
  return i >= 0 ? name.slice(i + 1).toLowerCase() : ''
}

/** Validate one file against `accept` (extensions without dots) and `maxMb`. Returns an error sentence or null. */
export const validateFile = (file, { accept, maxMb } = {}) => {
  if (!file) return 'Choose a file.'
  if (accept?.length && !accept.map((a) => a.toLowerCase().replace(/^\./, '')).includes(extOf(file.name))) {
    return `${extOf(file.name) ? `.${extOf(file.name)}` : 'This file'} isn't allowed. Use ${accept.map((a) => `.${a.replace(/^\./, '')}`).join(', ')}.`
  }
  if (maxMb && file.size > maxMb * 1024 * 1024) return `The file is ${formatFileSize(file.size)}; the limit is ${maxMb} MB.`
  if (file.size === 0) return 'The file is empty.'
  return null
}

/**
 * Drag & drop (or browse) one file, validated before upload; shows progress while the parent uploads.
 *   <FileDropzone accept={['pdf','docx','txt']} maxMb={10} file={file} onFileChange={setFile}
 *     progress={pct} uploading={busy} error={serverError} />
 * - `onFileChange(file | null)` only fires with valid files; invalid ones show the reason inline.
 * - `progress` 0–100 (use XHR upload progress) or undefined for an indeterminate bar while `uploading`.
 */
export function FileDropzone({ accept, maxMb, file, onFileChange, uploading, progress, error, label = 'Upload file', hint, disabled, className }) {
  const id = useId()
  const input = useRef(null)
  const [over, setOver] = useState(false)
  const [localError, setLocalError] = useState(null)
  const shownError = localError || error

  const take = (picked) => {
    const err = validateFile(picked, { accept, maxMb })
    setLocalError(err)
    if (!err) onFileChange(picked)
  }

  const rules = [accept?.length ? accept.map((a) => a.toUpperCase().replace(/^\./, '')).join(', ') : null, maxMb ? `up to ${maxMb} MB` : null].filter(Boolean).join(' · ')

  if (file) {
    return (
      <div className={cn('rounded-xl border border-line bg-surface p-4', className)}>
        <div className="flex items-center gap-3">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-action-soft text-action">
            <FileText className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-ink">{file.name}</p>
            <p className="text-xs text-ink-subtle">
              {formatFileSize(file.size)}
              {extOf(file.name) ? ` · ${extOf(file.name).toUpperCase()}` : ''}
            </p>
          </div>
          {!uploading ? (
            <Button
              variant="ghost"
              size="sm"
              icon={X}
              onClick={() => {
                setLocalError(null)
                onFileChange(null)
              }}
            >
              Remove
            </Button>
          ) : null}
        </div>
        {uploading ? (
          <div className="mt-3">
            <ProgressBar value={progress} label="Uploading" showValue={progress !== undefined} />
          </div>
        ) : null}
        {shownError ? (
          <p className="mt-3 flex items-center gap-2 text-13 text-danger" role="alert">
            {shownError}
            <button type="button" onClick={() => input.current?.click()} className="inline-flex items-center gap-1 font-semibold underline-offset-2 hover:underline">
              <RotateCcw className="size-3.5" aria-hidden="true" /> Choose another
            </button>
          </p>
        ) : null}
        <input ref={input} id={id} type="file" className="sr-only" tabIndex={-1} accept={accept?.map((a) => `.${a.replace(/^\./, '')}`).join(',')} onChange={(e) => e.target.files?.[0] && take(e.target.files[0])} />
      </div>
    )
  }

  return (
    <div className={className}>
      <label
        htmlFor={id}
        onDragOver={(e) => {
          e.preventDefault()
          if (!disabled) setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          if (!disabled && e.dataTransfer.files?.[0]) take(e.dataTransfer.files[0])
        }}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-6 py-8 text-center transition-colors duration-150',
          'focus-within:border-action focus-within:ring-[3px] focus-within:ring-action-line',
          over ? 'border-action bg-action-soft' : shownError ? 'border-danger bg-danger-soft' : 'border-line-strong bg-surface-sunk hover:border-ink-subtle hover:bg-surface-hover',
          disabled && 'pointer-events-none opacity-60',
        )}
      >
        <span className={cn('mb-3 inline-flex size-11 items-center justify-center rounded-xl bg-surface shadow-xs ring-1 ring-line', over ? 'text-action' : 'text-ink-muted')}>
          <UploadCloud className="size-5" aria-hidden="true" />
        </span>
        <span className="text-sm font-medium text-ink">
          <span className="text-action">{label}</span> <span className="hidden fine:inline">or drag it here</span>
        </span>
        {rules || hint ? <span className="mt-1 text-xs text-ink-subtle">{hint ?? rules}</span> : null}
        <input
          ref={input}
          id={id}
          type="file"
          disabled={disabled}
          className="sr-only"
          accept={accept?.map((a) => `.${a.replace(/^\./, '')}`).join(',')}
          onChange={(e) => {
            if (e.target.files?.[0]) take(e.target.files[0])
            e.target.value = ''
          }}
        />
      </label>
      {shownError ? (
        <p className="mt-2 text-13 text-danger" role="alert">
          {shownError}
        </p>
      ) : null}
    </div>
  )
}
