# DocuMind – versi dengan akun (GitHub Pages + Supabase)

Perpustakaan dokumen pribadi dengan **daftar, masuk, dan reset password lewat email**. Data dan file setiap akun disimpan di Supabase dan dikunci dengan Row Level Security, jadi orang lain yang membuka situs Anda hanya melihat layar Masuk dan tidak bisa membaca data Anda. Tidak memakai AI.

## Yang perlu disiapkan (gratis)
- Akun GitHub (untuk hosting halaman).
- Akun Supabase di https://supabase.com (untuk akun pengguna, database, penyimpanan file, dan email reset password).

## Langkah 1 – Buat project Supabase
1. Masuk ke https://supabase.com/dashboard → **New project**. Pilih region terdekat (mis. Singapore), buat database password, tunggu sampai project siap.
2. Buka **SQL Editor → New query**, salin seluruh isi file `setup.sql`, lalu klik **Run**. Ini membuat tabel data, bucket file `documind`, dan aturan keamanan per akun.
3. Buka **Project Settings → API** (atau **Data API / API Keys**). Salin **Project URL** dan **anon public key**.
4. Buka file `config.js` di folder ini, isi:
   ```js
   SUPABASE_URL: 'https://xxxx.supabase.co',
   SUPABASE_ANON_KEY: 'eyJ...'
   ```
   Anon key memang aman ditaruh di halaman publik; keamanan data dijaga oleh aturan di `setup.sql`. **Jangan** pernah memasukkan `service_role` key.

## Langkah 2 – Upload ke GitHub Pages
1. Buat repository baru, upload **seluruh isi folder ini** (termasuk `config.js` yang sudah diisi, semua file .min.js dan supabase.js, dan `.nojekyll`).
2. **Settings → Pages** → Source: *Deploy from a branch*, branch `main`, folder `/ (root)` → Save.
3. Catat alamatnya, mis. `https://username.github.io/documind/`.

## Langkah 3 – Hubungkan alamat situs ke Supabase (wajib untuk email)
Di Supabase: **Authentication → URL Configuration**
- **Site URL**: alamat GitHub Pages Anda, mis. `https://username.github.io/documind/`
- **Redirect URLs**: tambahkan alamat yang sama (boleh juga `http://localhost:8000/` untuk uji lokal).

Tanpa langkah ini, link konfirmasi dan reset password di email akan mengarah ke alamat yang salah.

## Cara pakai
- **Daftar**: isi email + password (min. 8 karakter). Supabase mengirim email konfirmasi; klik link-nya, lalu masuk.
- **Lupa password**: di layar Masuk klik *Lupa password?*, isi email. Klik link di email, lalu buat password baru.
- **Keluar**: tombol *Keluar* di bagian bawah sidebar.
- Data bisa dibuka dari perangkat mana pun setelah masuk. Backup tetap tersedia di Settings.

## Opsional
- **Hanya Anda yang boleh daftar**: setelah membuat akun sendiri, buka **Authentication → Sign In / Providers → Email** dan matikan *Allow new users to sign up*. Orang lain tidak bisa membuat akun lagi.
- **Email lebih andal**: email bawaan Supabase dibatasi beberapa email per jam dan kadang masuk spam. Untuk pemakaian pribadi biasanya cukup; jika perlu, atur SMTP sendiri di **Authentication → Emails → SMTP Settings**.
- **Template email Bahasa Indonesia**: ubah di **Authentication → Emails → Templates**.

## Batasan paket gratis Supabase (cek halaman pricing Supabase untuk angka terbaru)
- Sekitar 500 MB database (teks dokumen) dan 1 GB penyimpanan file; file maksimal 50 MB.
- Project gratis dijeda jika tidak dipakai sekitar seminggu; aktifkan lagi dengan *Restore* di dashboard Supabase (data tidak hilang).
- Tidak ada OCR atau pencarian semantik (versi tanpa AI). PDF hasil scan perlu di-OCR dulu.

Library pihak ketiga (file .min.js dan supabase.js): supabase-js 2.120.1 (MIT), pdf.js 3.11.174 (Apache-2.0), JSZip 3.10.1 (MIT), SheetJS Community 0.18.5 (Apache-2.0).
