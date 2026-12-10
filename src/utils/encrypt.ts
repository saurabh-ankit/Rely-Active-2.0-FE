const DEFAULT_HEX_KEY = 'a684dd9eccaf580a31e168024a963742041abf2ed33c5256e5d2bc83b2965e2e'

function getEncryptionKeyBytes(): Uint8Array<ArrayBuffer> {
  const keyHex = (import.meta.env.VITE_ENCRYPTION_SECRET_KEY || DEFAULT_HEX_KEY).trim()
  const matches = keyHex.match(/.{1,2}/g)
  if (!matches || matches.length !== 32) {
    throw new Error('Invalid VITE_ENCRYPTION_SECRET_KEY configuration')
  }
  const buffer = new ArrayBuffer(matches.length)
  const view = new Uint8Array(buffer)
  matches.forEach((hex, idx) => {
    view[idx] = parseInt(hex, 16)
  })
  return view
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i] ?? 0)
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
}

function xorFallbackEncrypt(text: string, keyBytes: Uint8Array): string {
  const encoded = new TextEncoder().encode(text)
  const out = new Uint8Array(encoded.length)
  for (let i = 0; i < encoded.length; i++) {
    out[i] = (encoded[i] ?? 0) ^ (keyBytes[i % keyBytes.length] ?? 0)
  }
  return `fb1.${toBase64Url(out)}`
}

export async function encrypt(text: string): Promise<string> {
  const keyBytes = getEncryptionKeyBytes()
  if (!globalThis.crypto?.subtle) {
    return xorFallbackEncrypt(text, keyBytes)
  }

  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt'])

  const encoded = new TextEncoder().encode(text)
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded)

  const payload = new Uint8Array([...iv, ...new Uint8Array(encrypted)])
  return toBase64Url(payload)
}

function fromBase64Url(cipher: string): Uint8Array {
  let base64 = cipher.replace(/-/g, '+').replace(/_/g, '/')
  while (base64.length % 4) {
    base64 += '='
  }
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
}

export async function decrypt(cipher: string): Promise<string> {
  const keyBytes = getEncryptionKeyBytes()
  if (cipher.startsWith('fb1.')) {
    const bytes = fromBase64Url(cipher.slice(4))
    const out = new Uint8Array(bytes.length)
    for (let i = 0; i < bytes.length; i++) {
      out[i] = (bytes[i] ?? 0) ^ (keyBytes[i % keyBytes.length] ?? 0)
    }
    return new TextDecoder().decode(out)
  }

  const bytes = fromBase64Url(cipher)
  const iv = bytes.slice(0, 12)
  const encrypted = bytes.slice(12)

  const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['decrypt'])
  const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, encrypted)

  return new TextDecoder().decode(decrypted)
}
