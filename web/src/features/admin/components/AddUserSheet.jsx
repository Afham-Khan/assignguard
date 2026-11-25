import { zodResolver } from '@hookform/resolvers/zod'
import { UserPlus } from 'lucide-react'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { applyServerErrors } from '@/core/forms'
import { Alert, Button, SheetActions, SideSheet } from '@/shared/ui'
import { useCreateUser } from '../hooks/useAdmin'
import { USER_FIELDS, UserFormFields, toUserBody, toUserForm, userSchema } from './UserFormFields'

/** Create one account. The API emails a link to set a password, so no password is typed here. */
export function AddUserSheet({ open, onOpenChange, onCreated }) {
  const create = useCreateUser()
  const form = useForm({ resolver: zodResolver(userSchema), defaultValues: toUserForm() })
  const { reset, setError, handleSubmit } = form

  useEffect(() => {
    if (open) return undefined
    const t = setTimeout(() => reset(toUserForm()), 250)
    return () => clearTimeout(t)
  }, [open, reset])

  const submit = handleSubmit(async (values) => {
    try {
      const user = await create.mutateAsync(toUserBody(values))
      toast.success(`${user.name} added`, { description: 'They will get an email with a link to set their password.' })
      onOpenChange(false)
      onCreated?.(user)
    } catch (err) {
      if (err.status === 422 && applyServerErrors(err, setError, { fields: USER_FIELDS })) return
      toast.error("Couldn't create the account", { description: err.message })
    }
  })

  return (
    <SideSheet
      open={open}
      onOpenChange={onOpenChange}
      icon={UserPlus}
      title="Add user"
      description="Create one account. For many at once, use Import CSV."
      footer={
        <SheetActions
          start={
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
          }
        >
          <Button type="submit" form="add-user-form" icon={UserPlus} loading={create.isPending}>
            Create account
          </Button>
        </SheetActions>
      }
    >
      <form id="add-user-form" onSubmit={submit} noValidate className="flex flex-col gap-5">
        <UserFormFields form={form} />
        <Alert tone="info">No password needed. AssignGuard emails a secure link so the person sets their own.</Alert>
      </form>
    </SideSheet>
  )
}
