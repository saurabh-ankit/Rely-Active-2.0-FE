export function getCrmFrontendUrl(configuredUrl?: string | null): string | null {
  const raw = (configuredUrl || '').trim().replace(/\/+$/, '')
  if (!raw) return null
  try {
    const url = new URL(raw)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    return url.toString().replace(/\/+$/, '')
  } catch {
    return null
  }
}
