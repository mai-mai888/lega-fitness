export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ALLOWED_FIELDS = new Set(['name', 'phone', 'direction_id', 'direction_name', 'preferred_contact_time', 'consent_given']);
const ALLOWED_CONTACT_TIMES = new Set(['Утром · 09:00–12:00', 'Днём · 12:00–17:00', 'Вечером · 17:00–21:00', 'Любое удобное время']);
const NAME_RE = /^[\p{L}\p{M} .'-]+$/u;
const PHONE_RE = /^[+\d() .-]+$/;

export function validateApplication(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { error: 'Invalid request body' };
  if (Object.keys(input).some((key) => !ALLOWED_FIELDS.has(key))) return { error: 'Unexpected request field' };

  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const phone = typeof input.phone === 'string' ? input.phone.trim() : '';
  const directionId = input.direction_id;
  const directionName = typeof input.direction_name === 'string' ? input.direction_name.trim() : '';
  const preferredContactTime = typeof input.preferred_contact_time === 'string' ? input.preferred_contact_time.trim() : '';
  const consentGiven = input.consent_given;

  if (name.length < 2 || name.length > 100 || !NAME_RE.test(name)) return { error: 'Invalid name' };
  const digits = phone.replace(/\D/g, '');
  if (phone.length < 7 || phone.length > 32 || digits.length < 10 || digits.length > 15 || !PHONE_RE.test(phone)) return { error: 'Invalid phone number' };
  if (directionId !== null && (typeof directionId !== 'string' || !UUID_RE.test(directionId))) return { error: 'Invalid direction_id' };
  if (!directionName || directionName.length > 120) return { error: 'Invalid direction_name' };
  if (!ALLOWED_CONTACT_TIMES.has(preferredContactTime)) return { error: 'Invalid preferred_contact_time' };
  if (typeof consentGiven !== 'boolean' || consentGiven !== true) return { error: 'Consent is required' };

  return { value: { name, phone, directionId, directionName, preferredContactTime, consentGiven } };
}

function isIpAddress(value) {
  const ip = value.trim();
  if (ip.length > 45) return false;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(ip)) return ip.split('.').every((part) => Number(part) <= 255);
  if (!/^[0-9a-f:]+$/i.test(ip) || !ip.includes(':')) return false;
  try { new URL(`http://[${ip}]/`); return true; } catch { return false; }
}

export function getTrustedClientIp(headers) {
  // Trust this only behind Supabase's Edge Gateway, which must append the observed client
  // address. Use the right-most value so a client-supplied left-most XFF entry cannot win.
  const direct = headers.get('cf-connecting-ip') ?? headers.get('x-real-ip');
  if (direct) return isIpAddress(direct) ? direct.trim() : null;
  const chain = headers.get('x-forwarded-for');
  if (!chain) return null;
  const candidate = chain.split(',').map((part) => part.trim()).filter(Boolean).at(-1);
  return candidate && isIpAddress(candidate) ? candidate : null;
}

export async function readBodyLimited(request, maxBytes = 8192) {
  if (!request.body) return { error: 'Empty request body' };
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let body = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return { tooLarge: true };
      }
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
    return { body };
  } catch {
    return { error: 'Could not read request body' };
  } finally {
    reader.releaseLock();
  }
}

export async function hmacSha256Hex(secret, message) {
  const secretBytes = new TextEncoder().encode(secret);
  if (secretBytes.byteLength < 32) throw new Error('HMAC secret must be at least 32 bytes');
  const key = await crypto.subtle.importKey('raw', secretBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
