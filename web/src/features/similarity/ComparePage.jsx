import { ScanSearch } from 'lucide-react'
import { useParams } from 'react-router'
import { PlaceholderPage } from '@/shared/layout/PlaceholderPage'

export default function ComparePage() {
  const { matchId } = useParams()
  return <PlaceholderPage title="Compare submissions" subtitle={`Match #${matchId} · matched passages side by side`} icon={ScanSearch} back />
}
