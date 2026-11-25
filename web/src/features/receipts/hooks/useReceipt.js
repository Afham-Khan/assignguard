import { useQuery } from '@tanstack/react-query'
import { apiQuery } from '@/core/query'

export const receiptKeys = {
  verify: (code) => ['receipts', 'verify', code],
}

const ALPHABET = /[^A-Z0-9]/g

/** The 8 characters after "AG-" from anything typed or pasted ("ag-psag w3a7", "AG-PSAG-W3A7", "psagw3a7"). */
export const receiptBody = (raw = '') => {
  let s = String(raw).toUpperCase().replace(ALPHABET, '')
  if (s.startsWith('AG') && s.length > 8) s = s.slice(2)
  return s.slice(0, 8)
}

/** "PSAGW3A7" → "PSAG-W3A7" (partial input formats as it grows). */
export const formatBody = (body) => (body.length > 4 ? `${body.slice(0, 4)}-${body.slice(4)}` : body)

export const toReceiptCode = (body) => `AG-${formatBody(body)}`

/** GET /receipts/{code} (public) → { valid, receipt_code, version_no, sha256, submitted_at, student_initials, course, assignment } */
export const useVerifyReceipt = (code) =>
  useQuery({
    queryKey: receiptKeys.verify(code),
    queryFn: ({ signal }) => apiQuery({ url: `/receipts/${encodeURIComponent(code)}`, signal, redirectOn401: false }),
    enabled: Boolean(code),
    staleTime: 5 * 60_000,
  })
