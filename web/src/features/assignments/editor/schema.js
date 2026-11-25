import { addDays, setHours, setMinutes, setSeconds } from 'date-fns'
import { z } from 'zod'
import { toDate } from '@/core/format'

/** File types the extractor reads (backend TextExtractor::supportedExtensions). */
export const EXTENSION_GROUPS = [
  { label: 'Documents', items: ['pdf', 'docx', 'txt', 'md'] },
  { label: 'Code', items: ['py', 'java', 'c', 'cpp', 'h', 'js', 'jsx', 'ts', 'php', 'html', 'css', 'sql', 'json'] },
]
export const DOC_DEFAULTS = ['pdf', 'docx', 'txt']
export const CODE_DEFAULTS = ['py', 'java', 'c', 'cpp', 'js', 'txt']

const num = (msg) => z.number({ error: msg })

export const editorSchema = z
  .object({
    title: z.string().trim().min(3, 'Give the assignment a title of at least 3 characters.').max(200, 'Keep the title under 200 characters.'),
    instructions: z.string().max(20000, 'Keep the instructions under 20,000 characters.'),
    kind: z.enum(['text', 'code']),
    publish_at: z.string(),
    due_at: z.string().min(1, 'Set a due date.'),
    late_until: z.string(),
    late_penalty_per_day: num('Enter a percentage.').min(0, 'Use 0 to 100.').max(100, 'Use 0 to 100.'),
    max_points: num('Enter max points.').gt(0, 'Max points must be more than 0.').max(1000, 'At most 1,000 points.'),
    allowed_extensions: z.array(z.string()).min(1, 'Allow at least one file type.'),
    max_file_mb: num('Enter a size in MB.').int('Use a whole number.').min(1, 'At least 1 MB.').max(50, 'At most 50 MB.'),
    max_attempts: num('Enter a number.').int().min(1).max(10),
    similarity_enabled: z.boolean(),
    similarity_threshold: num('Enter a threshold.').int('Use a whole number.').min(10, 'Use 10 to 95.').max(95, 'Use 10 to 95.'),
    show_similarity_to_students: z.boolean(),
    starter_text: z.string().max(20000, 'Keep the starter text under 20,000 characters.'),
    rubric: z
      .array(
        z.object({
          cid: z.any().optional(),
          title: z.string().trim().min(2, 'Name the criterion.').max(200, 'Keep it under 200 characters.'),
          description: z.string().max(2000, 'Keep it under 2,000 characters.'),
          max_points: num('Enter points.').gt(0, 'More than 0.').max(1000, 'At most 1,000.'),
        }),
      )
      .max(20, 'At most 20 criteria.'),
  })
  .superRefine((v, ctx) => {
    const due = toDate(v.due_at)
    const late = toDate(v.late_until)
    const pub = toDate(v.publish_at)
    if (due && late && late < due) ctx.addIssue({ code: 'custom', path: ['late_until'], message: 'The late window must end on or after the due date.' })
    if (due && pub && pub >= due) ctx.addIssue({ code: 'custom', path: ['publish_at'], message: 'The publish date must be before the due date.' })
  })

const endOfDayIn = (days) => setSeconds(setMinutes(setHours(addDays(new Date(), days), 23), 59), 0).toISOString()

const SUPPORTED = EXTENSION_GROUPS.flatMap((g) => g.items)

/** Upload defaults for a new assignment from app-config (admin settings), else the built-in ones. */
export const uploadDefaults = (config) => {
  const exts = (config?.default_allowed_extensions ?? []).filter((e) => SUPPORTED.includes(e))
  return { allowed_extensions: exts.length ? exts : DOC_DEFAULTS, max_file_mb: Number(config?.default_max_file_mb) || 10 }
}

export const blankAssignment = (config) => ({
  title: '',
  instructions: '',
  kind: 'text',
  publish_at: '',
  due_at: endOfDayIn(7),
  late_until: '',
  late_penalty_per_day: 10,
  max_points: 100,
  ...uploadDefaults(config),
  max_attempts: 3,
  similarity_enabled: true,
  similarity_threshold: 40,
  show_similarity_to_students: false,
  starter_text: '',
  rubric: [],
})

export const toForm = (a) => ({
  title: a.title ?? '',
  instructions: a.instructions ?? '',
  kind: a.kind ?? 'text',
  publish_at: a.publish_at ?? '',
  due_at: a.due_at ?? '',
  late_until: a.late_until ?? '',
  late_penalty_per_day: Number(a.late_penalty_per_day ?? 0),
  max_points: Number(a.max_points ?? 100),
  allowed_extensions: a.allowed_extensions ?? DOC_DEFAULTS,
  max_file_mb: Number(a.max_file_mb ?? 10),
  max_attempts: Number(a.max_attempts ?? 3),
  similarity_enabled: Boolean(a.similarity_enabled),
  similarity_threshold: Number(a.similarity_threshold ?? 40),
  show_similarity_to_students: Boolean(a.show_similarity_to_students),
  starter_text: a.starter_text ?? '',
  rubric: (a.rubric ?? []).map((c) => ({ cid: c.id, title: c.title, description: c.description ?? '', max_points: Number(c.max_points) })),
})

/** Form → assignment body (rubric goes separately). Empty dates are sent as null. */
export const toBody = (v, { withMaxPoints }) => {
  const body = {
    title: v.title.trim(),
    instructions: v.instructions || null,
    kind: v.kind,
    publish_at: v.publish_at || null,
    due_at: v.due_at,
    late_until: v.late_until || null,
    late_penalty_per_day: v.late_until ? v.late_penalty_per_day : 0,
    allowed_extensions: v.allowed_extensions,
    max_file_mb: v.max_file_mb,
    max_attempts: v.max_attempts,
    similarity_enabled: v.similarity_enabled,
    similarity_threshold: v.similarity_threshold,
    show_similarity_to_students: v.show_similarity_to_students,
    starter_text: v.starter_text || null,
  }
  if (withMaxPoints) body.max_points = v.max_points
  return body
}

export const toCriteria = (rubric) => rubric.map((c) => ({ title: c.title.trim(), description: c.description?.trim() || null, max_points: Number(c.max_points) }))

/** Server field → form field (rubric errors come back as criteria.N.field). */
export const mapServerField = (key) => key.replace(/^criteria\.(\d+)\./, 'rubric.$1.')

export const SECTION_OF = {
  title: 'details',
  instructions: 'details',
  kind: 'details',
  publish_at: 'schedule',
  due_at: 'schedule',
  late_until: 'schedule',
  late_penalty_per_day: 'schedule',
  allowed_extensions: 'rules',
  max_file_mb: 'rules',
  max_attempts: 'rules',
  similarity_enabled: 'integrity',
  similarity_threshold: 'integrity',
  show_similarity_to_students: 'integrity',
  starter_text: 'integrity',
  max_points: 'rubric',
  rubric: 'rubric',
}
