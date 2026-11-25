import { Download, FileText, Paperclip, RotateCcw, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { useAppConfig } from '@/core/appConfig'
import { formatFileSize } from '@/core/format'
import { cn } from '@/shared/lib/cn'
import { downloadFile } from '@/shared/lib/download'
import { Badge, FileDropzone, IconButton } from '@/shared/ui'
import { EXTENSION_GROUPS } from './schema'

export const HANDOUT_EXTENSIONS = [...EXTENSION_GROUPS.flatMap((g) => g.items), 'doc', 'ppt', 'pptx', 'xls', 'xlsx', 'zip', 'png', 'jpg', 'jpeg']

const extOf = (name = '') => (name.includes('.') ? name.split('.').pop().toUpperCase() : 'FILE')

/**
 * Teacher handouts. Changes are queued and applied by Save (uploads after the assignment exists).
 * `files` saved on the server · `removed` ids queued for delete · `queued` File objects to upload.
 */
export function FilesSection({ files = [], removed, onToggleRemove, queued, onQueue, onUnqueue, section: Section }) {
  const maxMb = Number(useAppConfig().config?.max_upload_mb) || 10
  return (
    <Section id="files" icon={Paperclip} title="Files" description="Handouts students can download: templates, datasets, reading. Applied when you save.">
      {files.length || queued.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line">
          {files.map((f) => {
            const gone = removed.includes(f.id)
            return (
              <li key={f.id} className={cn('flex items-center gap-3 px-3 py-2.5 sm:px-4', gone && 'bg-danger-soft')}>
                <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-hover text-ink-muted">
                  <FileText className="size-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn('block truncate text-sm font-medium text-ink', gone && 'text-ink-muted line-through')}>{f.original_name}</span>
                  <span className="block text-xs text-ink-subtle">
                    {extOf(f.original_name)} · {formatFileSize(f.size)}
                    {gone ? ' · removed when you save' : ''}
                  </span>
                </span>
                {!gone ? (
                  <IconButton
                    icon={Download}
                    label={`Download ${f.original_name}`}
                    size="sm"
                    onClick={async () => {
                      const res = await downloadFile({ url: `/assignment-files/${f.id}/download`, fallbackName: f.original_name })
                      if (!res.ok) toast.error(res.message)
                    }}
                  />
                ) : null}
                <IconButton icon={gone ? RotateCcw : Trash2} label={gone ? 'Keep this file' : `Remove ${f.original_name}`} size="sm" className={gone ? undefined : 'hover:text-danger'} onClick={() => onToggleRemove(f.id)} />
              </li>
            )
          })}
          {queued.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center gap-3 px-3 py-2.5 sm:px-4">
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-action-soft text-action">
                <FileText className="size-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-ink">{f.name}</span>
                <span className="block text-xs text-ink-subtle">
                  {extOf(f.name)} · {formatFileSize(f.size)}
                </span>
              </span>
              <Badge tone="action" size="sm">
                Uploads on save
              </Badge>
              <IconButton icon={X} label={`Don't upload ${f.name}`} size="sm" onClick={() => onUnqueue(i)} />
            </li>
          ))}
        </ul>
      ) : null}
      <FileDropzone accept={HANDOUT_EXTENSIONS} maxMb={maxMb} file={null} onFileChange={(f) => f && onQueue(f)} label="Add a handout" hint={`Documents, code, slides, spreadsheets, images or a .zip — up to ${maxMb} MB each.`} />
    </Section>
  )
}
