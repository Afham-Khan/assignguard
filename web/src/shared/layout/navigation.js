import {
  Bell,
  BookOpen,
  ClipboardCheck,
  FileCheck2,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Library,
  ScanSearch,
  ScrollText,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  UserRound,
  Users,
} from 'lucide-react'

/**
 * Role-aware navigation (ARCHITECTURE §9). Drives the sidebar and the module icon in PageHeader.
 * Keep the sidebar short: everything else is reached from these pages.
 * Item: { to, label, icon, end?, badge? ('unread' | 'reviewQueue') }
 */
export const NAV = {
  student: [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/courses', label: 'Courses', icon: BookOpen },
    { to: '/my-submissions', label: 'My submissions', icon: FileCheck2 },
    { to: '/grades', label: 'Grades', icon: GraduationCap },
  ],
  teacher: [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/courses', label: 'Courses', icon: BookOpen },
    { to: '/review-queue', label: 'Review queue', icon: ShieldAlert },
  ],
  admin: [
    { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/admin/users', label: 'Users', icon: Users },
    { to: '/admin/courses', label: 'Courses', icon: Library },
    { to: '/admin/integrity', label: 'Integrity', icon: ShieldCheck },
    { to: '/admin/audit', label: 'Audit log', icon: ScrollText },
    { to: '/admin/settings', label: 'Settings', icon: Settings2 },
  ],
}

export const navFor = (role) => NAV[role] ?? []

/** Module icons for pages outside the sidebar (headers still open with an icon). Longest prefix wins. */
const EXTRA = [
  { to: '/notifications', icon: Bell },
  { to: '/settings', icon: UserRound },
  { to: '/assignments', icon: FileText },
  { to: '/submissions', icon: ClipboardCheck },
  { to: '/similarity', icon: ScanSearch },
]

const ALL = [...NAV.admin, ...NAV.teacher, ...NAV.student, ...EXTRA]

export const moduleIconFor = (pathname = '') => {
  let best = null
  ALL.forEach((item) => {
    const hit = item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`)
    if (hit && (!best || item.to.length > best.to.length)) best = item
  })
  return best?.icon ?? null
}
