import { createClient } from 'npm:@supabase/supabase-js@2.120.1';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

// Disabled unless explicitly enabled in the Edge Function secret store. Requires a current ADMIN session.
Deno.serve(async (request: Request) => {
  if (request.method !== 'POST') return json(405, { error: 'Method not allowed' });
  if (Deno.env.get('ADMIN_BOOTSTRAP_ENABLED') !== 'true') return json(404, { error: 'Not found' });
  const url = Deno.env.get('SUPABASE_URL'), serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const expectedEmail = Deno.env.get('BOOTSTRAP_ADMIN_EMAIL')?.trim().toLowerCase();
  if (!url || !serviceRoleKey || !expectedEmail) return json(503, { error: 'Bootstrap is not configured' });
  const authHeader = request.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) return json(401, { error: 'Unauthorized' });
  const client = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: caller, error: authError } = await client.auth.getUser(authHeader.slice(7));
  if (authError || !caller.user || caller.user.email?.toLowerCase() !== expectedEmail) return json(403, { error: 'Forbidden' });
  const { data: profile, error: profileError } = await client.from('profiles').select('role').eq('id', caller.user.id).maybeSingle();
  if (profileError || profile?.role !== 'ADMIN' || caller.user.app_metadata?.role !== 'ADMIN') return json(403, { error: 'Forbidden' });
  const { data: body, error: bodyError } = await request.json().then(value => ({ data: value, error: null })).catch(error => ({ data: null, error }));
  if (bodyError || !body || typeof body.email !== 'string' || body.email.trim().toLowerCase() !== expectedEmail) return json(400, { error: 'Target email does not match the configured bootstrap account' });
  const { data: users, error: listError } = await client.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (listError) return json(500, { error: 'Could not inspect users' });
  const target = users.users.find(user => user.email?.toLowerCase() === expectedEmail);
  if (!target || !target.email_confirmed_at) return json(409, { error: 'Target account must already exist and have a confirmed email' });
  if (target.app_metadata?.role === 'ADMIN') return json(409, { error: 'Target account already has ADMIN role' });
  const { error: rowError } = await client.from('profiles').update({ role: 'ADMIN' }).eq('id', target.id);
  if (rowError) return json(500, { error: 'Profile role update failed' });
  const { error: updateError } = await client.auth.admin.updateUserById(target.id, { app_metadata: { ...target.app_metadata, role: 'ADMIN' } });
  if (updateError) return json(500, { error: 'Database role was set but protected Auth metadata update failed; repair via trusted operator' });
  return json(200, { ok: true, email: expectedEmail });
});
