# Chat Security UAT Readiness Checklist

Dokumen ini sengaja tidak berisi credential, token, atau service-role key.

## Yang perlu disiapkan

### Akun sandbox

- [ ] Customer UAT: email/password sandbox, bukan akun operasional.
- [ ] Merchant UAT: email/password sandbox, owner merchant terverifikasi.
- [ ] Employee UAT non-admin: email/password sandbox.
- [ ] Admin UAT: email/password sandbox untuk menguji admin-only RPC/monitoring.
- [ ] Semua akun memakai project/database UAT yang sama dengan fixture.

### Fixture database

- [ ] `UAT_FIXTURE_CHAT_ID` menunjuk room khusus UAT.
- [ ] `UAT_FIXTURE_MESSAGE_ID` menunjuk message khusus UAT di room tersebut.
- [ ] Fixture bukan room customer/merchant operasional.
- [ ] Catat role participant room dan expected `sender_id` sebelum test.
- [ ] Siapkan room lain milik user berbeda untuk cross-room access test.
- [ ] Siapkan room disabled untuk disabled-chat guard.
- [ ] Siapkan satu attachment di `chat-images` dengan path folder `<chat_uuid>/...`.
- [ ] Jika menguji RPC existing, siapkan input dummy yang tidak merujuk order production.

## Environment lokal

Isi hanya pada session shell lokal atau secret manager. Jangan commit file `.env` dan jangan paste value ke chat.

```text
UAT_SUPABASE_URL=
UAT_SUPABASE_ANON_KEY=
UAT_CUSTOMER_EMAIL=
UAT_CUSTOMER_PASSWORD=
UAT_MERCHANT_EMAIL=
UAT_MERCHANT_PASSWORD=
UAT_EMPLOYEE_EMAIL=
UAT_EMPLOYEE_PASSWORD=
UAT_ADMIN_EMAIL=
UAT_ADMIN_PASSWORD=
UAT_FIXTURE_CHAT_ID=
UAT_FIXTURE_MESSAGE_ID=
```

`UAT_SUPABASE_ANON_KEY` harus anon/publishable key. Runner wajib menolak service-role key.

## Test sequence

1. Jalankan syntax check runner.
2. Jalankan negative message mutation lintas customer/merchant/employee.
3. Tambahkan/run negative soft-delete, metadata, cross-room, attachment, disabled-room, dan RPC.
4. Jalankan admin-only RPC test dengan employee non-admin dan admin.
5. Jalankan positive customer↔merchant.
6. Jalankan positive internal employee↔employee dan employee↔merchant.
7. Jalankan pagination parity test terhadap baseline.

## Evidence yang dikembalikan ke engineering

- timestamp dan environment name, bukan credential;
- PASS/FAIL per case;
- error code/message yang sudah disanitasi;
- fixture IDs boleh dibagikan jika memang ID sandbox;
- hasil restore fixture;
- tidak ada perubahan pada `orders`.

## Stop conditions

Hentikan test bila:

- credential ternyata akun production/operasional;
- key terdeteksi service-role;
- fixture ternyata room production;
- test mengubah content/sender/chat_id atau data yang tidak bisa direstore;
- ada akses silang room/image yang berhasil.