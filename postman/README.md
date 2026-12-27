# DENSO-LMS Postman Collection & Environment

Official Postman collection aligned with the latest DENSO-LMS schema, routes, and seed dataset.

## Files
- `DENSO-LMS-Backend.postman_collection.json` — 17 domain folders (`Health`, `Auth`, `Dashboard`, `Courses & Review`, `Forum Diskusi`, `Quizzes`, `Enrollments`, `Grades`, `Certificates & Awards`, `Users & Org Units`, `Reviewers`, `Roles & RBAC`, `Notifications`, `Live Support Chat`, `Material Workflow`, `Jobs & Settings`, `Student PHP Portal Smoke`).
- `DENSO-LMS-Local.postman_environment.json` — Pre-configured local environment variables with seeded demo accounts and automatic ID capture.

## Default Seed Accounts (password = birth date `YYYY-MM-DD`)
| Role | NPK | Password | Name | Email |
| :--- | :--- | :--- | :--- | :--- |
| Admin | `100001` | `1988-04-12` | Hendra Wijaya | `hendra.wijaya@denso-lms.co.id` |
| Reviewer | `200001` | `1991-08-23` | Rini Kusumawardani | `rini.kusuma@denso-lms.co.id` |
| Teacher | `300001` | `1989-11-05` | Raka Pratama | `raka.pratama@denso-lms.co.id` |
| Student | `400001` | `1995-03-14` | Dina Rahmawati | `dina.rahmawati@denso-lms.co.id` |

## Quick Start
1. Import both `.json` files into Postman.
2. Select the **`DENSO-LMS - Local Environment`** environment.
3. Execute **`02 - Authentication & Session`** (`Login Admin`, `Login Teacher`, `Login Reviewer`, `Login Student`) to capture tokens automatically.
4. Run downstream requests individually or via **Collection Runner**; list endpoints populate `course_id`, `pending_course_id`, `session_code`, `thread_id`, `certificate_id`, `student_id`, `department_id`, and `notification_id`.
5. `POST`/`PUT`/`PATCH`/`DELETE` requests include the `Origin` header required by backend CSRF/origin checks.
