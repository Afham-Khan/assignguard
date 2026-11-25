import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { CalendarClock, FileText, ListChecks, Paperclip, Save, Send, ShieldCheck, SlidersHorizontal } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { useAppConfig } from '@/core/appConfig'
import { ApiError, apiQuery } from '@/core/query'
import { dashboardKeys } from '@/features/dashboard/hooks/useDashboard'
import { cn } from '@/shared/lib/cn'
import { useUnsavedChanges } from '@/shared/lib/useUnsavedChanges'
import { Alert, Button, Kbd } from '@/shared/ui'
import { assignmentKeys } from '../hooks/useAssignments'
import { teacherAssignmentApi } from '../hooks/useTeacherAssignment'
import { FilesSection } from './FilesSection'
import { RubricSection } from './RubricSection'
import { blankAssignment, editorSchema, mapServerField, SECTION_OF, toBody, toCriteria, toForm, uploadDefaults } from './schema'
import { DetailsSection, EditorSection, IntegritySection, RulesSection, ScheduleSection } from './Sections'

const SECTIONS = [
  { id: 'details', label: 'Details', icon: FileText },
  { id: 'schedule', label: 'Schedule', icon: CalendarClock },
  { id: 'rules', label: 'Submission rules', icon: SlidersHorizontal },
  { id: 'integrity', label: 'Integrity', icon: ShieldCheck },
  { id: 'rubric', label: 'Rubric', icon: ListChecks },
  { id: 'files', label: 'Files', icon: Paperclip },
]

const PUBLISH_HINT = {
  'due-date-required': 'schedule',
  'due-in-past': 'schedule',
  'rubric-required': 'rubric',
  'has-submissions': 'rules',
  'rubric-locked': 'rubric',
  'rubric-defines-points': 'rubric',
}

function SectionNav({ active, errorSections }) {
  return (
    <nav aria-label="Editor sections" className="sticky-safe top-[calc(var(--topbar-h)+24px)] hidden lg:block">
      <ul className="space-y-0.5">
        {SECTIONS.map((s) => {
          const Icon = s.icon
          const on = active === s.id
          return (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                aria-current={on ? 'true' : undefined}
                onClick={(e) => {
                  e.preventDefault()
                  document.getElementById(s.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  window.history.replaceState(null, '', `#${s.id}`)
                }}
                className={cn(
                  'flex h-9 items-center gap-2.5 rounded-md px-3 text-sm font-medium transition-colors duration-150',
                  on ? 'bg-surface text-ink shadow-xs ring-1 ring-line' : 'text-ink-muted hover:bg-surface-hover hover:text-ink',
                )}
              >
                <Icon className={cn('size-4 shrink-0', on ? 'text-action' : 'text-ink-subtle')} aria-hidden="true" />
                <span className="flex-1 truncate">{s.label}</span>
                {errorSections.has(s.id) ? <span className="size-1.5 rounded-full bg-danger" aria-label="has errors" /> : null}
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

function useActiveSection() {
  const [active, setActive] = useState('details')
  useEffect(() => {
    const els = SECTIONS.map((s) => document.getElementById(s.id)).filter(Boolean)
    if (!els.length || typeof IntersectionObserver === 'undefined') return undefined
    const visible = new Map()
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => visible.set(en.target.id, en.isIntersecting ? en.intersectionRatio : 0))
        const first = SECTIONS.find((s) => (visible.get(s.id) ?? 0) > 0)
        if (first) setActive(first.id)
      },
      { rootMargin: '-80px 0px -55% 0px', threshold: [0, 0.01] },
    )
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [])
  return active
}

/**
 * One page for creating and editing an assignment. Save = details → rubric → files (→ publish), each step
 * reported on its own so a later failure never hides what already saved.
 */
export function AssignmentEditor({ assignment, courseId }) {
  const editing = Boolean(assignment)
  const navigate = useNavigate()
  const location = useLocation()
  const qc = useQueryClient()
  const { config } = useAppConfig()
  const [defaults] = useState(() => (assignment ? toForm(assignment) : blankAssignment(config)))
  const savedRubric = useRef(JSON.stringify(toCriteria(defaults.rubric)))
  const form = useForm({ resolver: zodResolver(editorSchema), defaultValues: defaults, mode: 'onTouched' })
  const { handleSubmit, formState, reset, setError, getValues } = form
  const [queued, setQueued] = useState([])
  const [removed, setRemoved] = useState([])
  const [saving, setSaving] = useState(null)
  const [banner, setBanner] = useState(location.state?.banner ?? null)
  const active = useActiveSection()
  const bannerRef = useRef(null)

  const hasSubmissions = Boolean(assignment?.has_submissions)
  const rubricLocked = Boolean(assignment?.rubric_locked)
  const isDraft = !assignment || assignment.status === 'draft'
  const dirty = formState.isDirty || queued.length > 0 || removed.length > 0

  // A new assignment opened before app-config arrived: take the admin's upload defaults once, if untouched.
  const configApplied = useRef(Boolean(config))
  useEffect(() => {
    if (editing || !config || configApplied.current) return
    configApplied.current = true
    if (!formState.isDirty) reset({ ...getValues(), ...uploadDefaults(config) })
  }, [config, editing, formState.isDirty, reset, getValues])
  const guard = useUnsavedChanges(dirty && !saving)

  useEffect(() => {
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'start' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (banner) bannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [banner])

  const errorSections = new Set(Object.keys(formState.errors).map((k) => SECTION_OF[k]).filter(Boolean))

  const showBanner = (b) => setBanner(b)

  const applyFieldErrors = (errors) => {
    let any = false
    Object.entries(errors ?? {}).forEach(([key, msgs], i) => {
      const name = mapServerField(key)
      setError(name, { type: 'server', message: Array.isArray(msgs) ? msgs[0] : String(msgs) }, { shouldFocus: i === 0 })
      any = true
    })
    return any
  }

  const save = async (values, { publish }) => {
    setSaving(publish ? 'publish' : 'save')
    setBanner(null)
    const steps = []
    let current = assignment
    const rubricRows = values.rubric
    const rubricDirty = !rubricLocked && JSON.stringify(toCriteria(rubricRows)) !== savedRubric.current
    const goingRaw = editing && rubricDirty && rubricRows.length === 0 && (assignment.rubric?.length ?? 0) > 0

    try {
      // 1. Rubric → raw score: clear the rubric first, else the API refuses max_points (rubric-defines-points).
      if (goingRaw) {
        await teacherAssignmentApi.saveRubric(assignment.id, [])
      }
      // 2. Details.
      const withMaxPoints = rubricRows.length === 0 && !rubricLocked
      const body = toBody(values, { withMaxPoints })
      if (editing && hasSubmissions) {
        delete body.kind
        delete body.allowed_extensions
      }
      current = editing ? await teacherAssignmentApi.update(assignment.id, body) : await teacherAssignmentApi.create(courseId, body)
      steps.push('details')
    } catch (e) {
      setSaving(null)
      if (e instanceof ApiError && e.status === 422 && applyFieldErrors(e.errors)) {
        showBanner({ tone: 'danger', title: 'Check the highlighted fields', text: 'Nothing was saved yet.' })
      } else {
        showBanner({ tone: 'danger', title: 'Assignment not saved', text: e.message, section: PUBLISH_HINT[e.code] })
      }
      return
    }

    const problems = []
    // 3. Rubric.
    if (rubricDirty && !goingRaw && rubricRows.length > 0) {
      try {
        const r = await teacherAssignmentApi.saveRubric(current.id, toCriteria(rubricRows))
        current = { ...current, rubric: r.criteria, max_points: r.max_points }
      } catch (e) {
        if (e instanceof ApiError && e.status === 422) applyFieldErrors(e.errors)
        problems.push({ what: 'Rubric', message: e.message, section: 'rubric' })
      }
    }
    // 4. Files.
    const failedUploads = []
    for (const fileId of removed) {
      try {
        await teacherAssignmentApi.deleteFile(current.id, fileId)
      } catch (e) {
        problems.push({ what: 'Removing a file', message: e.message, section: 'files' })
      }
    }
    for (const file of queued) {
      try {
        await teacherAssignmentApi.uploadFile(current.id, file)
      } catch (e) {
        failedUploads.push(file)
        problems.push({ what: file.name, message: e.errors?.file?.[0] ?? e.message, section: 'files' })
      }
    }
    // 5. Publish (only when everything before it saved).
    let published = false
    if (publish && problems.length === 0) {
      try {
        current = await teacherAssignmentApi.action(current.id, 'publish')
        published = true
      } catch (e) {
        problems.push({ what: 'Publishing', message: e.message, section: PUBLISH_HINT[e.code] })
      }
    }

    // Fresh detail (files + rubric_locked etc.) for the cache, then settle the form.
    const fresh = await qc.fetchQuery({ queryKey: assignmentKeys.detail(current.id), queryFn: ({ signal }) => apiQuery({ url: `/assignments/${current.id}`, signal }), staleTime: 0 }).catch(() => current)
    qc.invalidateQueries({ queryKey: assignmentKeys.courseLists() })
    qc.invalidateQueries({ queryKey: dashboardKeys.me })
    setSaving(null)

    const keepValues = getValues()
    const rubricFailed = problems.some((p) => p.section === 'rubric')
    if (!rubricFailed) savedRubric.current = JSON.stringify(toCriteria(toForm(fresh).rubric))
    reset(rubricFailed ? { ...toForm(fresh), rubric: keepValues.rubric } : toForm(fresh), { keepErrors: rubricFailed })
    setRemoved([])
    setQueued(failedUploads)

    if (problems.length) {
      const b = {
        tone: 'warning',
        title: published ? 'Published, with problems' : steps.length ? 'Details saved, but not everything' : 'Not saved',
        list: problems,
      }
      if (!editing) {
        guard.skipNext()
        navigate(`/assignments/${current.id}/edit`, { replace: true, state: { banner: { ...b, list: problems.map((p) => (p.section === 'files' && failedUploads.length ? { ...p, message: `${p.message} Add the file again.` } : p)) } } })
      } else showBanner(b)
      return
    }

    if (published) {
      toast.success(fresh.is_scheduled ? 'Assignment scheduled. Students see it at the publish time.' : 'Assignment published. Students have been notified.')
      guard.skipNext()
      navigate(`/assignments/${current.id}/overview`)
    } else if (!editing) {
      toast.success('Draft saved. AI rubric suggestions are now available.')
      guard.skipNext()
      navigate(`/assignments/${current.id}/edit`, { replace: true })
    } else {
      toast.success('Changes saved.')
    }
  }

  const onInvalid = (errors) => {
    const first = SECTIONS.find((s) => Object.keys(errors).some((k) => SECTION_OF[k] === s.id))
    showBanner({ tone: 'danger', title: 'Check the highlighted fields', text: first ? `Start with ${first.label}.` : undefined, section: first?.id })
  }

  const submit = (publish) => handleSubmit((v) => save(v, { publish }), onInvalid)

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (!saving) submit(false)()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const goTo = (section) => document.getElementById(section)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <form noValidate onSubmit={(e) => e.preventDefault()} className="grid gap-6 lg:grid-cols-[200px_minmax(0,1fr)] xl:gap-8">
      <div>
        <SectionNav active={active} errorSections={errorSections} />
      </div>
      <div className="min-w-0 space-y-5">
        {banner ? (
          <div ref={bannerRef}>
            <Alert
              tone={banner.tone}
              title={banner.title}
              action={
                banner.section ? (
                  <Button size="sm" variant="secondary" onClick={() => goTo(banner.section)}>
                    Go to {SECTIONS.find((s) => s.id === banner.section)?.label}
                  </Button>
                ) : null
              }
            >
              {banner.text ? <p>{banner.text}</p> : null}
              {banner.list ? (
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {banner.list.map((p, i) => (
                    <li key={i}>
                      <span className="font-medium text-ink">{p.what}:</span> {p.message}{' '}
                      {p.section ? (
                        <button type="button" className="font-medium text-action hover:underline" onClick={() => goTo(p.section)}>
                          Fix
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
            </Alert>
          </div>
        ) : null}
        <DetailsSection form={form} locked={hasSubmissions} />
        <ScheduleSection form={form} icon={CalendarClock} />
        <RulesSection form={form} icon={SlidersHorizontal} locked={hasSubmissions} />
        <IntegritySection form={form} icon={ShieldCheck} />
        <RubricSection form={form} assignmentId={assignment?.id} locked={rubricLocked} />
        <FilesSection
          section={EditorSection}
          files={assignment?.files ?? []}
          removed={removed}
          onToggleRemove={(id) => setRemoved((r) => (r.includes(id) ? r.filter((x) => x !== id) : [...r, id]))}
          queued={queued}
          onQueue={(f) => setQueued((q) => [...q, f])}
          onUnqueue={(i) => setQueued((q) => q.filter((_, j) => j !== i))}
        />

        <div className="sticky-safe bottom-3 z-20 pb-safe">
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 shadow-raised sm:px-5">
            <p className="mr-auto flex min-w-0 items-center gap-2 text-13 text-ink-muted" aria-live="polite">
              <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', dirty ? 'bg-warning' : 'bg-success')} />
              {dirty ? 'Unsaved changes' : editing ? 'All changes saved' : 'New draft'}
              <span className="hidden items-center gap-1 text-ink-subtle md:inline-flex">
                · <Kbd>Ctrl</Kbd>
                <Kbd>S</Kbd> saves
              </span>
            </p>
            <div className="flex w-full items-center gap-2 sm:w-auto [&>*]:max-sm:flex-1">
              <Button asChild variant="ghost" className="max-sm:hidden">
                <Link to={editing ? `/assignments/${assignment.id}/overview` : courseId ? `/courses/${courseId}/assignments` : '/courses'}>Cancel</Link>
              </Button>
              {isDraft ? (
                <>
                  <Button variant="secondary" icon={Save} loading={saving === 'save'} disabled={Boolean(saving)} onClick={() => submit(false)()}>
                    Save draft
                  </Button>
                  <Button icon={Send} loading={saving === 'publish'} disabled={Boolean(saving)} onClick={() => submit(true)()}>
                    Publish
                  </Button>
                </>
              ) : (
                <Button icon={Save} loading={saving === 'save'} disabled={Boolean(saving) || !dirty} onClick={() => submit(false)()}>
                  Save changes
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
      {guard.dialog}
    </form>
  )
}
