import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { useRegister } from '@/core/auth'
import { applyServerErrors } from '@/core/forms'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { Input, PasswordInput } from '@/shared/ui/Input'
import { AuthLayout, authLinkClass } from './components/AuthLayout'
import { PasswordStrength } from './components/PasswordStrength'
import { bannerFor } from './components/authErrors'

const schema = z
  .object({
    name: z.string().trim().min(2, 'Enter your full name.').max(120, 'Keep it under 120 characters.'),
    email: z.string().trim().min(1, 'Enter your email.').email('Enter a valid email address.'),
    student_no: z
      .string()
      .trim()
      .min(3, 'Enter your student number.')
      .max(30, 'Student numbers are at most 30 characters.')
      .regex(/^[A-Za-z0-9-]+$/, 'Use letters, numbers and dashes only.'),
    password: z.string().min(8, 'Use at least 8 characters.'),
    password_confirmation: z.string().min(1, 'Repeat your password.'),
    join_code: z
      .string()
      .trim()
      .refine((v) => v === '' || /^[A-Za-z0-9]{8}$/.test(v), 'Join codes are 8 letters or numbers.'),
  })
  .refine((v) => v.password === v.password_confirmation, { path: ['password_confirmation'], message: "Passwords don't match." })

const FIELDS = ['name', 'email', 'student_no', 'password', 'password_confirmation', 'join_code']

export default function RegisterPage() {
  const [sp] = useSearchParams()
  const navigate = useNavigate()
  const signUp = useRegister()
  const [banner, setBanner] = useState(null)
  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { name: '', email: '', student_no: '', password: '', password_confirmation: '', join_code: (sp.get('code') ?? '').toUpperCase() },
  })
  const password = watch('password')

  const onSubmit = handleSubmit(async ({ join_code, ...values }) => {
    setBanner(null)
    try {
      await signUp.mutateAsync({ ...values, join_code: join_code ? join_code.toUpperCase() : undefined })
      toast.success('Account created', { description: join_code ? 'You have joined the course.' : 'Join a course with the code from your teacher.' })
      navigate('/dashboard', { replace: true })
    } catch (err) {
      if (err.status === 422 && applyServerErrors(err, setError, { fields: FIELDS })) return
      setBanner(bannerFor(err))
    }
  })

  return (
    <AuthLayout
      title="Create your student account"
      subtitle="Teachers get their accounts from the administrator."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className={authLinkClass}>
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        {banner ? (
          <Alert tone={banner.tone} title={banner.title}>
            {banner.text}
          </Alert>
        ) : null}
        <Input label="Full name" autoComplete="name" autoFocus error={errors.name?.message} {...register('name')} />
        <Input label="University email" type="email" autoComplete="email" inputMode="email" error={errors.email?.message} {...register('email')} />
        <Input label="Student number" autoComplete="off" autoCapitalize="characters" error={errors.student_no?.message} {...register('student_no')} />
        <div className="flex flex-col gap-2">
          <PasswordInput label="Password" autoComplete="new-password" error={errors.password?.message} {...register('password')} />
          {errors.password ? null : <PasswordStrength password={password} />}
        </div>
        <PasswordInput label="Confirm password" autoComplete="new-password" error={errors.password_confirmation?.message} {...register('password_confirmation')} />
        <Input
          label="Course join code"
          hint="Optional. You can join courses later from the Courses page."
          autoComplete="off"
          autoCapitalize="characters"
          maxLength={8}
          className="font-mono uppercase tracking-[0.12em] placeholder:font-body placeholder:normal-case placeholder:tracking-normal"
          placeholder="e.g. K7P2QX9M"
          error={errors.join_code?.message}
          {...register('join_code')}
        />
        <Button type="submit" size="lg" fullWidth loading={signUp.isPending}>
          Create account
        </Button>
      </form>
    </AuthLayout>
  )
}
