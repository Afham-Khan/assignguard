import { AlertTriangle } from 'lucide-react'
import { useState } from 'react'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { Input } from './Input'

/**
 * Destructive or irreversible actions. The confirm button names the action ("Close assignment", not "OK").
 *   <ConfirmDialog open={open} onOpenChange={setOpen} title="Unenrol Ayesha?" confirmLabel="Unenrol"
 *     description="Her submissions stay on record." danger loading={m.isPending} onConfirm={() => m.mutate()} />
 * `typeToConfirm="SE-312"` asks the person to type a word first (archive a course).
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = true,
  icon = AlertTriangle,
  loading,
  onConfirm,
  typeToConfirm,
}) {
  const [typed, setTyped] = useState('')
  const blocked = Boolean(typeToConfirm) && typed.trim() !== typeToConfirm
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) setTyped('')
        onOpenChange(v)
      }}
      size="sm"
      icon={icon}
      iconTone={danger ? 'danger' : 'action'}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} loading={loading} disabled={blocked} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
      {typeToConfirm ? (
        <Input
          label={
            <>
              Type <span className="font-mono font-semibold">{typeToConfirm}</span> to confirm
            </>
          }
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          containerClassName="mt-1"
        />
      ) : null}
    </Dialog>
  )
}
