import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';

const envPath = resolve(process.cwd(), '.env.local');
const envText = await readFile(envPath, 'utf8');
const env = Object.fromEntries(envText.split(/\r?\n/).flatMap((line) => {
  const match = line.replace(/^﻿/, '').match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
  return match ? [[match[1], match[2].replace(/^['"]|['"]$/g, '')]] : [];
}));
const url = env.VITE_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
if (!url || !serviceKey || !email) {
  console.error('Required: .env.local with VITE_SUPABASE_URL and shell env vars SUPABASE_SERVICE_ROLE_KEY + ADMIN_EMAIL. No values are printed.');
  process.exit(1);
}
if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('Invalid Supabase project URL or ADMIN_EMAIL.'); process.exit(1);
}
const password = `${randomBytes(36).toString('base64url')}!aA1`;
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const { data: created, error: createError } = await admin.auth.admin.createUser({
  email, password, email_confirm: true,
  user_metadata: { display_name: 'LEGA Test Administrator' },
});
if (createError || !created.user) {
  console.error(`Admin user creation failed: ${createError?.message ?? 'No user returned'}`);
  process.exit(1);
}
const id = created.user.id;
const { data: roleAssigned, error: roleError } = await admin.rpc('bootstrap_confirmed_admin', {
  p_user_id: id,
  p_expected_email: email,
});
if (roleError || roleAssigned !== true) {
  const { error: rollbackError } = await admin.auth.admin.deleteUser(id);
  if (rollbackError) console.error(`Role assignment failed and Auth cleanup also failed (${rollbackError.code ?? 'unknown'}). Remove the unprivileged account manually.`);
  console.error(`Atomic ADMIN role assignment failed; cleanup attempted. Apply migration 20261218000200_admin_bootstrap_rpc.sql. Error: ${roleError?.message ?? 'RPC returned false'}`);
  process.exit(2);
}
const { data: verified, error: verifyError } = await admin.auth.admin.getUserById(id);
if (verifyError || verified.user?.app_metadata?.role !== 'ADMIN') {
  const { error: rollbackError } = await admin.auth.admin.deleteUser(id);
  if (rollbackError) console.error(`Verification failed and Auth cleanup also failed (${rollbackError.code ?? 'unknown'}). Remove the account manually.`);
  console.error('ADMIN role verification failed; cleanup attempted.');
  process.exit(3);
}
let updated = envText.replace(/\r?\n*$/, '\n');
for (const [name, value] of Object.entries({ ADMIN_TEST_EMAIL: email, ADMIN_TEST_PASSWORD: password })) {
  const line = `${name}=${value}`;
  const re = new RegExp(`^${name}=.*$`, 'm');
  updated = re.test(updated) ? updated.replace(re, line) : `${updated}${line}\n`;
}
await writeFile(envPath, updated, { encoding: 'utf8', mode: 0o600 });
console.log(`Created and verified ADMIN account: ${email}`);
console.log('Generated password saved only to gitignored .env.local. Do not commit or share that file.');
console.log('Sign in at /admin, change the password immediately via the approved recovery flow, then remove ADMIN_TEST_PASSWORD from .env.local.');
