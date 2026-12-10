export function getCrmFrontendUrl(configuredUrl?: string | null): string {
  const raw = (configuredUrl || import.meta.env.VITE_CRM_FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '')
  if (typeof window === 'undefined') return raw
  try {
    const url = new URL(raw)
    if (url.hostname === 'localhost' && window.location.hostname !== 'localhost') {
      url.hostname = window.location.hostname
    }
    return url.toString().replace(/\/+$/, '')
  } catch {
    return raw
  }
}
