import { createClient } from 'npm:@supabase/supabase-js@2.120.1';
import { getTrustedClientIp, hmacSha256Hex, readBodyLimited, validateApplication } from './validation.mjs';

// Deliberate hard-off for demo. Enable only in a reviewed release after approved privacy terms.
const APPLICATIONS_ENABLED = false;
const allowedOrigins = (Deno.env.get('SITE_ORIGINS') ?? 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',').map((value) => value.trim()).filter(Boolean);

function json(status: number, body: unknown, origin: string) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Max-Age': '86400',
      'Cache-Control': 'no-store',
      'Vary': 'Origin',
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

Deno.serve(async (request: Request) => {
  try {
  const origin = request.headers.get('origin') ?? '';
  if (origin && !allowedOrigins.includes(origin)) return new Response('Origin not allowed', { status: 403, headers: { 'Vary': 'Origin' } });
  const responseOrigin = origin || allowedOrigins[0] || 'http://localhost:5173';
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: {
    'Access-Control-Allow-Origin': responseOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '86400', 'Vary': 'Origin',
  } });
  if (request.method !== 'POST') return json(405, { error: 'Method not allowed' }, responseOrigin);

  // Hard-off happens before reading body; no submitted PII is parsed or stored in demo mode.
  const privacyNoticeVersion = Deno.env.get('PRIVACY_NOTICE_VERSION')?.trim();
  if (!APPLICATIONS_ENABLED || Deno.env.get('PRIVACY_NOTICE_ACTIVE') !== 'true' || !privacyNoticeVersion) {
    return json(503, { error: 'Application processing is disabled' }, responseOrigin);
  }

  const length = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(length) && length > 8192) return json(413, { error: 'Request is too large' }, responseOrigin);
  const body = await readBodyLimited(request, 8192);
  if (body.tooLarge) return json(413, { error: 'Request is too large' }, responseOrigin);
  if (body.error || body.body === undefined) return json(400, { error: body.error ?? 'Empty request body' }, responseOrigin);
  let input: unknown;
  try { input = JSON.parse(body.body); } catch { return json(400, { error: 'Invalid JSON' }, responseOrigin); }
  const validated = validateApplication(input);
  if (validated.error || !validated.value) return json(400, { error: validated.error ?? 'Invalid request body' }, responseOrigin);

  const url = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const hmacSecret = Deno.env.get('APPLICATION_RATE_LIMIT_HMAC_SECRET');
  if (!url || !serviceRoleKey || !hmacSecret || hmacSecret.length < 32) {
    console.error('Application function server configuration is incomplete');
    return json(503, { error: 'Application service is not configured' }, responseOrigin);
  }
  const ip = getTrustedClientIp(request.headers);
  if (!ip) return json(400, { error: 'Could not determine a valid client IP' }, responseOrigin);

  const adminClient = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const keyDigest = await hmacSha256Hex(hmacSecret, ip);
  const { data: permitted, error: rateError } = await adminClient.rpc('consume_application_rate_limit', {
    p_key_digest: keyDigest,
    p_limit: 5,
  });
  if (rateError) {
    console.error('Application rate limit RPC failed', rateError.code ?? 'unknown');
    return json(503, { error: 'Application service temporarily unavailable' }, responseOrigin);
  }
  if (permitted !== true) return json(429, { error: 'Too many requests. Please try again later.' }, responseOrigin);

  const { value } = validated;
  let canonicalDirectionName = value.directionName;
  if (value.directionId) {
    const { data: direction, error: directionError } = await adminClient.from('directions')
      .select('id,name').eq('id', value.directionId).eq('is_published', true).maybeSingle();
    if (directionError) {
      console.error('Direction lookup failed', directionError.code ?? 'unknown');
      return json(503, { error: 'Application service temporarily unavailable' }, responseOrigin);
    }
    if (!direction) return json(400, { error: 'Direction is not available' }, responseOrigin);
    if (canonicalDirectionName !== direction.name) return json(400, { error: 'direction_name does not match direction_id' }, responseOrigin);
  }

  // Explicit allow-list only: never copy user_id, status, consent timestamps, or unknown fields from input.
  const { data: saved, error: insertError } = await adminClient.from('applications').insert({
    name: value.name,
    phone: value.phone,
    direction_id: value.directionId,
    direction_name: canonicalDirectionName,
    preferred_contact_time: value.preferredContactTime,
    consent_given: true,
    consent_at: new Date().toISOString(),
    consent_version: privacyNoticeVersion,
  }).select('id').single();
  if (insertError || !saved) {
    console.error('Application insert failed', insertError?.code ?? 'unknown');
    return json(503, { error: 'Could not save application' }, responseOrigin);
  }
  return json(201, { ok: true, id: saved.id }, responseOrigin);
  } catch (error) {
    console.error('Unhandled application function error', error instanceof Error ? error.name : 'unknown');
    const origin = request.headers.get('origin') ?? '';
    const responseOrigin = origin && allowedOrigins.includes(origin) ? origin : (allowedOrigins[0] ?? 'http://localhost:5173');
    return json(500, { error: 'Internal server error' }, responseOrigin);
  }
});
