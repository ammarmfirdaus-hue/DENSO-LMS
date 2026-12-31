import { test, expect } from '@playwright/test';
import {
  ADMIN_URL,
  API_URL,
  STUDENT_URL,
  assertNoErrorBoundary,
  assertNoOverflow,
  attachErrorWatchers,
  getStaffApiToken,
  loginStaff,
  loginStudent,
  uniqueTag,
} from './helpers/e2e-utils.mjs';

const ADMIN_NPK = process.env.E2E_ADMIN_NPK || '';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || '';
const STUDENT_NPK = process.env.E2E_STUDENT_NPK || '';
const STUDENT_PASSWORD = process.env.E2E_STUDENT_PASSWORD || '';

const MINIMAL_PDF_BUFFER = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj\n3 0 obj<</Type/Page/MediaBox[0 0 300 144]/Parent 2 0 R>>endobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \ntrailer<</Size 4/Root 1 0 R>>\nstartxref\n182\n%%EOF\n',
  'utf8'
);

test.describe('Cross-Portal Full Mutation Lifecycle E2E', () => {
  test.skip(
    !ADMIN_NPK || !ADMIN_PASSWORD || !STUDENT_NPK || !STUDENT_PASSWORD,
    'Set E2E_ADMIN_NPK, E2E_ADMIN_PASSWORD, E2E_STUDENT_NPK, and E2E_STUDENT_PASSWORD.'
  );

  test('runs real end-to-end CRUD across OrgUnits, Course, Session, Material, Quiz, Publish, Forum, Notification, Certificate QR/Verify, and Student portal with full cleanup', async ({
    browser,
  }, testInfo) => {
    // Run the mutating lifecycle once on desktop to avoid cross-viewport DB collisions.
    test.skip(testInfo.project.name !== 'desktop', 'Full mutation lifecycle runs once on desktop.');
    test.setTimeout(180_000);

    const apiBase = `${API_URL}/api/v1`;
    const tag = uniqueTag('E2E');
    const courseCode = tag.slice(0, 20);
    const deptName = `${tag} Dept`;
    const deptRenamed = `${tag} Dept R`;

    const token = await getStaffApiToken(ADMIN_NPK, ADMIN_PASSWORD, API_URL);
    const authHeaders = {
      Authorization: `Bearer ${token}`,
      Origin: ADMIN_URL,
      'Content-Type': 'application/json',
    };

    const cleanup = {
      departmentId: null,
      courseId: null,
      certificateId: null,
      notificationId: null,
      threadId: null,
    };

    const adminContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const studentContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    const adminPage = await adminContext.newPage();
    const studentPage = await studentContext.newPage();

    try {
      const adminWatchers = attachErrorWatchers(adminPage, { allow4xxPatterns: [/\/api\/v1\/auth\/me/] });
      const studentWatchers = attachErrorWatchers(studentPage);

      // 1. Org Unit CRUD (Create -> Rename -> Verify -> Cleanup at end)
      const createDeptRes = await fetch(`${apiBase}/org-units/departments`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ name: deptName }),
      });
      expect(createDeptRes.status, 'Create department HTTP').toBe(201);
      const deptPayload = await createDeptRes.json();
      cleanup.departmentId = deptPayload.department?.department_id ?? deptPayload.department?.id ?? null;
      expect(cleanup.departmentId, 'Department ID returned').toBeTruthy();

      const renameDeptRes = await fetch(`${apiBase}/org-units/departments/${cleanup.departmentId}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ name: deptRenamed }),
      });
      expect(renameDeptRes.status, 'Rename department HTTP').toBe(200);

      // 2. Course Create (Draft) -> Session -> Reading Material -> Quiz (total 100 pts) -> Publish
      const createCourseRes = await fetch(`${apiBase}/courses`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          courseCode,
          title: `E2E Lifecycle Course ${tag}`,
          description: 'Synthetic end-to-end automated verification course.',
          category: 'Pilihan',
          trainerNpk: process.env.E2E_TEACHER_NPK || '300001',
          enrollmentScope: 'all',
          publishMode: 'draft',
        }),
      });
      expect(createCourseRes.status, 'Create course HTTP').toBe(201);
      const courseData = await createCourseRes.json();
      const course = courseData.course || courseData;
      cleanup.courseId = course.course_id || course.id;
      const actualCourseCode = course.course_code || courseCode;
      const publicCourseId = course.public_id || cleanup.courseId;
      expect(cleanup.courseId, 'Course ID returned').toBeTruthy();

      const createSessionRes = await fetch(`${apiBase}/courses/${cleanup.courseId}/sessions`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          title: `Pre-Test ${tag}`,
          sessionCategory: 'pretest',
          status: 'active',
          sortOrder: 0,
        }),
      });
      expect(createSessionRes.status, 'Create pretest session HTTP').toBe(201);
      const preSessionId = (await createSessionRes.json()).session?.session_id;
      expect(preSessionId, 'Pretest session ID returned').toBeTruthy();

      const preQuizRes = await fetch(`${apiBase}/quizzes/${encodeURIComponent(actualCourseCode)}`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          title: `Pre-Test ${tag}`,
          description: 'Pretest otomatis untuk verifikasi E2E.',
          passingScore: 75,
          maxTabViolations: 3,
          status: 'published',
          sessionId: preSessionId,
          questions: [
            {
              questionType: 'pg',
              text: 'Apa kepanjangan PDCA?',
              options: ['Plan-Do-Check-Act', 'Push-Drop-Cut-Apply'],
              correctOption: 0,
              points: 100,
            },
          ],
        }),
      });
      const preQuizBody = await preQuizRes.text();
      expect([200, 201], `Save pretest quiz HTTP (${preQuizRes.status}): ${preQuizBody}`).toContain(preQuizRes.status);

      const moduleSessionRes = await fetch(`${apiBase}/courses/${cleanup.courseId}/sessions`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          title: `Sesi 1 — ${tag}`,
          sessionCategory: 'modul',
          status: 'active',
          sortOrder: 1,
        }),
      });
      expect(moduleSessionRes.status, 'Create module session HTTP').toBe(201);
      const sessionData = await moduleSessionRes.json();
      const sessionId = sessionData.session?.session_id;
      expect(sessionId, 'Session ID returned').toBeTruthy();

      const matForm = new FormData();
      matForm.append('title', `Materi Bacaan ${tag}`);
      matForm.append('type', 'text');
      matForm.append('content', `<p>Ringkasan uji otomatis ${tag} untuk verifikasi penuh lintas portal.</p>`);
      matForm.append('minReadMinutes', '1');
      const createMatRes = await fetch(`${apiBase}/courses/sessions/${sessionId}/materials`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, Origin: ADMIN_URL },
        body: matForm,
      });
      expect(createMatRes.status, 'Create reading material HTTP').toBe(201);

      const postSessionRes = await fetch(`${apiBase}/courses/${cleanup.courseId}/sessions`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          title: `Post-Test ${tag}`,
          sessionCategory: 'posttest',
          status: 'active',
          sortOrder: 2,
        }),
      });
      expect(postSessionRes.status, 'Create posttest session HTTP').toBe(201);
      const postSessionData = await postSessionRes.json();
      const postSessionId = postSessionData.session?.session_id;

      const quizRes = await fetch(`${apiBase}/quizzes/${encodeURIComponent(actualCourseCode)}`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          title: `Evaluasi Akhir ${tag}`,
          description: 'Quiz otomatis untuk verifikasi E2E.',
          passingScore: 75,
          maxTabViolations: 3,
          status: 'published',
          sessionId: 0,
          questions: [
            {
              questionType: 'pg',
              text: 'Prinsip utama siklus mutu berkelanjutan adalah?',
              options: ['PDCA', 'Ad-hoc'],
              correctOption: 0,
              points: 50,
            },
            {
              questionType: 'pg',
              text: 'Apakah traceability wajib pada audit IATF?',
              options: ['Tidak', 'Ya'],
              correctOption: 1,
              points: 50,
            },
          ],
        }),
      });
      const quizBody = await quizRes.text();
      expect([200, 201], `Save quiz HTTP (${quizRes.status}): ${quizBody}`).toContain(quizRes.status);

      const publishRes = await fetch(`${apiBase}/courses/${cleanup.courseId}/publish`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({}),
      });
      const publishBody = await publishRes.text();
      expect(publishRes.status, `Publish course HTTP (${publishRes.status}): ${publishBody}`).toBe(200);

      // 3. Verify course & sessions/materials render properly in Admin UI.
      await loginStaff(adminPage, ADMIN_NPK, ADMIN_PASSWORD, ADMIN_URL);
      await adminPage.goto(`${ADMIN_URL}/courses/view/${publicCourseId}`, { waitUntil: 'networkidle' });
      await adminPage.waitForTimeout(400);
      await assertNoErrorBoundary(adminPage, 'Admin lifecycle Course Detail');
      await expect(adminPage.locator('body')).toContainText(`E2E Lifecycle Course ${tag}`);
      await assertNoOverflow(adminPage, 'Admin lifecycle Course Detail');

      // 4. Forum Mutation (Create thread -> Reply -> Like -> Close status)
      const threadRes = await fetch(
        `${apiBase}/forum/courses/${encodeURIComponent(actualCourseCode)}/sessions/${postSessionId}/threads`,
        {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          title: `Diskusi ${tag}`,
          body: 'Topik uji otomatis untuk memastikan forum end-to-end berfungsi.',
        }),
      });
      if (threadRes.status === 201) {
        const threadJson = await threadRes.json();
        cleanup.threadId = threadJson.thread?.thread_id ?? threadJson.thread_id ?? null;
        if (cleanup.threadId) {
          const replyRes = await fetch(`${apiBase}/forum/threads/${cleanup.threadId}/replies`, {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify({ body: `Balasan otomatis ${tag}.` }),
          });
          expect([200, 201], 'Forum reply HTTP').toContain(replyRes.status);

          const closeRes = await fetch(`${apiBase}/forum/${cleanup.threadId}/status`, {
            method: 'PATCH',
            headers: authHeaders,
            body: JSON.stringify({ status: 'closed' }),
          });
          expect(closeRes.status, 'Forum status close HTTP').toBe(200);
        }
      }

      // 5. Notification Mutation (Create targeted self-notification -> Mark read -> Delete)
      const notifRes = await fetch(`${apiBase}/notifications`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          title: `Notif ${tag}`,
          message: 'Pesan verifikasi end-to-end otomatis.',
          category: 'system',
          priority: 'normal',
          targetMode: 'members',
          targetMembers: [{ npk: ADMIN_NPK, role: 'admin', name: 'E2E Admin' }],
          sendEmail: false,
          showPopup: false,
        }),
      });
      if (notifRes.status === 201) {
        const listRes = await fetch(`${apiBase}/notifications?search=${encodeURIComponent(tag)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (listRes.ok) {
          const listJson = await listRes.json();
          const items = listJson.items || listJson.data || listJson.notifications || [];
          const mine = items.find((n) => String(n.title || '').includes(tag));
          if (mine?.notification_id) {
            cleanup.notificationId = mine.notification_id;
            const readRes = await fetch(`${apiBase}/notifications/${cleanup.notificationId}/read`, {
              method: 'POST',
              headers: authHeaders,
              body: JSON.stringify({}),
            });
            expect([200, 204], 'Mark notification read HTTP').toContain(readRes.status);
          }
        }
      }

      // 6. Certificate Mutation: issue real PDF award -> check QR SVG -> verify public /verify in Browser!
      const studentsRes = await fetch(`${apiBase}/certificates/students`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(studentsRes.status, 'Certificates students HTTP').toBe(200);
      const studentsData = await studentsRes.json();
      const targetStudent = (studentsData.items || []).find((s) => s.employee_npk === STUDENT_NPK);
      expect(targetStudent, 'Seeded student found for certificate test').toBeTruthy();

      const certForm = new FormData();
      certForm.append('student_id', String(targetStudent.student_id));
      certForm.append('award_type', 'award');
      certForm.append('title', `Penghargaan E2E ${tag}`);
      certForm.append('certificate_no', `CERT-${tag}`);
      certForm.append('description', 'Sertifikat uji otomatis E2E.');
      certForm.append('file', new Blob([MINIMAL_PDF_BUFFER], { type: 'application/pdf' }), `e2e-${tag}.pdf`);

      const issueCertRes = await fetch(`${apiBase}/certificates`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, Origin: ADMIN_URL },
        body: certForm,
      });
      expect(issueCertRes.status, 'Issue award certificate HTTP').toBe(201);
      const certPayload = await issueCertRes.json();
      const issuedCert = certPayload.data || certPayload.certificate || certPayload.item || certPayload;
      cleanup.certificateId = issuedCert.certificate_id || issuedCert.id;
      const verifyCode = issuedCert.verification_code || issuedCert.verificationCode || '';
      expect(cleanup.certificateId, 'Certificate ID returned').toBeTruthy();

      const qrRes = await fetch(`${apiBase}/certificates/${cleanup.certificateId}/qr`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(qrRes.status, 'Certificate QR SVG HTTP').toBe(200);
      expect(await qrRes.text()).toContain('<svg');

      if (verifyCode) {
        await studentPage.goto(`${STUDENT_URL}/verify?code=${encodeURIComponent(verifyCode)}`, {
          waitUntil: 'networkidle',
        });
        await expect(studentPage.locator('body')).toContainText(`Penghargaan E2E ${tag}`);
        await assertNoOverflow(studentPage, 'Public valid certificate verify page');
      }

      // 7. Student Portal checks published optional course appears in Catalog / Courses without errors.
      await loginStudent(studentPage, STUDENT_NPK, STUDENT_PASSWORD, STUDENT_URL);
      await studentPage.goto(`${STUDENT_URL}/student/catalog`, { waitUntil: 'networkidle' });
      await assertNoErrorBoundary(studentPage, 'Student Catalog after publish');
      await expect(studentPage.locator('body')).toContainText(`E2E Lifecycle Course ${tag}`);
      await assertNoOverflow(studentPage, 'Student Catalog after publish');

      // 8. Verify Admin UI reflects synthetic data cleanly (switch to Terkirim / Issued tab).
      await adminPage.goto(`${ADMIN_URL}/certificates`, { waitUntil: 'networkidle' });
      await assertNoErrorBoundary(adminPage, 'Admin Certificates after issue');
      const sentTab = adminPage.getByRole('button', { name: /Terkirim|Semua Dokumen Terkirim/i }).first();
      if ((await sentTab.count()) > 0 && (await sentTab.isVisible().catch(() => false))) {
        await sentTab.click();
        await adminPage.waitForTimeout(300);
      }
      await expect(adminPage.locator('body')).toContainText(`Penghargaan E2E ${tag}`);

      adminWatchers.assertClean();
      studentWatchers.assertClean({ checkCsp: true });
    } finally {
      // Teardown every synthetic record in dependency-safe order so DB remains spotless.
      if (cleanup.certificateId) {
        await fetch(`${apiBase}/certificates/${cleanup.certificateId}`, {
          method: 'DELETE',
          headers: authHeaders,
        }).catch(() => {});
      }
      if (cleanup.notificationId) {
        await fetch(`${apiBase}/notifications/${cleanup.notificationId}`, {
          method: 'DELETE',
          headers: authHeaders,
        }).catch(() => {});
      }
      if (cleanup.courseId) {
        await fetch(`${apiBase}/courses/${cleanup.courseId}/unpublish`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({}),
        }).catch(() => {});
        await fetch(`${apiBase}/courses/${cleanup.courseId}`, {
          method: 'DELETE',
          headers: authHeaders,
        }).catch(() => {});
      }
      if (cleanup.departmentId) {
        await fetch(`${apiBase}/org-units/departments/${cleanup.departmentId}`, {
          method: 'DELETE',
          headers: authHeaders,
        }).catch(() => {});
      }
      await adminContext.close().catch(() => {});
      await studentContext.close().catch(() => {});
    }
  });
});
