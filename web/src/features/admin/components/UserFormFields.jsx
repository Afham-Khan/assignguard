import { Building2, GraduationCap, IdCard, Mail, ShieldCheck, UserRound } from 'lucide-react'
import { Controller } from 'react-hook-form'
import { z } from 'zod'
import { Field, Input, SegmentedControl } from '@/shared/ui'

export const userSchema = z
  .object({
    role: z.enum(['student', 'teacher', 'admin']),
    name: z.string().trim().min(2, 'Enter the full name.').max(120, 'Keep it under 120 characters.'),
    email: z.string().trim().min(1, 'Enter an email address.').email('Enter a valid email address.').max(190, 'Keep it under 190 characters.'),
    student_no: z.string().trim().max(32, 'Keep it under 32 characters.'),
    department: z.string().trim().max(120, 'Keep it under 120 characters.'),
  })

export const toUserForm = (u) => ({
  role: u?.role ?? 'student',
  name: u?.name ?? '',
  email: u?.email ?? '',
  student_no: u?.student_no ?? '',
  department: u?.department ?? '',
})

/** Body for POST/PUT admin/users: student_no only for students, blanks as null. */
export const toUserBody = (v) => ({
  role: v.role,
  name: v.name.trim(),
  email: v.email.trim().toLowerCase(),
  ...(v.role === 'student' ? { student_no: v.student_no.trim() || null } : {}),
  department: v.department.trim() || null,
})

export const USER_FIELDS = ['role', 'name', 'email', 'student_no', 'department']

const ROLE_SEGMENTS = [
  { value: 'student', label: 'Student', icon: GraduationCap },
  { value: 'teacher', label: 'Teacher', icon: UserRound },
  { value: 'admin', label: 'Admin', icon: ShieldCheck },
]

const ROLE_HINT = {
  student: 'Can join courses, submit work and see released grades.',
  teacher: 'Can create courses and assignments, grade and review similarity.',
  admin: 'Full access: users, every course, audit log and platform settings.',
}

/** Name, email, role, student number (students only) and department — shared by Add user and Edit user. */
export function UserFormFields({ form, roleLocked, roleLockReason }) {
  const {
    register,
    control,
    watch,
    formState: { errors },
  } = form
  const role = watch('role')
  return (
    <div className="flex flex-col gap-5">
      <Controller
        name="role"
        control={control}
        render={({ field }) => (
          <Field id="user-role" label="Role" hint={roleLocked ? roleLockReason : ROLE_HINT[field.value]} error={errors.role?.message}>
            {roleLocked ? (
              <div inert aria-disabled="true" className="pointer-events-none select-none opacity-60">
                <SegmentedControl aria-label="Role" fullWidth value={field.value} onValueChange={() => {}} options={ROLE_SEGMENTS} />
              </div>
            ) : (
              <SegmentedControl aria-label="Role" fullWidth value={field.value} onValueChange={field.onChange} options={ROLE_SEGMENTS} />
            )}
          </Field>
        )}
      />
      <Input label="Full name" icon={UserRound} autoComplete="off" required error={errors.name?.message} {...register('name')} />
      <Input label="Email" type="email" icon={Mail} inputMode="email" autoComplete="off" required error={errors.email?.message} {...register('email')} />
      {role === 'student' ? (
        <Input
          label="Student number"
          icon={IdCard}
          autoComplete="off"
          placeholder="e.g. FA23-BSE-031"
          hint="Optional. Saved in capitals."
          error={errors.student_no?.message}
          className="font-mono uppercase placeholder:font-sans placeholder:normal-case"
          {...register('student_no')}
        />
      ) : null}
      <Input label="Department" icon={Building2} autoComplete="off" placeholder="e.g. Software Engineering" hint="Optional" error={errors.department?.message} {...register('department')} />
    </div>
  )
}
