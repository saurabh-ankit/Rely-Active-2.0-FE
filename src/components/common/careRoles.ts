import { Heart, HeartHandshake, Stethoscope } from 'lucide-react'

export type CareRole = 'DOCTOR' | 'NURSE' | 'CAREGIVER'

export const CARE_ROLES: readonly CareRole[] = ['DOCTOR', 'NURSE', 'CAREGIVER']

/** Colours and labels for each care role, shared by the Care Team dialog and the resident list. */
export const CARE_ROLE_STYLE = {
  DOCTOR: {
    label: 'Doctor',
    title: 'Doctors',
    Icon: Stethoscope,
    text: 'text-blue-600 dark:text-blue-400',
    chip: 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300',
    avatar: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
    ring: 'ring-blue-200 dark:ring-blue-900',
    accent: 'bg-blue-500',
  },
  NURSE: {
    label: 'Nurse',
    title: 'Nurses',
    Icon: Heart,
    text: 'text-rose-600 dark:text-rose-400',
    chip: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300',
    avatar: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
    ring: 'ring-rose-200 dark:ring-rose-900',
    accent: 'bg-rose-500',
  },
  CAREGIVER: {
    label: 'Caregiver',
    title: 'Caregivers',
    Icon: HeartHandshake,
    text: 'text-violet-600 dark:text-violet-400',
    chip: 'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-900 dark:bg-violet-950/50 dark:text-violet-300',
    avatar: 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
    ring: 'ring-violet-200 dark:ring-violet-900',
    accent: 'bg-violet-500',
  },
} as const
