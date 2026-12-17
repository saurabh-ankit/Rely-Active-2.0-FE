import type { CareTeamSummary } from '@/lib/types'
import { cn, getFileUrl } from '@/lib/utils'
import { CARE_ROLES, CARE_ROLE_STYLE, type CareRole } from './careRoles'

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?'

/** A round photo or initials in the role's colour. */
export const CareAvatar = ({
  name,
  photoUrl,
  role,
  className,
}: {
  name: string
  photoUrl?: string | null
  role: CareRole
  className?: string
}) => (
  <span
    className={cn(
      'flex shrink-0 items-center justify-center overflow-hidden rounded-full font-bold',
      CARE_ROLE_STYLE[role].avatar,
      className,
    )}
  >
    {photoUrl ? <img src={getFileUrl(photoUrl)} alt={name} className="h-full w-full object-cover" /> : initialsOf(name)}
  </span>
)

/**
 * The resident list's care team cell: overlapping avatars (doctors, then nurses, then caregivers)
 * and a short count. Hover shows every name.
 */
export const CareTeamAvatars = ({ team, max = 3 }: { team: CareTeamSummary[]; max?: number }) => {
  const sorted = [...team].sort((a, b) => CARE_ROLES.indexOf(a.role) - CARE_ROLES.indexOf(b.role))
  const shown = sorted.slice(0, max)
  const extra = sorted.length - shown.length
  const counts = CARE_ROLES.map((role) => ({ role, n: team.filter((m) => m.role === role).length })).filter(
    (c) => c.n > 0,
  )
  const names = sorted.map((m) => `${m.name} (${CARE_ROLE_STYLE[m.role].label})`).join('\n')
  return (
    <span className="flex min-w-0 items-center gap-2" title={names}>
      <span className="flex shrink-0 -space-x-2">
        {shown.map((m) => (
          <CareAvatar
            key={m.id}
            name={m.name}
            photoUrl={m.photoUrl}
            role={m.role}
            className={cn('h-7 w-7 text-[10px] ring-2 ring-white dark:ring-slate-900')}
          />
        ))}
        {extra > 0 && (
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gray-100 text-[10px] font-bold text-gray-600 ring-2 ring-white dark:bg-slate-800 dark:text-gray-300 dark:ring-slate-900">
            +{extra}
          </span>
        )}
      </span>
      <span className="min-w-0 truncate text-[11px] leading-tight text-gray-500">
        {counts
          .map((c) => `${c.n} ${c.n === 1 ? CARE_ROLE_STYLE[c.role].label : CARE_ROLE_STYLE[c.role].title}`)
          .join(' · ')}
      </span>
    </span>
  )
}
