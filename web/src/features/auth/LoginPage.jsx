import { zodResolver } from '@hookform/resolvers/zod'
import { Mail, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { z } from 'zod'
import { homeFor, safeNext, useLogin } from '@/core/auth'
import { applyServerErrors } from '@/core/forms'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { Checkbox } from '@/shared/ui/Checkbox'
import { Input, PasswordInput } from '@/shared/ui/Input'
import { AuthLayout, authLinkClass } from './components/AuthLayout'
import { bannerFor } from './components/authErrors'

const schema = z.object({
  email: z.string().trim().min(1, 'Enter your email.').email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
  remember: z.boolean(),
})

export default function LoginPage() {
  const [sp] = useSearchParams()
  const navigate = useNavigate()
  const login = useLogin()
  const [banner, setBanner] = useState(null)
  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { email: sp.get('email') ?? '', password: '', remember: true } })

  const onSubmit = handleSubmit(async (values) => {
    setBanner(null)
    try {
      const res = await login.mutateAsync(values)
      const me = res.data?.user ?? res.data
      navigate(safeNext(sp.get('next')) ?? homeFor(me), { replace: true })
    } catch (err) {
      if (err.status === 422 && applyServerErrors(err, setError, { fields: ['email', 'password'] })) return
      setBanner(bannerFor(err))
    }
  })

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Welcome back. Use your university email."
      footer={
        <>
          New student?{' '}
          <Link to={`/register${sp.get('code') ? `?code=${encodeURIComponent(sp.get('code'))}` : ''}`} className={authLinkClass}>
            Create an account
          </Link>
          <Link
            to="/verify"
            className="mx-auto mt-3 flex min-h-8 w-fit items-center gap-1.5 rounded px-1 text-13 coarse:min-h-11 text-ink-muted underline-offset-4 transition-colors hover:text-ink hover:underline"
          >
            <ShieldCheck className="size-4" aria-hidden="true" /> Verify a submission receipt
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
        <Input label="Email" type="email" icon={Mail} autoComplete="email" inputMode="email" autoFocus error={errors.email?.message} {...register('email')} />
        <PasswordInput
          label="Password"
          autoComplete="current-password"
          error={errors.password?.message}
          labelAside={
            <Link to="/forgot-password" className={`${authLinkClass} text-13`}>
              Forgot password?
            </Link>
          }
          {...register('password')}
        />
        <Controller
          name="remember"
          control={control}
          render={({ field }) => <Checkbox label="Keep me signed in on this device" checked={field.value} onCheckedChange={(v) => field.onChange(Boolean(v))} />}
        />
        <Button type="submit" size="lg" fullWidth loading={login.isPending}>
          Sign in
        </Button>
      </form>
    </AuthLayout>
  )
}
