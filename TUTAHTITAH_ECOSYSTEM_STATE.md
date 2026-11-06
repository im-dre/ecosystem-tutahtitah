# Tutahtitah Ecosystem State

> **Dokumen arsitektur dan kondisi project**
>
> Dokumen ini menjadi baseline bersama untuk engineer, product owner, stakeholder, dan CTO sebelum dilakukan perubahan besar pada database. Bagian “kondisi saat ini” merepresentasikan perilaku source code yang telah diaudit; bagian “rencana” merepresentasikan target arsitektur yang harus dicapai secara bertahap.

**Platform:** Tutahtitah Ecosystem  
**Arsitektur frontend:** React + Vite, siap dikompilasi menjadi Android APK melalui Capacitor.js  
**Backend utama:** Supabase  
**Status dokumen:** Project state dan migration blueprint

---

## 1. Visi & Tujuan Akhir (The Grand Vision)

### 1.1 Visi produk

Tutahtitah ditransformasikan dari sistem **Jastip berbasis WhatsApp yang manual, tersebar, dan sulit dilacak** menjadi **platform E-Commerce Omnichannel berstandar unicorn**.

Platform ini tidak sekadar menjadi katalog digital, tetapi menjadi sistem operasi perdagangan yang menyatukan customer, merchant UMKM, admin, dan kurir dalam satu sumber data yang konsisten. Setiap order memiliki identitas, status, histori, percakapan, serta jejak operasional yang dapat dipantau.

### 1.2 Dua jalur order yang harus berjalan bersamaan

Ekosistem wajib mendukung dua jalur intake order tanpa menduplikasi atau memecah logika bisnis:

1. **Otomatis melalui Aplikasi Customer**
   - Customer melihat katalog merchant dan produk.
   - Customer memilih produk atau layanan, mengisi data pengiriman, lalu checkout.
   - Sistem membuat order digital dengan status awal `pending`.
   - Customer dapat melihat status, histori, total, dan chat yang berkaitan dengan order.

2. **Manual melalui Admin (Jastip/Back-office)**
   - Admin menerima permintaan dari WhatsApp, telepon, atau kanal offline lainnya.
   - Admin memasukkan order atas nama customer melalui Aplikasi Internal.
   - Admin dapat menambahkan teks order mentah, alamat, gambar, ongkir, kurir, dan rincian barang.
   - Order manual harus masuk ke lifecycle, laporan, chat, dan monitoring yang sama dengan order aplikasi.

> **Prinsip utama:** perbedaan kanal masuk tidak boleh menghasilkan dua sistem order yang terpisah. Perbedaan tersebut cukup direpresentasikan melalui metadata seperti `order_source`, sedangkan status, audit trail, relasi chat, dan pelaporan memakai model terpadu.

---

## 2. Arsitektur 3 Entitas (The Ecosystem)

### 2.1 Ringkasan hubungan antarkomponen

```text
Customer App ───────┐
                    ├── Supabase API / Realtime / RPC / Storage ── PostgreSQL
Portal UMKM ────────┤                                      │
                    └── Aplikasi Internal ─────────────────┘

RumahWeb: landing page statis dan informasi publik
Cloudflare Pages: hosting frontend web untuk entitas yang bersifat aplikasi
VPS (opsional): runtime back-office/internal sesuai kebutuhan operasional
```

### 2.2 Aplikasi Customer — Cloudflare Pages

**Peran:** kanal self-service untuk end-user/customer.

**Fungsi utama:**

- Menampilkan katalog merchant, produk, harga, varian, dan ketersediaan.
- Menyediakan interaksi customer dengan merchant atau support.
- Menangani checkout untuk order aplikasi.
- Menampilkan histori aktivitas, detail order, status pengiriman, total biaya, dan notifikasi realtime.
- Menyediakan pengalaman mobile-first yang dapat dikemas sebagai Android APK melalui Capacitor.js.

**Tech stack dan integrasi:**

- React + Vite.
- Supabase JS untuk Auth, PostgREST, Realtime, RPC, dan Storage.
- Supabase PostgreSQL sebagai sumber data order dan katalog.
- Cloudflare Pages sebagai hosting frontend statis.

### 2.3 Portal UMKM — Cloudflare Pages

**Peran:** seller center untuk merchant/penjual.

**Fungsi utama:**

- Mengelola profil toko dan produk.
- Menerima notifikasi order yang terkait dengan merchant.
- Menangani aksi order merchant: menerima/menyiapkan atau menolak sesuai otorisasi bisnis.
- Chat dengan customer pada konteks order.
- Melihat laporan omset, jumlah order, average order value, order batal, grafik, dan produk terlaris.

**Tech stack dan integrasi:**

- React 19 + Vite.
- React Router.
- Tailwind CSS.
- `@supabase/supabase-js` untuk data dan realtime.
- Recharts untuk grafik laporan.
- `date-fns` untuk filter dan agregasi tanggal.
- Cloudflare Pages sebagai hosting frontend.

### 2.4 Aplikasi Internal — Cloudflare Pages/VPS

**Peran:** back-office operasional Tutahtitah.

**Fungsi utama:**

- Monitoring seluruh order dan perubahan status.
- Verifikasi, penolakan, pembekuan, dan pengelolaan merchant.
- Input order manual/Jastip.
- Assign atau reassign kurir, menetapkan ongkir, dan memantau dispatch.
- Mengirim tagihan/struk kepada customer melalui kanal yang tersedia.
- Memantau histori, kendala, laporan internal, dan operasi kurir.

**Catatan arsitektur:** `App.jsx` bertindak sebagai controller utama untuk state, realtime, dan action bisnis; UI admin dan kurir ditempatkan pada page/tab khusus dan menerima data/action melalui props.

### 2.5 Backend, database, dan hosting publik

**Supabase** menjadi backend utama yang menyediakan:

- **PostgreSQL:** data customer, merchant, produk, order, item order, chat, message, laporan, dan employee.
- **Realtime:** sinkronisasi perubahan order dan pesan tanpa polling agresif.
- **RPC/PostgreSQL Functions:** operasi atomik dan validasi mutation yang membutuhkan enforcement di server.
- **Storage:** gambar produk, gambar order manual, dan aset terkait chat.
- **RLS:** pembatasan akses berdasarkan identity, role, participant, merchant, customer, dan relasi data.

**RumahWeb** digunakan untuk **landing page statis** dan informasi publik. Landing page tidak menjadi sumber transaksi; transaksi dan data operasional tetap berada di Supabase.

---

## 3. Kondisi Source Code Saat Ini (Realisasi Fitur)

### 3.1 Portal UMKM: Orders

File utama:

- `portal_umkm/src/pages/Orders.jsx`
- `portal_umkm/src/components/modals/OrderDetailModal.jsx`

Implementasi yang sudah tersedia:

- **Split-view logic:** order dapat dibuka dalam mode `detail` untuk melihat informasi pelanggan dan histori status, atau mode `chat` untuk percakapan kontekstual.
- **Realtime order feed:** halaman Orders berlangganan perubahan `INSERT`, `UPDATE`, dan `DELETE` pada `orders` dengan filter `merchant_id`.
- **Unread badge:** unread message dihitung dari `messages` yang belum dibaca, berasal dari customer, dan direlasikan melalui `chats.order_id` ke order merchant. Perubahan pesan memicu refresh counter.
- **State pembatalan:** aksi reject melakukan optimistic state transition ke `cancelled`, memanggil RPC `merchant_reject_order`, lalu mengembalikan state ke `pending` jika RPC gagal.
- **State penerimaan:** aksi accept melakukan optimistic transition ke `processing` dan memanggil RPC `merchant_accept_order`; state di-rollback bila terjadi error.
- **Akses merchant:** halaman pesanan/laporan dikunci untuk merchant yang belum berstatus `approved`.
- **Batas query:** data order dan unread count memakai select kolom spesifik serta limit untuk mengendalikan egress dan ukuran payload.

### 3.2 Portal UMKM: Chat

File utama:

- `portal_umkm/src/utils/chat_core/useRealtimeChat.js`
- `portal_umkm/src/components/modals/OrderDetailModal.jsx`
- `portal_umkm/src/pages/DashboardLayout.jsx`

Realisasi teknis:

- **Optimistic UI:** pesan sementara ditampilkan segera menggunakan temporary ID.
- **Proteksi duplikasi:** pesan realtime tidak ditambahkan jika ID-nya sudah ada; saat pesan server menggantikan pesan optimistik, `replaceMessage` menghapus temporary item dengan aman.
- **Realtime listener terlokalisasi:** hook berlangganan `INSERT` dan `UPDATE` hanya untuk `chat_id` aktif, melakukan cleanup channel saat unmount, dan menggunakan dependency array yang eksplisit.
- **Global Chat Radar:** `DashboardLayout.jsx` mengambil daftar chat aktif merchant sekali berdasarkan `merchant.id`, lalu memasang satu listener global untuk mendeteksi pesan customer. Ini menghindari pemasangan listener terpisah untuk setiap kartu chat.
- **Relasi order-chat:** modal mencari chat menggunakan `chats.order_id`, sehingga percakapan tetap berada dalam konteks order yang tepat.
- **Mark as read:** saat chat dibuka, pesan customer yang belum terbaca ditandai `is_read = true` dengan filter chat dan sender.
- **RLS:** akses chat/message dimaksudkan untuk dibatasi oleh participant yang sah dan role terautentikasi. Kebijakan SQL yang ada harus tetap diaudit sebelum migrasi produksi agar pembatasan “partisipan order terkait” benar-benar ditegakkan, bukan hanya pembatasan umum employee.

### 3.3 Portal UMKM: Reports

File utama: `portal_umkm/src/pages/Reports.jsx`.

Fitur yang telah direalisasikan:

- **UI mobile-native Android/Material 3:** layout berbasis card, spacing touch-friendly, dan pola interaksi yang nyaman pada layar kecil.
- **Scrollable chips:** pilihan rentang `7 hari`, `30 hari`, dan custom date dibuat ringkas serta mudah digeser pada perangkat mobile.
- **Bottom Sheet Modal:** filter custom date dibuka dari bawah pada mobile, dengan fallback card terpusat pada viewport yang lebih besar.
- **Filter aman:** fetch report dijalankan hanya ketika merchant approved dan custom range sudah memiliki tanggal yang diterapkan.
- **Agregasi client-side menggunakan `useMemo`:** menghitung omset order completed, jumlah order, average order value, order cancelled, data harian, serta top products berdasarkan `order_items`.
- **Recharts:** grafik omset/order dirender sebagai chart responsif.
- **Proteksi horizontal wiggle:** container chart menggunakan overflow containment sehingga fractional pixel/overflow dari chart tidak menyebabkan halaman bergeser horizontal pada mobile.

### 3.4 Batasan kondisi saat ini yang wajib diketahui

Audit source code dan `CURRENT_ORDER_FLOW.md` menunjukkan beberapa fakta penting:

- Lifecycle operasional utama masih dikendalikan Aplikasi Internal dan controller `aplikasi_internal/src/App.jsx`.
- Checkout aktif masih menyimpan snapshot barang di `orders.items` JSONB dan `raw_order_text`; tabel `order_items` sudah tersedia di schema/types dan dipakai untuk pembacaan laporan/relasi, tetapi belum menjadi jalur tulis universal untuk semua checkout.
- Database masih memuat dua total, `total_price` dan `total_amount`, dengan makna historis yang berbeda.
- Karena itu, unified hybrid schema pada bagian 5 adalah **target migrasi**, bukan klaim bahwa seluruh codebase sudah selesai menggunakannya.

---

## 4. Alur Proses & Logika Bisnis (Business Flow)

### 4.1 Lifecycle Merchant

```text
DRAFT ──submit review──> PENDING ──approve──> APPROVED
  │                         │                    │
  └────── rejected <────────┘                    └── suspend ──> SUSPENDED
```

| Status | Makna | Kapabilitas utama |
|---|---|---|
| `draft` | Profil/produk belum siap diajukan | Melengkapi profil dan minimal produk |
| `pending` | Menunggu verifikasi admin | Belum mendapat akses operasional penuh |
| `approved` | Merchant tervalidasi | Mengakses pesanan dan laporan |
| `rejected` | Pengajuan ditolak | Memperbaiki data dan mengajukan ulang |
| `suspended` | Akses dibekukan karena keputusan operasional | Akses transaksi dibatasi sampai dipulihkan |

Status harus diperlakukan case-consistently di seluruh frontend dan database; code yang menggunakan variasi uppercase/lowercase perlu dinormalisasi saat migrasi.

### 4.2 Lifecycle Pesanan

```text
PENDING ──terima & siapkan──> PROCESSING ──dispatch──> DELIVERING ──> COMPLETED
   │              │                │                       │
   └──────────────┴────────────────┴───────────────────────┴──> CANCELLED
```

- `pending`: order baru masuk dan menunggu penerimaan/dispatch.
- `processing`: order diterima dan sedang disiapkan; dapat mencakup assignment kurir.
- `delivering`: order telah diserahkan ke proses pengantaran.
- `completed`: order selesai dan dapat masuk agregasi omset.
- `cancelled`: order dibatalkan/ditolak; alasan harus tersimpan pada field kendala/audit yang sesuai.

State operasional tambahan seperti `hold` dan `waiting_customer` masih dipakai dalam flow internal untuk kasus kendala lapangan. State tersebut harus dipetakan secara eksplisit sebelum enum/status final diberlakukan.

### 4.3 Lifecycle Chat dan aturan otorisasi

- Satu percakapan order memiliki relasi atomik `chats.order_id -> orders.id`.
- `messages.chat_id -> chats.id`; pesan tidak boleh dipindahkan ke order lain secara bebas.
- Customer dan merchant yang terkait order dapat melihat/mengirim pesan sesuai kebijakan RLS.
- Admin/employee hanya dapat mengakses chat yang termasuk scope operasional dan role-nya.
- Perubahan `is_read` menjadi `true` hanya boleh dilakukan oleh participant sah atau role internal yang memang diberi kewenangan melalui RLS/RPC.
- Realtime bukan lapisan otorisasi; listener hanya menyebarkan event setelah database mengizinkan operasi.

> **Invariant:** mengubah status read, mengirim pesan, atau membaca chat tidak boleh menjadi cara untuk melewati ownership/participant check di database.

---

## 5. Rencana Terdekat: Zero-Downtime Database Migration

### 5.1 Tujuan migrasi

Menyatukan order dari Aplikasi Customer dan order manual Admin ke dalam **Unified Hybrid Schema** tanpa memutus Aplikasi Internal yang sedang berjalan, tanpa kehilangan histori, dan tanpa downtime yang terlihat oleh pengguna.

### 5.2 Masalah schema saat ini

1. **Redundansi total:** `total_price` dan `total_amount` sama-sama menyimpan nilai uang, tetapi digunakan pada konteks historis berbeda. Hal ini berisiko membuat laporan, struk, dan UI menampilkan nilai yang tidak konsisten.
2. **Dualisme item:** sebagian order menyimpan barang pada `orders.items` JSONB, sementara struktur relasional `order_items` tersedia tetapi belum menjadi jalur tulis universal.
3. **Order manual dan order aplikasi memiliki kebutuhan berbeda:** order aplikasi biasanya memiliki `product_id`, sedangkan order manual dapat berupa barang custom yang belum ada di katalog.
4. **Dependency legacy:** Aplikasi Internal dan beberapa halaman customer masih membaca kolom lama. Kolom lama tidak boleh langsung dihapus.

### 5.3 Target Unified Hybrid Schema

#### Tabel `orders`

Kolom kanonis baru:

| Kolom | Peran |
|---|---|
| `subtotal_items` | Total nilai barang sebelum ongkir |
| `delivery_fee` | Ongkir/biaya pengantaran |
| `grand_total` | Total final yang dibayar customer; secara prinsip `subtotal_items + delivery_fee` |
| `order_source` | Enum/constraint `APP` atau `ADMIN_MANUAL` |

Kolom legacy `total_price`, `total_amount`, dan `items` tetap dipertahankan sementara selama compatibility window.

#### Tabel `order_items`

Model item harus fleksibel:

| Kolom | Order aplikasi | Order manual |
|---|---|---|
| `product_id` | Diisi jika item berasal dari katalog | Nullable bila barang custom |
| `custom_name` | Nullable | Diisi untuk nama barang manual |
| `price_per_item` | Harga snapshot saat checkout | Harga yang diinput/ditetapkan admin |
| `quantity` | Jumlah produk | Jumlah barang custom |
| `subtotal` | `price_per_item * quantity` | Nilai final item |

Aturan validasi yang dituju:

```text
(product_id IS NOT NULL) OR (custom_name IS NOT NULL)
quantity > 0
price_per_item >= 0
subtotal >= 0
```

`product_id` tidak boleh dipakai untuk memaksa item manual memiliki produk katalog palsu. Snapshot `custom_name` menjaga histori tetap terbaca walaupun katalog berubah.

### 5.4 Strategi zero-downtime empat fase

#### Fase 1 — Additive

Tambahkan struktur baru tanpa menghapus atau mengubah kontrak lama:

- Tambahkan `orders.subtotal_items`.
- Tambahkan `orders.grand_total`.
- Tambahkan `orders.order_source` dengan default yang aman untuk data lama, setelah dilakukan klasifikasi.
- Tambahkan `order_items.custom_name` sebagai nullable.
- Tambahkan index dan constraint yang tidak memblokir traffic secara tidak perlu.
- Backfill dilakukan bertahap/batched, bukan satu transaksi raksasa.
- Regenerasi `database.types.ts` setelah schema stabil dan review tipe dilakukan.

**Kriteria selesai:** semua kolom baru tersedia, nullable/default aman, aplikasi lama masih berjalan, dan metrik backfill dapat dipantau.

#### Fase 2 — Triggers/Jembatan Gaib

Pasang compatibility bridge di database:

- Saat `total_price` atau `total_amount` berubah, hitung dan isi `grand_total` dengan aturan precedence yang disepakati.
- Saat data lama `items` tersedia, normalisasi item ke `order_items` bila item memenuhi syarat.
- Saat `order_items` berubah, hitung `subtotal_items` dan `grand_total` secara konsisten.
- Tentukan pencegahan recursive trigger dan idempotency agar satu item tidak tercopy berulang.
- Simpan `order_source = APP` untuk checkout aplikasi dan `ADMIN_MANUAL` untuk input internal.
- Untuk item custom, isi `custom_name`; jangan membuat FK produk fiktif.

> Trigger harus memiliki observability: jumlah row yang gagal dinormalisasi, konflik total, dan error constraint wajib dapat dilacak sebelum code cutover.

#### Fase 3 — Code Update

Migrasikan pembacaan dan penulisan secara bertahap:

1. Update type lokal dan query aplikasi untuk membaca `subtotal_items`, `delivery_fee`, `grand_total`, dan `order_source`.
2. Update Aplikasi Internal agar membuat order manual melalui kontrak baru/RPC atomik dan menulis `order_items` fleksibel.
3. Update Customer App dan Portal UMKM agar menggunakan `grand_total` untuk tampilan total serta `order_items` untuk rincian item.
4. Pertahankan dual-read sementara: baca kolom baru, fallback ke kolom lama hanya jika data lama belum ter-backfill.
5. Pertahankan dual-write hanya selama compatibility window; setelah seluruh consumer pindah, matikan penulisan legacy.
6. Jalankan regression test untuk checkout, input manual, accept/reject, dispatch, chat order, laporan, dan customer activity.

**Catatan penting:** source code yang masih membutuhkan `total_price`, `total_amount`, atau `items` tidak boleh diputus sebelum inventory consumer menyatakan nol dependency legacy.

#### Fase 4 — Cleanup

Setelah seluruh aplikasi stabil dan observability menunjukkan tidak ada consumer legacy:

- Bekukan penulisan ke `total_price`, `total_amount`, dan `items`.
- Simpan backup/snapshot dan migration checkpoint.
- Hapus trigger compatibility setelah masa observasi yang disepakati.
- Drop kolom legacy dalam migration terpisah dan terjadwal.
- Hapus fallback code, query legacy, dan tipe yang sudah tidak digunakan.
- Jalankan security/performance advisor serta validasi laporan pascamigrasi.

### 5.5 Guardrail operasional dan rollback

- Tidak menjalankan `DROP COLUMN` pada fase additive atau cutover.
- Setiap fase memiliki migration name, checksum, log hasil backfill, dan owner.
- Migration DDL menggunakan transaksi atau strategi online yang sesuai ukuran tabel.
- Backfill dibatasi batch dan dapat dilanjutkan ulang secara idempotent.
- Feature flag dipakai untuk memindahkan consumer satu per satu.
- Rollback fase code dilakukan dengan mengaktifkan kembali fallback read; rollback schema dilakukan melalui migration kompensasi, bukan mengandalkan penghapusan manual.
- Validasi minimal sebelum cleanup:
  - tidak ada order aktif tanpa `grand_total` yang dapat dijelaskan;
  - seluruh item valid memiliki `product_id` atau `custom_name`;
  - jumlah order per source sesuai dengan rekonsiliasi lama;
  - laporan Portal UMKM dan total customer cocok dengan sumber keuangan;
  - RLS untuk order, item, chat, dan message telah diuji lintas role.

### 5.6 Definition of Done migrasi

Migrasi dianggap selesai bila:

1. Order aplikasi dan manual menggunakan model `orders` + `order_items` yang sama.
2. `order_source` dapat diaudit untuk setiap order.
3. `grand_total` menjadi satu-satunya nilai total kanonis di consumer baru.
4. Item katalog dan item custom dapat ditampilkan tanpa workaround JSONB.
5. Aplikasi Internal, Portal UMKM, dan Aplikasi Customer lulus regression test tanpa downtime yang terlihat.
6. Kolom legacy sudah tidak dibaca/ditulis oleh aplikasi dan baru kemudian dihapus melalui cleanup migration yang terkontrol.

---

## Referensi Source of Truth

- `portal_umkm/src/pages/Orders.jsx`
- `portal_umkm/src/components/modals/OrderDetailModal.jsx`
- `portal_umkm/src/utils/chat_core/useRealtimeChat.js`
- `portal_umkm/src/pages/DashboardLayout.jsx`
- `portal_umkm/src/pages/Reports.jsx`
- `portal_umkm/src/types/database.types.ts`
- `aplikasi_internal/src/App.jsx`
- `CURRENT_ORDER_FLOW.md`
- `order_schema_migration.sql`

> Dokumen ini sengaja memisahkan **realisasi saat ini** dari **target migrasi** agar keputusan CTO tetap berbasis kondisi repository yang dapat diverifikasi.