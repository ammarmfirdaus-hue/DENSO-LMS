# DENSO-LMS Postman Collection & Environment

Koleksi Postman resmi yang sudah disesuaikan dengan arsitektur & data seed terbaru (`2026-12-22`).

## File
- `DENSO-LMS-Backend.postman_collection.json` — 17 folder domain (`Health`, `Auth`, `Dashboard`, `Courses & Review`, `Forum Diskusi`, `Quizzes`, `Enrollments`, `Grades`, `Certificates & Awards`, `Users & Org Units`, `Reviewers`, `Roles & RBAC`, `Notifications`, `Live Support Chat`, `Material Workflow`, `Jobs & Settings`, `Student PHP Portal Smoke`)
- `DENSO-LMS-Local.postman_environment.json` — Variabel environment lokal yang sudah terisi akun seed & auto-capture ID

## Akun Seed Default (password = tanggal lahir `YYYY-MM-DD`)
| Role | NPK | Password | Nama | Email |
| :--- | :--- | :--- | :--- | :--- |
| Admin | `100001` | `1988-04-12` | Hendra Wijaya | `hendra.wijaya@denso-lms.co.id` |
| Reviewer | `200001` | `1991-08-23` | Rini Kusumawardani | `rini.kusuma@denso-lms.co.id` |
| Teacher | `300001` | `1989-11-05` | Raka Pratama | `raka.pratama@denso-lms.co.id` |
| Student | `400001` | `1995-03-14` | Dina Rahmawati | `dina.rahmawati@denso-lms.co.id` |

## Cara Pakai Cepat
1. Import kedua file `.json` ke Postman.
2. Pilih environment **`DENSO-LMS - Local Environment`**.
3. Jalankan folder **`02 - Authentication & Session`** (`Login Admin`, `Login Teacher`, `Login Reviewer`, `Login Student`) — token otomatis tersimpan ke environment.
4. Jalankan endpoint lain satu per satu atau lewat **Collection Runner**. Seluruh endpoint `List` otomatis mengisi variable (`course_id`, `pending_course_id`, `session_code`, `thread_id`, `certificate_id`, `student_id`, `department_id`, `notification_id`).
5. Untuk request `POST/PUT/PATCH/DELETE`, header `Origin` sudah otomatis diset agar lolos proteksi CSRF/Origin backend.
