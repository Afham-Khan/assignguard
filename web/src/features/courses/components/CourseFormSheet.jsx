import { zodResolver } from '@hookform/resolvers/zod'
import { BookOpen, Pencil } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { applyServerErrors } from '@/core/forms'
import { Alert, Button, Input, Select, SheetActions, SideSheet, Textarea } from '@/shared/ui'
import { currentTerm, termOptions } from '../courseTerms'
import { useCreateCourse, useUpdateCourse } from '../hooks/useCourses'

const schema = z.object({
  code: z
    .string()
    .trim()
    .min(1, 'Enter a course code, e.g. SE-312.')
    .max(20, 'Keep the code under 20 characters.')
    .regex(/^[A-Za-z0-9][A-Za-z0-9\- ]*$/, 'Use letters, numbers, spaces and dashes, e.g. SE-312.'),
  title: z.string().trim().min(3, 'Enter a title of at least 3 characters.').max(190, 'Keep the title under 190 characters.'),
  section: z.string().trim().max(20, 'Keep the section under 20 characters.'),
  term: z.string().min(1, 'Choose a term.'),
  description: z.string().max(5000, 'Keep the description under 5,000 characters.'),
})

const FIELDS = ['code', 'title', 'section', 'term', 'description']
const blank = () => ({ code: '', title: '', section: '', term: currentTerm(), description: '' })

/** New course / edit course (same form). `course` set → edit. */
export function CourseFormSheet({ open, onOpenChange, course }) {
  const editing = Boolean(course)
  const navigate = useNavigate()
  const create = useCreateCourse()
  const update = useUpdateCourse(course?.id)
  const mutation = editing ? update : create
  const [banner, setBanner] = useState(null)
  const terms = useMemo(() => termOptions([course?.term]), [course?.term])

  const { register, handleSubmit, control, reset, setError, watch, formState } = useForm({ resolver: zodResolver(schema), defaultValues: blank() })
  const { errors, isDirty } = formState

  useEffect(() => {
    if (!open) return
    setBanner(null)
    reset(
      course
        ? { code: course.code ?? '', title: course.title ?? '', section: course.section ?? '', term: course.term ?? currentTerm(), description: course.description ?? '' }
        : blank(),
    )
  }, [open, course, reset])

  const onSubmit = handleSubmit(async (values) => {
    setBanner(null)
    const body = { ...values, code: values.code.toUpperCase(), section: values.section || null, description: values.description || null }
    try {
      const saved = await mutation.mutateAsync(body)
      onOpenChange(false)
      if (editing) toast.success('Course updated')
      else {
        toast.success(`${saved.code} created`, { description: 'Share the join code with your students.' })
        navigate(`/courses/${saved.id}`)
      }
    } catch (err) {
      if (err.status === 422 && applyServerErrors(err, setError, { fields: FIELDS })) return
      setBanner(err.message)
    }
  })

  const description = watch('description')

  return (
    <SideSheet
      open={open}
      onOpenChange={onOpenChange}
      icon={editing ? Pencil : BookOpen}
      title={editing ? `Edit ${course.code}` : 'New course'}
      description={editing ? 'Changes show to enrolled students right away.' : 'Students join with the code you get after creating it.'}
      footer={
        <SheetActions
          start={
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
          }
        >
          <Button type="submit" form="course-form" loading={mutation.isPending} disabled={editing && !isDirty}>
            {editing ? 'Save changes' : 'Create course'}
          </Button>
        </SheetActions>
      }
    >
      <form id="course-form" onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        {banner ? <Alert tone="danger">{banner}</Alert> : null}
        <div className="grid gap-5 sm:grid-cols-[1fr_120px]">
          <Input
            label="Course code"
            required
            autoComplete="off"
            autoCapitalize="characters"
            placeholder="SE-312"
            className="font-mono uppercase placeholder:font-body placeholder:normal-case"
            error={errors.code?.message}
            {...register('code')}
          />
          <Input label="Section" placeholder="A" autoComplete="off" error={errors.section?.message} {...register('section')} />
        </div>
        <Input label="Title" required placeholder="Web Engineering" error={errors.title?.message} {...register('title')} />
        <Controller
          name="term"
          control={control}
          render={({ field, fieldState }) => <Select label="Term" required options={terms} {...field} error={fieldState.error?.message} />}
        />
        <Textarea
          label="Description"
          hint="Optional. Markdown is supported. Students see it on the course page."
          rows={5}
          maxLength={5000}
          showCount
          value={description}
          error={errors.description?.message}
          {...register('description')}
        />
      </form>
    </SideSheet>
  )
}
