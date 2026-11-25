import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { useResetPassword } from '@/core/auth'
import { applyServerErrors } from '@/core/forms'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { Input, PasswordInput } from '@/shared/ui/Input'
import { AuthLayout, authLinkClass } from './components/AuthLayout'
import { PasswordStrength } from './components/PasswordStrength'
import { bannerFor } from './components/authErrors'

const schema = z
  .object({
    email: z.string().trim().min(1, 'Enter your email.').email('Enter a valid email address.'),
    password: z.string().min(8, 'Use at least 8 characters.'),
    password_confirmation: z.string().min(1, 'Repeat your password.'),
  })
  .refine((v) => v.password === v.password_confirmation, { path: ['password_confirmation'], message: "Passwords don't match." })

/** /reset-password/:token?email=… (the link from the reset email). */
export default function ResetPasswordPage() {
  const { token } = useParams()
  const [sp] = useSearchParams()
  const navigate = useNavigate()
  const reset = useResetPassword()
  const [banner, setBanner] = useState(null)
  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { email: sp.get('email') ?? '', password: '', password_confirmation: '' } })
  const password = watch('password')

  const onSubmit = handleSubmit(async (values) => {
    setBanner(null)
    try {
      await reset.mutateAsync({ token, ...values })
      toast.success('Password updated', { description: 'Sign in with your new password.' })
      navigate(`/login?email=${encodeURIComponent(values.email)}`, { replace: true })
    } catch (err) {
      if (err.status === 422 && applyServerErrors(err, setError, { fields: ['email', 'password', 'password_confirmation'], fallback: 'root.server' })) {
        if (err.errors?.token) setBanner({ tone: 'danger', title: 'This link has expired', text: 'Request a new reset link and use it within 60 minutes.' })
        return
      }
      setBanner(bannerFor(err))
    }
  })

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Signing in again on every device afterwards keeps your account safe."
      footer={
        <Link to="/login" className={`${authLinkClass} inline-flex items-center gap-1.5`}>
          <ArrowLeft className="size-4" aria-hidden="true" /> Back to sign in
        </Link>
      }
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        {banner ? (
          <Alert
            tone={banner.tone}
            title={banner.title}
            action={
              banner.title === 'This link has expired' ? (
                <Link to="/forgot-password" className={`${authLinkClass} text-13`}>
                  New link
                </Link>
              ) : null
            }
          >
            {banner.text}
          </Alert>
        ) : null}
        <Input label="Email" type="email" autoComplete="email" inputMode="email" error={errors.email?.message} {...register('email')} />
        <div className="flex flex-col gap-2">
          <PasswordInput label="New password" autoComplete="new-password" autoFocus error={errors.password?.message} {...register('password')} />
          {errors.password ? null : <PasswordStrength password={password} />}
        </div>
        <PasswordInput label="Confirm new password" autoComplete="new-password" error={errors.password_confirmation?.message} {...register('password_confirmation')} />
        <Button type="submit" size="lg" fullWidth loading={reset.isPending}>
          Update password
        </Button>
      </form>
    </AuthLayout>
  )
}
