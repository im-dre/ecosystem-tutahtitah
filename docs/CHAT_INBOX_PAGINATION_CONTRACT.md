# Chat Inbox Pagination Contract

Status: design-only, belum diaktifkan pada UI atau RPC existing.

## Tujuan

Mengurangi payload inbox dan histori message tanpa mengubah hasil yang terlihat user:

- room tetap diurutkan berdasarkan activity terbaru;
- latest message dan unread count tetap sama;
- realtime INSERT/UPDATE tetap bekerja;
- tidak ada duplicate atau skipped room ketika timestamp sama;
- RPC lama tetap backward-compatible selama rollout.

## Stable ordering

Semua page memakai urutan:

```text
last_time DESC NULLS LAST, id DESC
```

`id` menjadi tie-breaker wajib. Cursor tidak boleh hanya memakai timestamp.

Untuk page berikutnya, predicate konseptualnya:

```text
last_time < cursor_time
OR (last_time = cursor_time AND id < cursor_id)
```

Untuk nilai `last_time IS NULL`, room ditempatkan setelah room dengan timestamp dan tetap diurutkan menggunakan `id DESC`.

## Page sizes

| Resource | Initial page | Next page | Catatan |
|---|---:|---:|---|
| Internal room summary | 30 | 30 | Konsisten dengan monitoring page existing. |
| Merchant room summary | 30 | 30 | Tidak lagi mengambil seluruh message summary inbox. |
| Room messages | 50 | 50 | History lama dimuat saat user meminta. |

Server harus clamp page size ke batas maksimum. Client tidak boleh dapat meminta page tak terbatas.

## Backward compatibility

1. Jangan mengubah atau menghapus `get_chat_summaries()` pada rollout pertama.
2. Tambahkan function baru dengan parameter cursor, misalnya `get_chat_summaries_page(...)`.
3. Pertahankan row shape summary yang dipakai `toChatSummary`.
4. Feature switch harus default ke jalur lama sampai contract test lulus.
5. Realtime room baru tetap memakai `get_chat_summary(p_chat_id)` atau equivalent satu-room authorized.

## Realtime rules

- INSERT untuk room yang sudah ada: update item lokal dan re-sort berdasarkan `(last_time, id)`.
- INSERT untuk room baru: fetch satu summary terotorisasi, bukan refetch seluruh page.
- UPDATE `is_read`/soft-delete: patch item lokal; jika unread count tidak dapat dihitung aman, refresh summary satu room.
- Cursor page tidak boleh dipakai sebagai authorization boundary; RLS/RPC authorization tetap wajib berjalan.
- Saat user melakukan manual refresh, reset ke page pertama dan cursor baru.

## Message history rules

- Query message harus selalu punya `.eq('chat_id', chatId)`.
- Query harus explicit columns, explicit order, dan bounded page.
- Prefer keyset cursor `(created_at, id)` untuk history baru.
- Offset boleh dipertahankan sementara untuk internal karena sudah menjadi behavior existing; migrasi keyset dilakukan setelah contract test.
- Deduplicate berdasarkan `message.id` ketika page history bertemu event realtime.

## Acceptance criteria

- Dua room dengan `last_time` sama muncul dalam urutan deterministik.
- Mengambil page 1 lalu page 2 menghasilkan union yang sama dengan baseline full list.
- Tidak ada duplicate ID antar page.
- Tidak ada room yang hilang ketika activity baru masuk di antara dua request page.
- Latest message, unread count, soft-delete filtering, dan disabled state identik dengan baseline.
- Customer/merchant/employee/admin hanya menerima room yang diizinkan policy/RPC.
- Payload initial inbox tidak mengambil histori penuh semua room.

## Rollout sequence

1. Tambah RPC page baru tanpa client switch.
2. Jalankan read-only comparison page vs baseline memakai sandbox.
3. Switch internal inbox lebih dulu.
4. Switch merchant inbox setelah comparison stabil.
5. Refactor customer nested messages terakhir.
6. Hapus jalur lama hanya setelah telemetry dan UAT menunjukkan parity.