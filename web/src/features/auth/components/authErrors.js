/** Form-level banner for auth failures that are not field errors (rate limit, network, expired session, inactive account). */
export const bannerFor = (err) => {
  if (!err) return null
  if (err.status === 429) return { tone: 'warning', title: 'Too many attempts', text: err.message || 'Wait a minute, then try again.' }
  if (err.status === 0 || err.code === 'network') return { tone: 'danger', title: "Can't reach AssignGuard", text: 'Check your connection and try again.' }
  if (err.status === 419) return { tone: 'warning', title: 'Session expired', text: 'Refresh the page and try again.' }
  return { tone: 'danger', title: null, text: err.message }
}
