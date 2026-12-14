import { format } from 'date-fns'
import {
  filterByRange,
  timeRangeLabel,
  type HospitalizationNoteForm,
  type HospitalizationPreviewData,
} from './hospitalizationNoteUtils'

const fmt = (value: string | null | undefined, pattern = 'dd MMM yyyy, HH:mm') =>
  value ? format(new Date(value), pattern) : '—'

const Section: React.FC<{ title: string; badge?: string; children: React.ReactNode }> = ({
  title,
  badge,
  children,
}) => (
  <div className="space-y-3">
    <div className="flex items-center justify-between gap-2">
      <h4 className="text-base font-bold text-gray-900">{title}</h4>
      {badge && (
        <span className="rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-xs font-medium text-gray-700">
          {badge}
        </span>
      )}
    </div>
    {children}
  </div>
)

const Empty: React.FC<{ text: string }> = ({ text }) => <p className="py-4 text-center text-sm text-gray-500">{text}</p>

interface HospitalizationDataPreviewProps {
  form: HospitalizationNoteForm
  data: HospitalizationPreviewData
}

export const HospitalizationDataPreview: React.FC<HospitalizationDataPreviewProps> = ({ form, data }) => {
  const filtered = filterByRange(data, form.timeRange)
  const range = timeRangeLabel(form.timeRange)
  const nothingSelected =
    !form.includeVitals &&
    !form.includeMedications &&
    !form.includeDoctorNotes &&
    !form.includeCriticalInfo &&
    !form.includeLastHospitalization &&
    !form.includeMedicalReports

  if (nothingSelected) return <Empty text="No data selected." />

  const criticalIncidents = data.incidents.filter((i) => i.severity === 'high' || i.severity === 'critical')

  return (
    <div className="space-y-8">
      {form.includeVitals && (
        <Section title="Vital Signs" badge={range}>
          {filtered.vitals.length === 0 ? (
            <Empty text="No vital signs data available" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-gray-500">
                  <tr>
                    <th className="py-2 pr-4">Vital</th>
                    <th className="py-2 pr-4">Value</th>
                    <th className="py-2">Recorded</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.vitals.map((v) => (
                    <tr key={v.id} className="border-t">
                      <td className="py-2 pr-4 font-medium">{v.name}</td>
                      <td className="py-2 pr-4">
                        {v.value} {v.unit}
                      </td>
                      <td className="py-2 text-gray-600">{fmt(v.recordedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      )}

      {form.includeMedications && (
        <Section title="Current Medications" badge="Active Prescriptions">
          {filtered.medications.length === 0 ? (
            <Empty text="No medications data available" />
          ) : (
            <ul className="space-y-1.5 text-sm">
              {filtered.medications.map((m) => (
                <li key={m.id} className="flex justify-between gap-4 border-t py-2 first:border-t-0">
                  <span className="font-medium">{m.medicineName}</span>
                  <span className="text-gray-600">
                    {fmt(m.startDate, 'dd MMM yyyy')} –{' '}
                    {m.isUntilDischarge || !m.endDate ? 'Ongoing' : fmt(m.endDate, 'dd MMM yyyy')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}

      {form.includeDoctorNotes && (
        <Section title="Doctor's Notes" badge={range}>
          {filtered.doctorNotes.length === 0 ? (
            <Empty text="No doctor notes data available" />
          ) : (
            <ul className="space-y-3 text-sm">
              {filtered.doctorNotes.map((n) => (
                <li key={n.id} className="rounded-lg border p-3">
                  <p className="text-xs text-gray-500">
                    {n.doctorName ?? 'Doctor'} · {fmt(n.completedAt)}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap">{n.note || '—'}</p>
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}

      {form.includeCriticalInfo && (
        <Section title="Critical Information">
          {data.allergies.length === 0 && criticalIncidents.length === 0 ? (
            <Empty text="No critical information recorded" />
          ) : (
            <div className="space-y-2 text-sm">
              {data.allergies.length > 0 && (
                <p>
                  <span className="font-semibold">Allergies:</span> {data.allergies.map((a) => a.name).join(', ')}
                </p>
              )}
              {criticalIncidents.map((i) => (
                <p key={i.id}>
                  <span className="font-semibold capitalize">{i.severity} incident:</span>{' '}
                  {i.incidentType.replace(/_/g, ' ')} · {fmt(i.incidentAt)}
                  {i.notes ? ` — ${i.notes}` : ''}
                </p>
              ))}
            </div>
          )}
        </Section>
      )}

      {form.includeLastHospitalization && (
        <Section title="Last Hospitalization">
          {!data.lastHospitalization ? (
            <Empty text="No previous hospitalization" />
          ) : (
            <div className="space-y-1 text-sm">
              <p>
                <span className="font-semibold">Hospital:</span> {data.lastHospitalization.hospitalName || '—'}
              </p>
              <p>
                <span className="font-semibold">Reason:</span>{' '}
                {data.lastHospitalization.reasonForHospitalization || '—'}
              </p>
              <p>
                <span className="font-semibold">Admitted:</span> {fmt(data.lastHospitalization.submittedAt)}
                {' · '}
                <span className="font-semibold">Returned:</span> {fmt(data.lastHospitalization.returnedAt)}
              </p>
            </div>
          )}
        </Section>
      )}

      {form.includeMedicalReports && (
        <Section title="Past Medical Reports" badge={range}>
          {filtered.labReports.length === 0 ? (
            <Empty text="No medical reports in this range" />
          ) : (
            <ul className="space-y-1.5 text-sm">
              {filtered.labReports.map((r) => (
                <li key={r.id} className="flex justify-between gap-4 border-t py-2 first:border-t-0">
                  <span className="font-medium">{r.labTestName || 'Lab report'}</span>
                  <span className="capitalize text-gray-600">
                    {r.severity} · {fmt(r.reportDate, 'dd MMM yyyy')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}
    </div>
  )
}
