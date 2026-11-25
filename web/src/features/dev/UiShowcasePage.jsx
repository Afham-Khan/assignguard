import {
  Archive,
  BookOpen,
  ClipboardCheck,
  Copy,
  FileText,
  Inbox,
  LayoutGrid,
  List,
  Megaphone,
  MoreHorizontal,
  Palette,
  Pencil,
  Plus,
  ScanSearch,
  Settings2,
  ShieldAlert,
  Trash2,
  Upload,
  UserRound,
  Users,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useTheme } from '@/core/theme'
import { Logo, LogoMark } from '@/shared/brand/Logo'
import { AppShell } from '@/shared/layout/AppShell'
import { PageContainer } from '@/shared/layout/PageContainer'
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  ConfirmDialog,
  DatePicker,
  DateTimePicker,
  Dialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  ErrorState,
  FigureStrip,
  FileDropzone,
  FilterChip,
  IconButton,
  IconTile,
  Input,
  KeyValueList,
  Markdown,
  MultiSelect,
  PageHeader,
  PasswordInput,
  Popover,
  PopoverContent,
  PopoverTrigger,
  ProgressBar,
  ScoreBadge,
  ScoreRing,
  SearchInput,
  SectionTabs,
  SegmentedControl,
  Select,
  SheetActions,
  SideSheet,
  Skeleton,
  SkeletonCard,
  SkeletonText,
  Spinner,
  StatCard,
  StatusPill,
  Switch,
  Tabs,
  TabsContent,
  Textarea,
  Tooltip,
} from '@/shared/ui'
import { SAMPLE_MARKDOWN } from './mockData'
import { ClientTableDemo, ServerTableDemo } from './ShowcaseTables'

const USERS = {
  student: { id: 1, name: 'Ayesha Khan', email: 'ayesha.khan@uni.edu', role: 'student', unread_notifications: 3 },
  teacher: { id: 2, name: 'Dr. Imran Malik', email: 'imran.malik@uni.edu', role: 'teacher', unread_notifications: 12 },
  admin: { id: 3, name: 'Sara Admin', email: 'admin@uni.edu', role: 'admin', unread_notifications: 0 },
}

const SECTIONS = [
  ['brand', 'Brand'],
  ['themes', 'Themes'],
  ['buttons', 'Buttons'],
  ['labels', 'Labels'],
  ['figures', 'Figures'],
  ['forms', 'Forms'],
  ['overlays', 'Overlays'],
  ['navigation', 'Navigation'],
  ['feedback', 'Feedback'],
  ['content', 'Content'],
  ['tables', 'Tables'],
]

function Section({ id, title, description, children }) {
  return (
    <section id={id} className="scroll-mt-24">
      <div className="mb-4">
        <h2 className="font-display text-lg font-semibold text-ink">{title}</h2>
        {description ? <p className="mt-0.5 text-sm text-ink-muted">{description}</p> : null}
      </div>
      {children}
    </section>
  )
}

function Row({ label, children }) {
  return (
    <div className="flex flex-col gap-2 border-b border-line py-4 first:pt-0 last:border-b-0 last:pb-0 md:flex-row md:items-start md:gap-6">
      <p className="w-36 shrink-0 pt-1.5 text-13 font-medium text-ink-subtle">{label}</p>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">{children}</div>
    </div>
  )
}

/** A miniature of the system in one theme — rendered twice, side by side. */
function ThemeSample({ theme }) {
  return (
    <div data-theme={theme} className="min-w-0 rounded-xl border border-line bg-canvas p-4 text-ink">
      <div className="mb-3 flex items-center justify-between">
        <Logo size="sm" />
        <span className="text-xs font-medium text-ink-subtle">{theme === 'dark' ? 'Night' : 'Iris'}</span>
      </div>
      <div className="rounded-lg border border-line bg-surface p-4 shadow-card">
        <div className="flex items-center gap-3">
          <IconTile icon={FileText} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">Essay 2 — Elicitation</p>
            <p className="text-xs text-ink-muted">SE-312 · Due in 3 days</p>
          </div>
          <StatusPill status="published" size="sm" />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button size="sm">Submit</Button>
          <Button size="sm" variant="secondary">
            Details
          </Button>
          <ScoreBadge score={12} size="sm" />
          <ScoreBadge score={31} size="sm" />
          <ScoreBadge score={58} size="sm" />
        </div>
        <Input placeholder="Search" aria-label="Sample input" containerClassName="mt-4" />
      </div>
      <div className="mt-3 grid grid-cols-4 gap-1.5">
        {['bg-action', 'bg-success', 'bg-warning', 'bg-danger', 'bg-info', 'bg-sidebar', 'bg-surface-sunk', 'bg-line-strong'].map((c) => (
          <span key={c} className={`h-6 rounded ${c} ring-1 ring-inset ring-line`} title={c} />
        ))}
        {['bg-highlight-1', 'bg-highlight-2', 'bg-highlight-3', 'bg-highlight-4'].map((c, i) => (
          <span key={c} className={`${c} h-6 rounded text-center text-2xs leading-6 text-ink`}>
            Match {i + 1}
          </span>
        ))}
      </div>
    </div>
  )
}

function UploadDemo() {
  const [file, setFile] = useState(null)
  const [progress, setProgress] = useState(undefined)
  const [uploading, setUploading] = useState(false)
  const timer = useRef(null)
  useEffect(() => () => clearInterval(timer.current), [])
  const start = () => {
    setUploading(true)
    setProgress(0)
    timer.current = setInterval(() => {
      setProgress((p) => {
        if (p >= 100) {
          clearInterval(timer.current)
          setUploading(false)
          toast.success('Submission received', { description: 'Receipt AG-7Q2F-KD9M' })
          return 100
        }
        return p + 10
      })
    }, 180)
  }
  return (
    <div className="w-full max-w-lg">
      <FileDropzone accept={['pdf', 'docx', 'txt']} maxMb={10} file={file} onFileChange={setFile} uploading={uploading} progress={progress} />
      {file && !uploading ? (
        <Button className="mt-3" icon={Upload} onClick={start}>
          Submit file
        </Button>
      ) : null}
    </div>
  )
}

export default function UiShowcasePage() {
  const [role, setRole] = useState('teacher')
  const { preference, setPreference } = useTheme()
  const [dialog, setDialog] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [tab, setTab] = useState('brief')
  const [view, setView] = useState('list')
  const [kind, setKind] = useState('text')
  const [exts, setExts] = useState(['pdf', 'docx'])
  const [chip, setChip] = useState([])
  const [day, setDay] = useState('')
  const [due, setDue] = useState('')
  const [check, setCheck] = useState(true)
  const [sw, setSw] = useState(true)
  const [q, setQ] = useState('')
  const [note, setNote] = useState('')
  const [loadingFigures, setLoadingFigures] = useState(false)

  return (
    <AppShell previewUser={USERS[role]}>
      <PageContainer>
        <PageHeader
          icon={Palette}
          title="UI kit"
          subtitle="Every AssignGuard primitive, in both themes. Dev builds only."
          actions={
            <>
              <SegmentedControl aria-label="Preview role" value={role} onValueChange={setRole} options={[{ value: 'student', label: 'Student' }, { value: 'teacher', label: 'Teacher' }, { value: 'admin', label: 'Admin' }]} />
              <SegmentedControl aria-label="Theme" value={preference} onValueChange={setPreference} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'System' }]} />
            </>
          }
        />

        <nav aria-label="Sections" className="mb-8 flex flex-wrap gap-1.5">
          {SECTIONS.map(([id, label]) => (
            <a key={id} href={`#${id}`} className="rounded-md border border-line bg-surface px-2.5 py-1 text-13 font-medium text-ink-muted shadow-xs transition-colors hover:text-ink">
              {label}
            </a>
          ))}
        </nav>

        <div className="flex flex-col gap-12">
          <Section id="brand" title="Brand" description="A shield cut from a document page: folded corner, knocked-out check. One colour, legible at 16px.">
            <Card padded className="flex flex-wrap items-center gap-8">
              <Logo size="lg" />
              <Logo />
              <div className="flex items-end gap-4 text-action">
                <LogoMark className="size-4" />
                <LogoMark className="size-6" />
                <LogoMark className="size-10" />
              </div>
              <div className="flex items-center gap-4 rounded-lg bg-sidebar px-4 py-3">
                <Logo tone="sidebar" />
                <LogoMark className="size-5 text-sidebar-ink" />
              </div>
            </Card>
          </Section>

          <Section id="themes" title="Themes" description="Iris (light, default) and Night (dark), rendered side by side from the same tokens.">
            <div className="grid gap-4 md:grid-cols-2">
              <ThemeSample theme="light" />
              <ThemeSample theme="dark" />
            </div>
          </Section>

          <Section id="buttons" title="Buttons">
            <Card padded>
              <Row label="Variants">
                <Button icon={Plus}>New assignment</Button>
                <Button variant="secondary">Secondary</Button>
                <Button variant="soft">Soft</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="danger" icon={Trash2}>
                  Delete
                </Button>
                <Button variant="danger-soft">Unenrol</Button>
                <Button variant="link">Link button</Button>
              </Row>
              <Row label="Sizes">
                <Button size="sm">Small</Button>
                <Button size="md">Medium</Button>
                <Button size="lg">Large</Button>
              </Row>
              <Row label="States">
                <Button loading>Saving</Button>
                <Button variant="secondary" loading>
                  Loading
                </Button>
                <Button disabled>Disabled</Button>
              </Row>
              <Row label="Icon buttons">
                <IconButton icon={Pencil} label="Edit" />
                <IconButton icon={Copy} label="Copy" variant="secondary" />
                <IconButton icon={Settings2} label="Settings" variant="soft" />
                <IconButton icon={Inbox} label="Inbox, 4 unread" badge={4} />
                <IconButton icon={LayoutGrid} label="Changed" dot />
                <IconButton icon={List} label="Active" active />
                <IconButton icon={MoreHorizontal} label="More" size="sm" />
              </Row>
            </Card>
          </Section>

          <Section id="labels" title="Labels, people and scores">
            <Card padded>
              <Row label="Badges">
                <Badge>PDF</Badge>
                <Badge tone="action">Teacher</Badge>
                <Badge tone="success">On time</Badge>
                <Badge tone="warning">2 days late</Badge>
                <Badge tone="danger">Rubric locked</Badge>
                <Badge tone="info">Code</Badge>
                <Badge tone="outline">Draft</Badge>
                <Badge mono>AG-7Q2F-KD9M</Badge>
              </Row>
              <Row label="Status pills">
                {['draft', 'scheduled', 'published', 'closed', 'submitted', 'late', 'graded', 'returned', 'processing', 'failed', 'dismissed', 'confirmed'].map((s) => (
                  <StatusPill key={s} status={s} />
                ))}
              </Row>
              <Row label="Avatars">
                {['Ayesha Khan', 'Bilal Ahmed', 'Fatima Malik', 'Hamza Raza', 'Zainab Shah'].map((n, i) => (
                  <Avatar key={n} name={n} size={['xs', 'sm', 'md', 'lg', 'md'][i]} />
                ))}
              </Row>
              <Row label="Similarity">
                <ScoreBadge score={8.4} />
                <ScoreBadge score={27.5} showBand />
                <ScoreBadge score={64.2} showBand />
                <ScoreBadge score={null} />
                <ScoreRing score={18} label="Similarity" />
                <ScoreRing score={33} label="Similarity" />
                <ScoreRing score={71.5} label="Similarity" size={72} />
              </Row>
              <Row label="Icon tiles">
                {['action', 'success', 'warning', 'danger', 'info', 'neutral', 'solid'].map((t) => (
                  <IconTile key={t} icon={ShieldAlert} tone={t} />
                ))}
              </Row>
            </Card>
          </Section>

          <Section id="figures" title="Summary figures" description="Numbers count up; cards stagger in. Toggle loading to see the skeletons.">
            <div className="mb-3 flex justify-end">
              <Button size="sm" variant="secondary" onClick={() => setLoadingFigures((v) => !v)}>
                {loadingFigures ? 'Show values' : 'Show loading'}
              </Button>
            </div>
            <FigureStrip
              loading={loadingFigures}
              items={[
                { label: 'To grade', value: 14, icon: ClipboardCheck, hint: 'across 3 assignments', to: '/dev/ui' },
                { label: 'Flagged', value: 3, icon: ShieldAlert, tone: 'danger', emphasis: true, hint: '≥ 40% similarity' },
                { label: 'On-time rate', value: 92.5, decimals: 1, unit: '%', icon: BookOpen, tone: 'success', delta: { value: '+4.1', direction: 'up', label: 'vs last essay' } },
                { label: 'Late submissions', value: 6, icon: Archive, tone: 'warning', delta: { value: '+2', direction: 'up', good: false, label: 'vs last week' } },
              ]}
            />
            <FigureStrip
              variant="strip"
              className="mt-4"
              loading={loadingFigures}
              items={[
                { label: 'Students', value: 128, icon: Users },
                { label: 'Assignments', value: 9, icon: FileText },
                { label: 'Average grade', value: 71.4, decimals: 1, unit: '%', icon: ClipboardCheck },
              ]}
            />
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <StatCard label="Receipts issued" value={342} icon={FileText} hint="this term" />
            </div>
          </Section>

          <Section id="forms" title="Forms" description="Labels above, errors replace hints, 16px inputs on touch, custom selects and pickers only.">
            <Card padded>
              <div className="grid gap-5 md:grid-cols-2">
                <Input label="Course title" placeholder="Software Requirements Engineering" hint="Shown to students." required />
                <Input label="Course code" defaultValue="SE312" error="Use the format SE-312." />
                <PasswordInput label="Password" defaultValue="hunter2-secret" />
                <SearchInput value={q} onValueChange={setQ} placeholder="Search students" containerClassName="self-end sm:w-full" />
                <Select
                  label="Assignment kind"
                  value={kind}
                  onValueChange={setKind}
                  options={[
                    { value: 'text', label: 'Text (essay, report)', hint: 'PDF, DOCX, TXT' },
                    { value: 'code', label: 'Code', hint: 'Comments and literals ignored in matching' },
                  ]}
                />
                <MultiSelect
                  label="Allowed file types"
                  value={exts}
                  onChange={setExts}
                  options={['pdf', 'docx', 'txt', 'md', 'py', 'java', 'c', 'cpp', 'js', 'php', 'sql'].map((e) => ({ value: e, label: `.${e}` }))}
                />
                <DatePicker label="Publish on" value={day} onChange={setDay} clearable hint="Leave empty to publish now." />
                <DateTimePicker label="Due" value={due} onChange={setDue} required min={new Date()} />
                <Textarea label="Note to your teacher" placeholder="Optional" maxLength={300} showCount value={note} onChange={(e) => setNote(e.target.value)} containerClassName="md:col-span-2" />
                <div className="flex flex-col gap-4">
                  <Checkbox label="Show similarity to students" description="Students see only their own score." checked={check} onCheckedChange={setCheck} />
                  <Checkbox label="Disabled option" disabled />
                </div>
                <div className="flex flex-col gap-4">
                  <Switch label="Check similarity" description="Compare submissions inside this course." checked={sw} onCheckedChange={setSw} />
                  <Switch label="Allow late submissions" description="Penalty applies per day." />
                </div>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-line pt-5">
                <SegmentedControl aria-label="View" value={view} onValueChange={setView} options={[{ value: 'list', label: 'List', icon: List }, { value: 'grid', label: 'Grid', icon: LayoutGrid }]} />
                <Select variant="filter" label="Term" value="" onValueChange={() => {}} options={[{ value: '', label: 'All' }, { value: 'f26', label: 'Fall 2026' }]} />
                <Select variant="filter" label="Course" value="se312" onValueChange={() => {}} options={[{ value: '', label: 'All' }, { value: 'se312', label: 'SE-312' }]} />
                <FilterChip label="Status" multiple value={chip} onChange={setChip} options={[{ value: 'late', label: 'Late' }, { value: 'graded', label: 'Graded' }, { value: 'flagged', label: 'Flagged' }]} />
                <FilterChip label="Kind" value="code" onChange={() => {}} options={[{ value: 'code', label: 'Code' }, { value: 'text', label: 'Text' }]} />
              </div>
              <div className="mt-6 border-t border-line pt-5">
                <p className="mb-3 text-13 font-medium text-ink-subtle">File upload (drop a file, then submit to see progress)</p>
                <UploadDemo />
              </div>
            </Card>
          </Section>

          <Section id="overlays" title="Overlays">
            <Card padded>
              <Row label="Modal">
                <Button variant="secondary" onClick={() => setDialog(true)}>
                  Open dialog
                </Button>
                <Button variant="secondary" onClick={() => setConfirm(true)}>
                  Confirm dialog
                </Button>
                <Button variant="secondary" onClick={() => setSheet(true)}>
                  Side sheet
                </Button>
              </Row>
              <Row label="Menus">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="secondary" iconEnd={MoreHorizontal}>
                      Actions
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuItem icon={Pencil}>Edit</DropdownMenuItem>
                    <DropdownMenuItem icon={Copy}>Duplicate</DropdownMenuItem>
                    <DropdownMenuItem icon={Archive}>Close assignment</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem icon={Trash2} danger>
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="secondary">Popover</Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-72">
                    <p className="text-sm font-semibold text-ink">Join code</p>
                    <p className="mt-1 font-mono text-lg tracking-[0.12em] text-ink">K7P2QX9M</p>
                    <p className="mt-1 text-13 text-ink-muted">Share it with students to let them join.</p>
                  </PopoverContent>
                </Popover>
                <Tooltip content="Copies the receipt code">
                  <Button variant="ghost" icon={Copy}>
                    Hover for tooltip
                  </Button>
                </Tooltip>
              </Row>
              <Row label="Toasts">
                <Button variant="secondary" onClick={() => toast.success('Grades released', { description: '24 students notified' })}>
                  Success
                </Button>
                <Button variant="secondary" onClick={() => toast.error('Upload failed', { description: 'The file is 14 MB; the limit is 10 MB.' })}>
                  Error
                </Button>
                <Button variant="secondary" onClick={() => toast.warning('Deadline in 2 hours')}>
                  Warning
                </Button>
                <Button variant="secondary" onClick={() => toast('Draft saved', { action: { label: 'Undo', onClick: () => {} } })}>
                  With action
                </Button>
              </Row>
            </Card>
            <Dialog
              open={dialog}
              onOpenChange={setDialog}
              icon={BookOpen}
              title="Join a course"
              description="Enter the 8-character code from your teacher."
              footer={
                <>
                  <Button variant="secondary" onClick={() => setDialog(false)}>
                    Cancel
                  </Button>
                  <Button onClick={() => setDialog(false)}>Join course</Button>
                </>
              }
            >
              <Input label="Join code" placeholder="K7P2QX9M" className="font-mono uppercase tracking-[0.12em]" />
            </Dialog>
            <ConfirmDialog
              open={confirm}
              onOpenChange={setConfirm}
              title="Archive SE-312?"
              description="Students keep read access to their grades. You can't add assignments to an archived course."
              confirmLabel="Archive course"
              typeToConfirm="SE-312"
              onConfirm={() => {
                setConfirm(false)
                toast.success('Course archived')
              }}
            />
            <SideSheet
              open={sheet}
              onOpenChange={setSheet}
              icon={UserRound}
              title="Ayesha Khan"
              description="FA23-BSE-101 · ayesha.khan@uni.edu"
              status={<StatusPill status="active" />}
              footer={
                <SheetActions
                  start={
                    <Button variant="ghost" onClick={() => setSheet(false)}>
                      Cancel
                    </Button>
                  }
                >
                  <Button onClick={() => setSheet(false)}>Save changes</Button>
                </SheetActions>
              }
            >
              <div className="flex flex-col gap-5">
                <Input label="Full name" defaultValue="Ayesha Khan" />
                <Input label="Email" defaultValue="ayesha.khan@uni.edu" />
                <Select label="Role" value="student" onValueChange={() => {}} options={[{ value: 'student', label: 'Student' }, { value: 'teacher', label: 'Teacher' }]} />
                <KeyValueList
                  items={[
                    { label: 'Joined', value: '2 Sep 2026' },
                    { label: 'Last sign-in', value: 'Today, 09:41' },
                    { label: 'Courses', value: '4' },
                  ]}
                />
              </div>
            </SideSheet>
          </Section>

          <Section id="navigation" title="Navigation" description="Page header, route tabs and in-page tabs.">
            <Card padded>
              <PageHeader
                back={{ to: '/dev/ui', label: 'SE-312' }}
                icon={FileText}
                title="Essay 2 — Elicitation"
                badge={<StatusPill status="published" />}
                subtitle="Software Requirements Engineering"
                meta={
                  <>
                    <span>Due Fri 28 Nov, 23:59</span>
                    <span aria-hidden="true">·</span>
                    <span>20 points</span>
                  </>
                }
                actions={
                  <>
                    <Button variant="secondary" icon={Pencil}>
                      Edit
                    </Button>
                    <Button icon={Megaphone}>Publish</Button>
                  </>
                }
                className="mb-6"
              />
              <SectionTabs
                aria-label="Demo sections"
                className="mb-6"
                items={[
                  { to: '/dev/ui', label: 'Overview', icon: LayoutGrid, end: true },
                  { to: '/dev/ui/submissions', label: 'Submissions', icon: Inbox, count: 18 },
                  { to: '/dev/ui/similarity', label: 'Similarity', icon: ScanSearch },
                ]}
              />
              <Tabs
                aria-label="Assignment"
                value={tab}
                onValueChange={setTab}
                items={[
                  { value: 'brief', label: 'Brief' },
                  { value: 'rubric', label: 'Rubric', count: 4 },
                  { value: 'files', label: 'Files', count: 2 },
                ]}
              >
                <TabsContent value="brief">
                  <SkeletonText lines={2} />
                </TabsContent>
                <TabsContent value="rubric">
                  <p className="text-sm text-ink-muted">Four criteria, 20 points.</p>
                </TabsContent>
                <TabsContent value="files">
                  <p className="text-sm text-ink-muted">handout.pdf, template.docx</p>
                </TabsContent>
              </Tabs>
            </Card>
          </Section>

          <Section id="feedback" title="Feedback and states">
            <div className="grid gap-4 lg:grid-cols-2">
              <Card padded className="flex flex-col gap-3">
                <Alert tone="info" title="Similarity is a flag, not a verdict">
                  Review the matched passages before you decide.
                </Alert>
                <Alert tone="success" title="Receipt verified" />
                <Alert tone="warning" title="Deadline passed">
                  Late submissions lose 10% per day.
                </Alert>
                <Alert tone="danger" title="Couldn't sign you in">
                  These credentials do not match our records.
                </Alert>
              </Card>
              <Card padded className="flex flex-col gap-5">
                <ProgressBar value={18} max={24} label="Submitted" valueText="18 of 24" tone="success" />
                <ProgressBar value={42} label="Graded" showValue />
                <ProgressBar label="Checking similarity" tone="info" />
                <div className="flex items-center gap-4 text-ink-muted">
                  <Spinner size="sm" /> <Spinner /> <Spinner size="lg" />
                </div>
                <div className="flex items-center gap-3">
                  <Skeleton className="size-10 rounded-lg" />
                  <div className="flex-1">
                    <Skeleton className="h-4 w-1/3" />
                    <Skeleton className="mt-2 h-3 w-1/2" />
                  </div>
                </div>
              </Card>
              <Card>
                <EmptyState icon={BookOpen} title="No courses yet" description="Join a course with the code from your teacher." action={<Button icon={Plus}>Join a course</Button>} />
              </Card>
              <Card>
                <ErrorState description="The server did not answer in time." onRetry={() => toast('Retrying…')} />
              </Card>
              <SkeletonCard />
              <Card>
                <EmptyState compact tone="success" icon={ClipboardCheck} title="All caught up" description="Nothing left to grade." />
              </Card>
            </div>
          </Section>

          <Section id="content" title="Content">
            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader title="Instructions" description="Rendered from Markdown (safe subset, no HTML)." icon={FileText} />
                <CardBody>
                  <Markdown source={SAMPLE_MARKDOWN} />
                </CardBody>
              </Card>
              <Card>
                <CardHeader title="Receipt" description="Key–value list" />
                <CardBody>
                  <KeyValueList
                    items={[
                      { label: 'Receipt code', value: 'AG-7Q2F-KD9M', mono: true },
                      { label: 'Assignment', value: 'Essay 2 — Elicitation' },
                      { label: 'Submitted', value: 'Mon 24 Nov 2026, 21:14' },
                      { label: 'File', value: 'essay-2-final.pdf · 1.2 MB' },
                      { label: 'SHA-256', value: '3f9a1c0e8b4d2a7f6e5c9b1d0a8f7e6d5c4b3a2918f7e6d5c4b3a29180c21e', mono: true },
                    ]}
                  />
                </CardBody>
              </Card>
            </div>
          </Section>

          <Section id="tables" title="Tables" description="Client and server modes. Try search, filters, sorting, column picker, density, selection, row menu, paging and the phone layout.">
            <div className="flex flex-col gap-6">
              <ClientTableDemo />
              <ServerTableDemo />
            </div>
          </Section>
        </div>
      </PageContainer>
    </AppShell>
  )
}
