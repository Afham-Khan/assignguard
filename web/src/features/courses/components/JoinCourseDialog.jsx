import { KeyRound } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Alert, Button, Dialog, Input } from '@/shared/ui'
import { useJoinCourse } from '../hooks/useCourses'

const clean = (v) => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)

/** Business errors from POST /courses/join → where to show them. */
const explain = (err) => {
  switch (err?.code) {
    case 'join-code-invalid':
      return { field: "That code doesn't match any course. Check it with your teacher." }
    case 'course-archived':
      return { banner: { tone: 'warning', title: 'This course is archived', text: 'It no longer accepts students. Ask your teacher for the current course code.' } }
    case 'join-disabled':
      return { banner: { tone: 'warning', title: 'Joining is turned off', text: 'Your teacher has paused joining by code. Ask them to add you by email.' } }
    case 'already-enrolled':
      return { banner: { tone: 'info', title: "You're already in this course", text: 'Find it in your course list.' } }
    case 'validation':
      return { field: err.errors?.code?.[0] ?? err.message }
    case 'rate-limited':
      return { banner: { tone: 'warning', title: 'Too many attempts', text: 'Wait a minute, then try again.' } }
    default:
      return { banner: { tone: 'danger', title: "Couldn't join", text: err?.message } }
  }
}

/** "Join a course" — 8-character code, auto-uppercased; on success opens the course. */
export function JoinCourseDialog({ open, onOpenChange }) {
  const navigate = useNavigate()
  const join = useJoinCourse()
  const [code, setCode] = useState('')
  const [problem, setProblem] = useState(null)

  const close = (v) => {
    onOpenChange(v)
    if (!v) {
      setCode('')
      setProblem(null)
      join.reset()
    }
  }

  const submit = async (e) => {
    e.preventDefault()
    if (code.length !== 8) return setProblem({ field: 'Join codes are 8 letters or numbers.' })
    setProblem(null)
    try {
      const course = await join.mutateAsync(code)
      toast.success(`You joined ${course.code}`, { description: course.title })
      close(false)
      navigate(`/courses/${course.id}`)
    } catch (err) {
      setProblem(explain(err))
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={close}
      size="sm"
      icon={KeyRound}
      title="Join a course"
      description="Enter the 8-character code your teacher shared in class or by email."
      footer={
        <>
          <Button variant="secondary" onClick={() => close(false)}>
            Cancel
          </Button>
          <Button type="submit" form="join-course-form" loading={join.isPending}>
            Join course
          </Button>
        </>
      }
    >
      <form id="join-course-form" onSubmit={submit} noValidate className="flex flex-col gap-4 pb-1">
        {problem?.banner ? (
          <Alert tone={problem.banner.tone} title={problem.banner.title}>
            {problem.banner.text}
          </Alert>
        ) : null}
        <Input
          label="Join code"
          value={code}
          onChange={(e) => {
            setCode(clean(e.target.value))
            if (problem) setProblem(null)
          }}
          autoFocus
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          inputMode="text"
          maxLength={8}
          placeholder="e.g. K7P2QX9M"
          hint={`${code.length} / 8 characters`}
          error={problem?.field}
          className="h-11 font-mono text-base uppercase tracking-[0.2em] placeholder:font-body placeholder:text-sm placeholder:normal-case placeholder:tracking-normal"
        />
      </form>
    </Dialog>
  )
}
