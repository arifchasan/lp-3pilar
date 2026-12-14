# 3 Pilar LP

Aplikasi mobile-first untuk memantau progres peserta Leadership Program pada tiga pilar
plus enrollment. Dibangun dengan **Node.js + Express + MySQL + EJS**, asisten update memakai
**ChatGPT (OpenAI)** dan input suara.

## Fitur

| Bagian | Aturan |
| --- | --- |
| **PPG** (Personal Professional Goals) | Maks. 3 PPG aktif. Jenis: *persentase* (0–100), *nilai naik* (mis. bab 0 → 18), *nilai turun* (mis. berat 78 → 68 kg). Progres = (sekarang − awal) / (target − awal). PPG 100% bisa diselesaikan → slot terbuka untuk PPG baru. |
| **Enrollment** | Tiap orang yang di-enroll selesai jika Form, DP, PR dan Pelunasan dicentang. Progres pilar = jumlah enrollment selesai (pecahan) / target enroll. Setelah keempat langkah lengkap muncul pilihan **Basic** (LP 201: November, Desember, Januari). |
| **CS** (Community Service) | Target total 13 jam (`CS_TARGET_HOURS`), dicatat per minggu. |
| **LS** (Leadership Study) | Satu buku aktif: total halaman + halaman terbaca (isi total atau tambahan). Buku selesai → boleh mulai buku baru. Progres pilar = (buku selesai + porsi buku aktif) / target jumlah buku. |
| **Masuk** | Email lalu password. Email sudah ada → masukkan password (peserta lama yang belum punya password membuatnya di sini); email baru → isi nama, wajib pilih **LP** (mis. 201) dan **SG** (Small Group), dan buat password (min. 8 karakter, disimpan dengan scrypt). Password bisa diganti di Profil. Peserta lama tanpa LP/SG diarahkan ke `/lengkapi`. |
| **Wizard pertama kali** (`/mulai`) | Setelah daftar, peserta wajib mengisi PPG 1, PPG 2, PPG 3, target enroll (jumlah orang) dan target LS (jumlah buku, opsional langsung buku pertama). Bisa dilanjutkan kapan saja; aplikasi baru terbuka setelah selesai. |
| **Laporan Senior & Koordinator** | Terbuka tanpa login di `/laporan`: semua LP, ringkasan, tabel semua peserta, detail per orang, per SG dan per LP. Bisa dicetak / disimpan PDF. |
| **Peringkat & Laporan** | Skor pencapaian = (PPG + Enrollment + Partisipasi + Team player) / 4. **PPG** = rata-rata PPG aktif: PPG hubungan (judul berisi hubungan, relasi, relationship, keluarga, pasangan, …) dihitung persentase biasa (80% = 80%; 4 → 10, sekarang 8 = 80%); PPG lain = hasil ÷ deklarasi yang harus tercapai minggu ini (deklarasi × minggu/13, `PROGRAM_WEEKS`, dari tanggal mulai LP), maksimal 100%. **Enrollment** dihitung sama dengan PPG non-hubungan, tapi tiap enrollment baru dihitung setelah bulan Basic-nya tiba (Basic Desember mulai dihitung 1 Desember; bulan diambil dari nama Basic dan tanggal mulai LP). **Partisipasi** dan **Team player** diisi peserta sendiri (persen) di Beranda. CS dan LS tetap dipantau, tapi tidak masuk skor. Tab **Ringkasan** (minggu ke berapa, rata-rata per pilar, teratas), **Individu** (detail tiap peserta: sebelumnya, deklarasi, sekarang, %), **Per SG** dan **Per LP**. |
| **Asisten (tombol Update)** | Floating button membuka sheet: ketik atau ucapkan kalimat seperti *"berat badan saya sekarang 74"* atau *"buku sudah saya baca 18 halaman"*. ChatGPT memetakan kalimat ke PPG/LS/CS/Enrollment, menampilkan pratinjau (progres sebelum → sesudah), dan baru disimpan setelah dikonfirmasi. |
| **Voice input** | Web Speech API (`id-ID`) di browser; fallback rekam audio → transkripsi OpenAI (`whisper-1`) untuk browser tanpa speech recognition. |

Tanpa `OPENAI_API_KEY`, asisten memakai parser offline berbasis aturan (kata kunci + angka)
sehingga aplikasi tetap bisa dipakai dan dites.

## Menjalankan lokal (XAMPP)

```bash
cp .env.example .env        # isi DB_*, SESSION_SECRET, OPENAI_API_KEY
npm install
npm run migrate -- --create-database
npm run seed                # opsional: peserta demo (demo@example.com)
npm run dev                 # http://localhost:3000
```

## Akses dari HP (Wi-Fi yang sama)

Browser hanya mengizinkan mikrofon di HTTPS (atau localhost). Untuk tes di HP:

```bash
npm run dev:cert      # sertifikat self-signed untuk localhost + IP LAN
```

Isi `HTTPS_PORT`, `HTTPS_KEY_FILE`, `HTTPS_CERT_FILE` di `.env` (lihat `.env.example`), restart, lalu buka
`https://<IP-laptop>:3443` di HP. Akses `http://<IP>:3000` otomatis dialihkan ke HTTPS. Peringatan
sertifikat muncul sekali karena self-signed; untuk produksi pakai sertifikat asli (Nginx + Let's Encrypt).

## Deploy di server (PM2 + Nginx, port 3005)

Aplikasi berjalan di `127.0.0.1:3005` lewat PM2; Nginx menjadi pintu masuk HTTPS.

```bash
git clone git@github.com:arifchasan/lp-3pilar.git && cd lp-3pilar
npm ci --omit=dev
cp .env.example .env    # NODE_ENV=production, APP_URL=https://domain-kamu, DB_*, SESSION_SECRET, OPENAI_API_KEY
                        # jangan isi HTTPS_* di server (HTTPS ditangani Nginx)
npm run migrate -- --create-database
pm2 start ecosystem.config.js --env production
pm2 save && pm2 startup
```

Nginx: salin `deployment/nginx/3pilar.conf`, ganti `3pilar.example.com` dengan domain, ambil sertifikat
Let's Encrypt (perintah ada di kepala file), lalu `sudo nginx -t && sudo systemctl reload nginx`.
Update berikutnya: `git pull && npm ci --omit=dev && npm run migrate && pm2 reload ecosystem.config.js --env production`.

## LP & Small Group

LP 201 dengan SG Avengers, Amore Armor, Garuda dan Wolf dibuat oleh migrasi `008`. Menambah LP/SG baru:

```bash
npm run lp -- list
npm run lp -- add 202 "Nama SG 1" "Nama SG 2"
npm run lp -- basic 202 Februari Maret April   # pilihan Basic, sesuai urutan
npm run lp -- periode 201 2026-09-01 2027-01-31  # tanggal mulai (dasar minggu ke-1) & selesai program
npm run user -- reset-sandi nama@email.com        # lupa password: peserta membuat password baru saat masuk
```

## Struktur

```
src/
  database/migrations/   skema MySQL (users, ppgs, ppg_updates, enrollments, cs_logs,
                         ls_books, ls_reading_logs, assistant_logs, sessions)
  repositories/          query SQL
  services/              aturan bisnis per pilar + overview
  services/assistant/    openaiClient, aiParser (ChatGPT structured output),
                         ruleParser (offline), assistantService (propose → apply)
  controllers/ routes/   halaman (form POST, tanpa JS pun jalan) + API /api/v1
  views/                 EJS mobile-first
  public/                CSS, JS (sheet asisten, voice input)
tests/                   vitest (unit + integrasi, database tigapilar_test)
```

## API asisten

| Endpoint | Fungsi |
| --- | --- |
| `POST /api/v1/assistant/propose` `{ text }` | Mengurai kalimat → `proposalId`, `previews`, `reply`. Tidak mengubah data. |
| `POST /api/v1/assistant/apply` `{ proposalId }` | Menyimpan aksi yang tersimpan di server (bukan dari klien), sekali pakai, kedaluwarsa 30 menit. |
| `POST /api/v1/assistant/transcribe` (audio) | Fallback voice → teks. |
| `GET /api/v1/overview` | Ringkasan semua pilar. |

Semua endpoint memakai sesi + CSRF (`X-CSRF-Token`) dan same-origin.

## Perintah lain

`npm test` · `npm run lint` · `npm run format` · `npm run migrate:status` · Docker: `docker compose up -d`
