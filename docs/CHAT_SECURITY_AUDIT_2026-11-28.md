# Audit Keamanan Chat — 2026-11-28

## Scope

Audit read-only terhadap `public.chats`, `public.messages`, RPC/function chat, trigger chat/message, dan bucket/policy Storage `chat-images`.

Di luar scope: perubahan RLS `public.orders`, pembuatan akun UAT, dan perubahan behavior aplikasi. Tidak ada data production yang dimutasi selama audit.

## Executive summary

| Area | Status | Catatan |
|---|---|---|
| RLS `chats`/`messages` | **PASS dengan catatan** | Policy aktif membatasi member room/admin; update field message sudah diperkeras trigger-side. |
| Trigger chat/message | **PASS** | Trigger security, disabled-room guard, system-message guard, dan message hardening aktif. |
| Storage `chat-images` | **PASS dengan catatan** | Bucket private dan policy aktif berbasis member room; file lama `chat_images_rls.sql` tidak merepresentasikan policy aktif dan tidak boleh dijalankan ulang. |
| RPC canonical | **PASS dengan catatan** | RPC utama memakai `SECURITY DEFINER` dan sebagian besar sudah `search_path` eksplisit serta revoke/grant eksplisit. |
| RPC legacy/grant | **P1 OPEN** | `admin_resolve_report_chat` masih dapat dieksekusi `anon`/`authenticated`, `search_path` tidak dipatok, dan tidak terlihat guard admin. |
| Inbox performance | **P2 OPEN** | Portal merchant mengambil 100 room dan sampai 1000 message summary di client; internal summary RPC belum menerima page cursor. |

## Evidence database

### RLS yang aktif

Policy aktif untuk kedua tabel:

- `chats`: `INSERT`, `SELECT`, `UPDATE` untuk `authenticated`.
- `messages`: `INSERT`, `SELECT`, `UPDATE` untuk `authenticated`.
- SELECT/UPDATE menggunakan `is_chat_member(...)` atau `is_admin_employee()`.
- INSERT message menggunakan `is_chat_member(chat_id)`.

Tidak ditemukan policy `DELETE` aktif pada `chats` maupun `messages`. Soft-delete adalah jalur yang digunakan aplikasi.

### Trigger

Trigger aktif pada `messages`:

- `trg_enforce_message_security`: `BEFORE INSERT`, `BEFORE UPDATE`.
- `trg_guard_system_message_insert`: `BEFORE INSERT`.
- `trg_prevent_message_in_disabled_chat`: `BEFORE INSERT`.

Migration hardening sudah membatasi UPDATE field message ke read-status dan soft-delete yang sesuai owner/pengirim; identity, room, sender, content, timestamp, dan metadata tidak boleh berubah.

### Storage

Bucket `chat-images`:

- `public = false`.
- Batas ukuran: 5 MiB.
- MIME: JPEG, PNG, WebP, GIF.

Policy aktif pada `storage.objects`:

- INSERT: authenticated + `is_chat_member(chat_id_from_storage_object_name(name))`.
- SELECT: authenticated + room member.
- UPDATE: owner + room member.
- DELETE: owner + room member.
- Admin dapat SELECT seluruh chat image.

Catatan: `C:\tutahtitah-ecosystem\chat_images_rls.sql` berisi policy lama yang mengizinkan upload authenticated berdasarkan bucket saja dan SELECT public. Policy tersebut tidak sama dengan policy aktif dan **jangan dijalankan ulang**.

## Findings dan prioritas

### P1 — `admin_resolve_report_chat` exposed ke anon/authenticated

**Evidence:** `public.admin_resolve_report_chat(uuid,text)` berstatus `SECURITY DEFINER`; privilege EXECUTE ditemukan untuk `anon` dan `authenticated`.

Body function:

- menerima `p_customer_id` dari caller tanpa guard admin yang terlihat;
- membuat/mencari support chat;
- memasukkan pesan memakai UUID placeholder;
- tidak menetapkan `search_path` secara eksplisit.

**Risiko:** caller unauthenticated/ordinary authenticated berpotensi menggunakan function untuk menulis pesan ke customer lain atau mendapatkan efek privilege escalation. `search_path` yang tidak dipatok juga melanggar hardening standar SECURITY DEFINER.

**Remediation terpisah, wajib UAT:**

1. Ganti body dengan implementasi yang memvalidasi `is_admin_employee()`.
2. Set `search_path = public, pg_temp`.
3. `REVOKE ALL ... FROM PUBLIC`, termasuk revoke eksplisit dari `anon`; grant hanya ke `authenticated` bila memang dibutuhkan.
4. Pastikan sender identity berasal dari employee/admin yang tervalidasi, bukan placeholder.
5. Jalankan negative test anon, customer, merchant, employee non-admin, dan admin.

### P1 — RPC legacy masih memiliki grant anon

**Evidence:** privilege EXECUTE `anon` ditemukan pada beberapa overload/legacy function, termasuk `rpc_create_internal_chat`, `rpc_get_or_create_customer_support_chat`, dan `rpc_mark_chat_messages_read`. Implementasi canonical pada source sudah memakai revoke/grant yang lebih ketat, tetapi database masih memiliki grant yang perlu diverifikasi per overload.

**Risiko:** function SECURITY DEFINER yang menerima input ID dapat menjadi jalur bypass bila guard body tidak konsisten antar versi.

**Remediation:** inventarisasi semua overload dengan `pg_get_function_identity_arguments`, revoke `PUBLIC`/`anon`, lalu grant hanya role yang diperlukan. Jangan menghapus overload tanpa audit caller.

### P2 — SECURITY DEFINER function perlu baseline search path

**Evidence:** sebagian function canonical sudah `SET search_path = public, pg_temp`; `admin_resolve_report_chat` tidak.

**Risiko:** resolusi object/function dapat dipengaruhi object pada schema yang masuk search path bila function tidak fully-qualified.

**Remediation:** audit semua SECURITY DEFINER chat-related function dan tetapkan `SET search_path = public, pg_temp`; fully-qualify table/function references.

### P2 — Inbox merchant mengambil summary besar di client

**Evidence:** `portal_umkm/src/pages/Inbox.jsx`:

- mengambil maksimal 100 chat;
- mengambil maksimal 1000 message rows untuk semua chat;
- menghitung latest message dan unread count di browser.

**Risiko:** payload dan CPU meningkat linear terhadap jumlah room/message; realtime INSERT dapat memicu refetch penuh.

**Remediation tanpa behavior change:** phase berikutnya pindahkan summary ke RPC/cursor endpoint dan pertahankan shape data UI yang sama. Jangan mengubah UI sebelum contract compatibility test.

### P2 — Customer ChatList nested messages tanpa limit

**Evidence:** `aplikasi_customer/src/pages/ChatList.jsx` mengambil nested `messages` tanpa limit/order child yang eksplisit lalu sorting di browser.

**Risiko:** satu response dapat membawa seluruh histori setiap room.

**Remediation:** buat summary query/RPC atau child relation terbatas. Ini micro-task terpisah karena menyentuh response shape dan pagination customer.

## Positive controls

- Soft-delete memakai flag, bukan DELETE langsung.
- `chat-images` private; aplikasi memakai signed URL.
- `send_order_chat_message` memvalidasi actor terhadap customer/merchant order sebelum insert.
- `rpc_mark_chat_messages_read` memvalidasi customer atau employee participant.
- Trigger `enforce_message_security()` menjadi defense-in-depth di luar RLS.

## Pagination/index priority

### P0 — selesai pada migration index-only

Tambahkan index untuk:

1. merchant inbox: participant/type + active flag + update ordering;
2. latest message per room: chat + created ordering + participant-delete flag;
3. unread count per room: chat + read/sender filter + participant-delete flag.

Index tidak mengubah row result atau ordering contract.

### P1 — pagination contract internal

Ubah `get_chat_summaries()` menjadi versi berparameter cursor atau tambah overload baru, tanpa menghapus function lama. Cursor stabil harus memakai `(last_time, id)` agar tie timestamp tidak skip/duplicate.

### P1 — portal merchant inbox

Pertahankan initial UI state dan realtime behavior, tetapi fetch room page dengan cursor. Message summary per room harus dipisah dari histori active room. Jangan langsung mengaktifkan sampai contract test memastikan unread/latest message identik.

### P2 — customer ChatList

Ganti nested full-history fetch dengan summary query terbatas. Ini harus dilakukan setelah definisi summary customer dan policy relasi order disepakati.

## Verification performed

- Database introspection read-only.
- Source audit pada customer, portal UMKM, dan internal chat hooks/pages.
- Tidak ada `orders` mutation.
- Tidak ada perubahan policy/RPC/storage selama audit ini.

## UAT required before P1 remediation

- anon cannot execute admin/support mutation RPC;
- customer cannot access another customer's room/image;
- merchant cannot access another merchant's room/image;
- employee non-admin cannot call admin-only RPC;
- admin can monitor only according to intended operational scope;
- signed URL works for member and fails for non-member;
- pagination has no duplicate or skipped room across equal timestamps.