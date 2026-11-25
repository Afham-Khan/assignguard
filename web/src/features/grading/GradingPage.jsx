import { ClipboardCheck } from 'lucide-react'
import { useParams } from 'react-router'
import { PlaceholderPage } from '@/shared/layout/PlaceholderPage'

export default function GradingPage() {
  const { submissionId } = useParams()
  return <PlaceholderPage title="Grade submission" subtitle={`Submission #${submissionId}`} icon={ClipboardCheck} back />
}
