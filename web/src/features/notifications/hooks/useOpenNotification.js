import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { useMarkNotificationsRead } from './useNotifications'

/** Click on a notification: mark it read (optimistic, no waiting) and go to its target. */
export function useOpenNotification({ onNavigate } = {}) {
  const navigate = useNavigate()
  const mark = useMarkNotificationsRead()
  return (notification, link) => {
    if (!notification.read_at) {
      mark.mutate({ ids: [notification.id] }, { onError: (err) => toast.error("Couldn't mark it as read", { description: err.message }) })
    }
    if (link) {
      onNavigate?.()
      navigate(link)
    }
  }
}
