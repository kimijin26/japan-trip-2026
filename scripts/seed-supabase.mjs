import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const TRIP_PASSCODE = process.env.TRIP_PASSCODE || '1226';
const AUTH_EMAIL = 'travelers@jp2026-trip.local';

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error(
    'Missing required env vars.\nUsage:\n  SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... [TRIP_PASSCODE=1226] npm run seed'
  );
  process.exit(1);
}

const seedPath = path.join(rootDir, 'private', 'seed-data.json');
if (!fs.existsSync(seedPath)) {
  console.error(`Seed file not found at ${seedPath}`);
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const fullPassword = `jp26-${TRIP_PASSCODE.trim()}`;
if (fullPassword.length < 8) {
  console.error('Passcode must be at least 3 characters (4-6 digits recommended).');
  process.exit(1);
}

async function ensureAuthUser() {
  const { data: listData, error: listErr } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 100,
  });
  if (listErr) throw listErr;

  const existing = listData.users.find((u) => u.email === AUTH_EMAIL);
  if (existing) {
    const { error } = await supabase.auth.admin.updateUserById(existing.id, {
      password: fullPassword,
      email_confirm: true,
    });
    if (error) throw error;
    console.log(`Updated shared passcode user (${AUTH_EMAIL}).`);
  } else {
    const { error } = await supabase.auth.admin.createUser({
      email: AUTH_EMAIL,
      password: fullPassword,
      email_confirm: true,
    });
    if (error) throw error;
    console.log(`Created shared passcode user (${AUTH_EMAIL}).`);
  }
}

async function seedRecords() {
  const raw = JSON.parse(fs.readFileSync(seedPath, 'utf-8'));
  const records = raw.records;
  if (!Array.isArray(records) || records.length === 0) {
    throw new Error('private/seed-data.json must contain a non-empty "records" array.');
  }

  const chunkSize = 50;
  for (let i = 0; i < records.length; i += chunkSize) {
    const chunk = records.slice(i, i + chunkSize);
    const { error } = await supabase
      .from('trip_records')
      .upsert(chunk, { onConflict: 'id' });
    if (error) throw error;
  }
  console.log(`Seeded ${records.length} records into public.trip_records.`);
}

async function main() {
  await ensureAuthUser();
  await seedRecords();
  console.log('Done! You can now unlock the web app with your passcode.');
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
