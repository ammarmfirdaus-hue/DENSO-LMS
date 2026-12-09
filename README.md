# DENSO Learning Management System (DENSO-LMS)

Sistem manajemen pembelajaran internal berbasis arsitektur multi-service untuk pengelolaan pelatihan manufaktur, evaluasi kompetensi, dan pelacakan progres karyawan.

| Komponen | Stack | Port Lokal | Basis Data |
|---|---|---|---|
| `Backend-LMS-Admin-Teacher` | Node.js 20+, Express 5, JWT (`HS256`) | `http://127.0.0.1:3001` | Microsoft SQL Server (`DX_LMS_AdminTeacher`) |
| `Frontend-LMS-Admin-Teacher` | React 19, Vite, Tailwind CSS, `pdfjs-dist` | `http://127.0.0.1:5173` | REST API Backend |
| `NATIVE-LMS-Student` | PHP 8.1+ MVC, Tailwind CSS | `http://127.0.0.1:8082` | MySQL 8+ (`dls_student`) |

---

## 1. Peran Pengguna & Alur Utama

Hak akses dikelola melalui RBAC dinamis (31 izin pada 12 modul):

1. **Administrator (`admin`)**: Pengelolaan penuh kursus (`all` / `specific` target peserta), sesi terstruktur (`Pretest`, `Modul`, `Posttest`), konten pembelajaran (Teks, Video URL/Upload, Dokumen PDF/Office dengan Canvas Viewer), manajemen Post-Test & Quiz Modul (Pilihan Ganda, Essay, Upload File), rekap & ekspor nilai, penerbitan sertifikat PDF, manajemen pengguna (termasuk edit profil & foto WebP), pengaturan RBAC, sinkronisasi katalog ke MySQL, backup/restore JSON, forum, notifikasi, dan konsol Live Chat Help.
2. **Pengajar / Trainer (`teacher`)**: Pengelolaan kursus dan sesi ampuan, pengisian materi, penyusunan Post-Test & Quiz Modul, penilaian & finalisasi nilai akhir, penerbitan sertifikat, forum diskusi sesi, serta akses **Mode Belajar Siswa**.
3. **Peserta (`student`)**: Akses langsung kursus sesuai cakupan (`all` atau `specific`), pembelajaran berurutan, pemutar video & pembaca dokumen, pengerjaan Pretest/Quiz Modul/Post-Test, riwayat nilai, unduh sertifikat, forum diskusi, notifikasi, kelengkapan profil & foto, serta Live Chat Help.
4. **Peninjau (`reviewer`)**: Mengakses tautan tinjauan sekali pakai untuk meninjau kelayakan kursus sebelum dipublikasikan ke peserta.

---

## 2. Keamanan

* **Autentikasi & Sesi**: JWT (`HS256`) di cookie SSO `HttpOnly` (`SameSite=Lax`), serta token undangan Reviewer yang di-hash menggunakan `SHA-256`.
* **Enkripsi & Hashing**: Kata sandi menggunakan `bcryptjs`; payload antrean massal dan ID rute publik dienkripsi dengan `AES-256-GCM`.
* **Proteksi HTTP & Database**: Rate limiter login per IP+NPK, validasi input `Zod`, CORS whitelist, `Helmet`, `Content-Security-Policy`, token CSRF pada portal siswa, dan *parameterized queries* untuk SQL Server maupun MySQL.

---

## 3. Instalasi & Menjalankan Secara Lokal

### Linux / macOS
```bash
# 1. Pasang seluruh dependensi & siapkan .env
./Install-Runtime-All.sh

# 2. Jalankan migrasi SQL Server & MySQL
./Start-All-Migration.sh --local

# 3. (Opsional) Isi dataset pelatihan standar (20 course, 20 student, 1 admin, 1 reviewer, 2 trainer)
./Start-All-Datadummy.sh --local

# 4. Jalankan seluruh layanan (3001, 5173, 8082)
./Start-All-Server.sh --local
```

### Windows
```bat
Install-Runtime-All.bat
powershell -File Start-All-Migration.ps1
powershell -File Start-All-Datadummy.ps1
Start-All-Server.bat
```

### Docker Compose
```bash
docker compose up -d --build
```

> Sesuaikan `DB_*`, `STUDENT_DB_*`, `JWT_SECRET`, dan `SSO_JWT_SECRET` pada `Backend-LMS-Admin-Teacher/.env` dan `NATIVE-LMS-Student/.env` sebelum menjalankan migrasi.

---

## 4. Struktur Direktori

* `Backend-LMS-Admin-Teacher/` — REST API Express, layanan sinkronisasi dual-DB, generator PDF/WebP, dan unit/security tests.
* `Frontend-LMS-Admin-Teacher/` — Aplikasi SPA React (`src/features/`, `src/components/`, `src/layouts/`, `src/utils/`).
* `NATIVE-LMS-Student/` — Portal Siswa PHP MVC (`Controllers/`, `Models/`, `Views/`, `Core/`, `includes/`, `public/`).
* `database/` — Skrip migrasi terversi (`migrations/sqlserver/`, `migrations/mysql/`, `migrate.js`, `MIGRATIONS.md`).
* `postman/` — Koleksi pengujian API ([`DENSO-LMS-Backend.postman_collection.json`](postman/DENSO-LMS-Backend.postman_collection.json)) dan environment lokal.
* `docs/` — Dokumentasi teknis, ERD, dan diagram alir Draw.io.
