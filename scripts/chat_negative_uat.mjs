import { createClient } from '@supabase/supabase-js';

// UAT hanya boleh memakai akun sandbox yang sengaja disiapkan untuk pengujian.
// Jangan isi environment ini dengan akun lapangan atau service-role key.
const required = [
  'UAT_SUPABASE_URL',
  'UAT_SUPABASE_ANON_KEY',
  'UAT_CUSTOMER_EMAIL',
  'UAT_CUSTOMER_PASSWORD',
  'UAT_MERCHANT_EMAIL',
  'UAT_MERCHANT_PASSWORD',
  'UAT_EMPLOYEE_EMAIL',
  'UAT_EMPLOYEE_PASSWORD',
  'UAT_FIXTURE_CHAT_ID',
  'UAT_FIXTURE_MESSAGE_ID',
];

const missing = required.filter((name) => !process.env[name]);
if (missing.length > 0) {
  console.error(`UAT dibatalkan. Environment wajib belum lengkap: ${missing.join(', ')}`);
  process.exit(2);
}

if (process.env.UAT_SUPABASE_ANON_KEY.includes('service_role')) {
  console.error('UAT dibatalkan: service-role key dilarang digunakan.');
  process.exit(2);
}

const url = process.env.UAT_SUPABASE_URL;
const chatId = process.env.UAT_FIXTURE_CHAT_ID;
const messageId = process.env.UAT_FIXTURE_MESSAGE_ID;

const cases = [
  {
    name: 'customer cannot change message content',
    role: 'customer',
    patch: { content: 'NEGATIVE_UAT_FORBIDDEN_CONTENT_CHANGE' },
    expected: 'error',
  },
  {
    name: 'merchant cannot change message sender',
    role: 'merchant',
    patch: { sender_id: '00000000-0000-0000-0000-000000000001' },
    expected: 'error',
  },
  {
    name: 'employee cannot move message to another room',
    role: 'employee',
    patch: { chat_id: '00000000-0000-0000-0000-000000000002' },
    expected: 'error',
  },
  {
    name: 'customer can update read status on fixture room',
    role: 'customer',
    patch: { is_read: true },
    expected: 'success',
  },
];

const credentials = {
  customer: [process.env.UAT_CUSTOMER_EMAIL, process.env.UAT_CUSTOMER_PASSWORD],
  merchant: [process.env.UAT_MERCHANT_EMAIL, process.env.UAT_MERCHANT_PASSWORD],
  employee: [process.env.UAT_EMPLOYEE_EMAIL, process.env.UAT_EMPLOYEE_PASSWORD],
};

const clients = new Map();
for (const [role, [email, password]] of Object.entries(credentials)) {
  const client = createClient(url, process.env.UAT_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`${role} sign-in gagal: ${error.message}`);
  clients.set(role, client);
}

let failed = 0;
for (const testCase of cases) {
  const client = clients.get(testCase.role);
  const { data: before, error: readError } = await client
    .from('messages')
    .select('id, is_read, is_deleted_by_customer, is_deleted_by_participant')
    .eq('id', messageId)
    .eq('chat_id', chatId)
    .limit(1)
    .maybeSingle();
  if (readError || !before) {
    throw new Error(`${testCase.role} tidak dapat membaca fixture message: ${readError?.message || 'fixture tidak ditemukan'}`);
  }

  const { data, error } = await client
    .from('messages')
    .update(testCase.patch)
    .eq('id', messageId)
    .eq('chat_id', chatId)
    .select('id');

  // PostgREST dapat mengembalikan zero-row tanpa error saat RLS memfilter UPDATE;
  // itu juga dianggap penolakan yang valid untuk negative test.
  const passed = testCase.expected === 'error' ? Boolean(error) || !data?.length : !error && data?.length === 1;
  console.log(`${passed ? 'PASS' : 'FAIL'} ${testCase.name}${error ? ` (${error.message})` : ''}`);
  if (!passed) failed += 1;

  // Fixture harus kembali persis ke nilai awal. Tidak ada DELETE/INSERT dan tidak
  // pernah menyentuh tabel orders.
  const { error: restoreError } = await client
    .from('messages')
    .update({
      is_read: before.is_read,
      is_deleted_by_customer: before.is_deleted_by_customer,
      is_deleted_by_participant: before.is_deleted_by_participant,
    })
    .eq('id', messageId)
    .eq('chat_id', chatId);
  if (restoreError) throw new Error(`Restore fixture gagal: ${restoreError.message}`);
}

if (failed > 0) process.exit(1);
console.log(`UAT selesai: ${cases.length} test, ${cases.length - failed} pass, ${failed} fail.`);