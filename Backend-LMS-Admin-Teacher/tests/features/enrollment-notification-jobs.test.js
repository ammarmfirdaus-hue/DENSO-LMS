require('../helpers/security-test-helpers');
const assert = require('node:assert/strict');
const { test } = require('@jest/globals');

// Verifies enrollments_decision job handler approves enrollment and sends.
test('enrollments_decision job handler approves enrollment and sends', async () => {
  let enrollmentDecided = false;
  let notificationInserted = false;

  const fakeEnrollmentsService = {
    decideEnrollmentRequest: async ({ requestId, action, adminNpk }) => {
      enrollmentDecided = true;
      assert.equal(requestId, 42);
      assert.equal(action, 'approved');
      assert.equal(adminNpk, 'DLS-DEMO-ADM-001');
      return {
        studentNpk: 'DLS-DEMO-STU-100',
        studentName: 'Budi Santoso',
        courseCode: 'MOD-039',
        courseTitle: 'Modul Operasional 039',
      };
    },
  };

  const fakePool = {
    request() {
      const inputs = {};
      return {
        input(name, _type, value) {
          inputs[name] = value;
          return this;
        },
        async query(statement) {
          if (statement.includes('INSERT INTO dbo.lms_notifications')) {
            notificationInserted = true;
            assert.equal(inputs.npk, 'DLS-DEMO-STU-100');
            return { recordset: [{ notification_id: 888 }] };
          }
          return { recordset: [] };
        },
      };
    },
  };

  let handlerModule;
  jest.isolateModules(() => {
    jest.doMock('../../src/config/database', () => ({
      sql: { VarChar: () => {}, NVarChar: () => {}, BigInt: 'BigInt' },
      pool: fakePool,
    }));
    jest.doMock('../../src/services/course-enrollments', () => fakeEnrollmentsService);
    jest.doMock('../../src/services/events/notification-events', () => ({ publishNotificationEvent: () => {} }));
    handlerModule = require('../../src/services/jobs/enrollment-job-handler');
  });

  let registeredHandler = null;
  handlerModule.registerEnrollmentJobHandler((type, handler) => {
    if (type === 'enrollments_decision') registeredHandler = handler;
  });

  assert.ok(registeredHandler, 'Handler enrollments_decision must be registered');

  const resultMessage = await registeredHandler(
    { requestId: 42, action: 'approved', note: 'Disetujui untuk kelas perbaikan' },
    { ownerRole: 'admin', ownerNpk: 'DLS-DEMO-ADM-001', jobId: 123 }
  );

  assert.equal(resultMessage, 'Akses untuk Budi Santoso (MOD-039) disetujui.');
  assert.ok(enrollmentDecided, 'decideEnrollmentRequest must be called');
  assert.ok(notificationInserted, 'Notification record must be inserted');
});
