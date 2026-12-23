# Student LMS UI/UX Design References

**Status:** **53 / 53** gambar referensi berhasil diunduh (0 gagal) dan tersusun rapi sesuai halaman Student di `NATIVE-LMS-Student/Views/`.

Semua referensi berfokus pada sisi **Student saja** (bukan admin/teacher) dengan prinsip UX bersih, minim distraksi, dan mudah dipahami pemula (*zero clutter*).

## Ringkasan Folder per Section

| Folder | Jumlah File | Halaman Terkait di Repo | Fokus UX |
| --- | :---: | --- | --- |
| `01-login-auth/` | 3 | `Views/Auth/DX_LMS_M_Auth_Login.php`, `Logout_Confirm.php` | Navigasi masuk ringkas, light/dark entry bersih |
| `02-dashboard-home/` | 15 | `Views/Student/Dashboard/DX_LMS_T_Student_Dashboard.php` | Beranda siswa, *Continue Learning*, kartu progres & jadwal |
| `03-course-catalog/` | 5 | `Views/Student/Courses/DX_LMS_M_Student_Course.php`, `Filters.php`, `Course_Access.php` | Grid katalog kursus, sidebar kategori, filter tag |
| `04-course-detail/` | 4 | `Views/Student/Courses/DX_LMS_M_Student_Course_Detail.php` | Struktur unit/modul, *learning path*, tab kurikulum |
| `05-lesson-player/` | 5 | `Views/Student/Learning/DX_LMS_T_Student_Learning.php` | Video player fokus, subtitel/transkrip, blok bacaan & audio |
| `06-quiz-assessment/` | 5 | `Views/Student/Learning/DX_LMS_T_Student_Quiz.php` | Kuis pilihan ganda bersih, aturan ujian, aktivitas interaktif |
| `07-grades-certificates/` | 5 | `Views/Student/Grades/DX_LMS_T_Student_Nilai.php` | Pratinjau sertifikat, status lulus, galeri & verifikasi |
| `08-history-activity/` | 4 | `Views/Student/History/DX_LMS_T_Student_Riwayat.php`, `Riwayat_Detail.php` | Progres visual, riwayat siklus pelatihan, jadwal event |
| `09-forum-discussion/` | 3 | `Views/Student/Forum/DX_LMS_T_Student_Forum_*.php` | Komunitas belajar, kartu Q&A/umpan balik |
| `10-notifications-profile/` | 4 | `Views/Student/Notifications/*`, `Profile/*` | Profil siswa, kalender pengingat tenggat, badge & share |

## Sumber Referensi

- **Frappe LMS** (open-source, ultra-minimalis): `https://github.com/frappe/lms`
- **Seminar LMS** (light & dark UI bersih): `https://github.com/tailthemes/seminar`
- **SkyLearn & Django LMS** (open-source dashboard): `https://github.com/SkyCascade/SkyLearn`, `https://github.com/adilmohak/django-lms`
- **Google Classroom** (struktur unit & progres yang intuitif): `https://edu.google.com/workspace-for-education/products/classroom/`
- **LearnWorlds** (learner area, katalog, video player interaktif, quiz, sertifikat, profil): `https://www.learnworlds.com/product/features/learner-area/`
- **Behance** (kumpulan desain Student LMS dashboard & community): `https://www.behance.net/search/projects?search=lms+student+dashboard`

## Catatan

- `dribbble.com` dilewati karena proteksi `AWS WAF challenge`.
- Gunakan folder `design/` ini sebagai acuan visual saat meredesain atau merapikan tampilan **Student** di `NATIVE-LMS-Student/`.
