import { format } from 'date-fns'

export const mccdMoment = (value: string) => format(new Date(value), 'dd MMM yyyy, h:mm a')

/** "Dr. Asha Rao", without doubling a title the name already has. */
export const doctorLabel = (name: string | null) => {
  if (!name) return 'a doctor'
  return /^dr\b/i.test(name) ? name : `Dr. ${name}`
}

/** Who stands behind a recorded death: the confirming doctor, or the certificate from the hospital. */
export const confirmationLabel = (doctorName: string | null) =>
  doctorName ? `MCCD confirmed by ${doctorLabel(doctorName)}` : 'Recorded from the hospital MCCD'
