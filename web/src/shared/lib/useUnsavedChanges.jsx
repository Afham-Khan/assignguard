import { useEffect } from 'react'
import { useBlocker } from 'react-router'
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog'

/**
 * Block in-app navigation and tab close while `when` is true. Render the returned `dialog`.
 *   const guard = useUnsavedChanges(isDirty && !saving)
 *   return <>{form}{guard.dialog}</>
 * Saving code that navigates away afterwards passes `skip` so the guard lets it through:
 *   guard.skipNext(); navigate(`/assignments/${id}`)
 */
let skip = false

export function useUnsavedChanges(when, { title = 'Leave without saving?', description = 'Your changes on this page have not been saved. They will be lost if you leave.' } = {}) {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    if (skip) {
      skip = false
      return false
    }
    return when && currentLocation.pathname !== nextLocation.pathname
  })

  useEffect(() => {
    if (!when) return undefined
    const onBeforeUnload = (e) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [when])

  const dialog = (
    <ConfirmDialog
      open={blocker.state === 'blocked'}
      onOpenChange={(o) => !o && blocker.state === 'blocked' && blocker.reset()}
      title={title}
      description={description}
      confirmLabel="Leave page"
      cancelLabel="Keep editing"
      onConfirm={() => blocker.proceed()}
    />
  )
  return { blocked: blocker.state === 'blocked', dialog, skipNext: () => (skip = true) }
}
