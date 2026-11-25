import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, MailCheck } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { z } from 'zod'
import { useForgotPassword } from '@/core/auth'
import { applyServerErrors } from '@/core/forms'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { IconTile } from '@/shared/ui/IconTile'
import { Input } from '@/shared/ui/Input'
import { AuthLayout, authLinkClass } from './components/AuthLayout'
import { bannerFor } from './components/authErrors'

const schema = z.object({ email: z.string().trim().min(1, 'Enter your email.').email('Enter a valid email address.') })

export default function ForgotPasswordPage() {
  const forgot = useForgotPassword()
  const [sentTo, setSentTo] = useState(null)
  const [banner, setBanner] = useState(null)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { email: '' } })

  const onSubmit = handleSubmit(async ({ email }) => {
    setBanner(null)
    try {
      await forgot.mutateAsync({ email })
      setSentTo(email)
    } catch (err) {
      if (err.status === 422 && applyServerErrors(err, setError, { fields: ['email'] })) return
      setBanner(bannerFor(err))
    }
  })

  const back = (
    <Link to="/login" className={`${authLinkClass} inline-flex items-center gap-1.5`}>
      <ArrowLeft className="size-4" aria-hidden="true" /> Back to sign in
    </Link>
  )

  if (sentTo) {
    return (
      <AuthLayout title="Check your inbox" footer={back}>
        <div className="flex flex-col items-start gap-4">
          <IconTile icon={MailCheck} tone="success" size="lg" />
          <p className="text-sm text-ink-muted">
            If an account exists for <span className="font-medium text-ink">{sentTo}</span>, we sent a link to reset the password. It expires in 60 minutes.
          </p>
          <p className="text-13 text-ink-subtle">No email after a few minutes? Check spam, or</p>
          <Button variant="secondary" loading={forgot.isPending} onClick={() => forgot.mutate({ email: sentTo })}>
            Send it again
          </Button>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Reset your password" subtitle="Enter your email and we'll send you a reset link." footer={back}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        {banner ? (
          <Alert tone={banner.tone} title={banner.title}>
            {banner.text}
          </Alert>
        ) : null}
        <Input label="Email" type="email" autoComplete="email" inputMode="email" autoFocus error={errors.email?.message} {...register('email')} />
        <Button type="submit" size="lg" fullWidth loading={forgot.isPending}>
          Send reset link
        </Button>
      </form>
    </AuthLayout>
  )
}
