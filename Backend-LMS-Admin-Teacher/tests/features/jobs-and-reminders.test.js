// Unit tests for mandatory-course-reminder and recertification background job workers.
const mockMssqlQuery = jest.fn();
const mockStudentQuery = jest.fn();
const mockPublish = jest.fn();
const mockLog = jest.fn();
const mockPool = {
  connected: true,
  request: jest.fn(() => {
    const req = {
      input: jest.fn(() => req),
      query: mockMssqlQuery,
    };
    return req;
  }),
};
let mockStudentPool = { query: mockStudentQuery };

jest.mock('../../src/config/database', () => ({
  sql: { VarChar: () => 'VarChar', NVarChar: () => 'NVarChar', Int: 'Int', BigInt: 'BigInt' },
  pool: mockPool,
}));
jest.mock('../../src/services/student-auth', () => ({
  getStudentManagementPool: () => mockStudentPool,
}));
jest.mock('../../src/services/events/notification-events', () => ({
  publishNotificationEvent: (...args) => mockPublish(...args),
}));
jest.mock('../../src/services/app-logger', () => ({
  logAppEvent: (...args) => mockLog(...args),
}));

const { processMandatoryCourseReminders } = require('../../src/services/jobs/mandatory-course-reminder');
const {
  processExpiringCertificates,
  startRecertificationWorker,
} = require('../../src/services/jobs/recertification-job');

describe('mandatory-course-reminder & recertification jobs', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPool.connected = true;
    mockStudentPool = { query: mockStudentQuery };
  });

  test('mandatory reminder returns early when pools unavailable or query fails', async () => {
    mockPool.connected = false;
    await expect(processMandatoryCourseReminders()).resolves.toEqual({ processed: 0, notified: 0 });

    mockPool.connected = true;
    mockStudentPool = null;
    await expect(processMandatoryCourseReminders()).resolves.toEqual({ processed: 0, notified: 0 });

    mockStudentPool = { query: mockStudentQuery };
    mockStudentQuery.mockRejectedValueOnce(new Error('mysql down'));
    await expect(processMandatoryCourseReminders()).resolves.toEqual({ processed: 0, notified: 0 });
  });

  test('mandatory reminder skips invalid rows, respects cooldown, and notifies valid rows', async () => {
    mockStudentQuery.mockResolvedValueOnce([
      [
        { student_npk: '', course_code: 'C1', course_title: 'Skip' },
        { student_npk: '400001', course_code: 'DX-01', course_title: 'Already Sent', progress_percent: 40 },
        { student_npk: '400002', course_code: 'DX-02', course_title: 'ISO 9001', progress_percent: 120 },
        { student_npk: '400003', course_code: 'DX-03', course_title: 'Fail Insert', progress_percent: 10 },
      ],
    ]);
    // DX-01 cooldown hit, DX-02 miss + insert ok, DX-03 miss + insert throws
    mockMssqlQuery
      .mockResolvedValueOnce({ recordset: [{ notification_id: 1 }] })
      .mockResolvedValueOnce({ recordset: [] })
      .mockResolvedValueOnce({ rowsAffected: [1] })
      .mockResolvedValueOnce({ recordset: [] })
      .mockRejectedValueOnce(new Error('insert failed'));

    const res = await processMandatoryCourseReminders({ minEnrollDays: 2, cooldownDays: 5 });
    expect(res).toEqual({ processed: 4, notified: 1 });
    expect(mockPublish).toHaveBeenCalledWith({
      roles: ['student'],
      recipientNpk: '400002',
      type: 'notification_created',
      showPopup: false,
    });
    expect(mockLog).toHaveBeenCalledWith(expect.objectContaining({ action: 'COURSE_REMINDER' }));
  });

  test('recertification job handles disconnected pool, expiring & expired certs, and errors', async () => {
    mockPool.connected = false;
    await expect(processExpiringCertificates(30)).resolves.toEqual({ processed: 0 });

    mockPool.connected = true;
    const past = new Date(Date.now() - 86400000).toISOString();
    const future = new Date(Date.now() + 86400000 * 10).toISOString();
    mockMssqlQuery
      .mockResolvedValueOnce({
        recordset: [
          { certificate_id: 1, student_npk: '400001', title: 'Expired Cert', expires_at: past },
          { certificate_id: 2, student_npk: '400002', title: 'Upcoming Cert', expires_at: future },
          { certificate_id: 3, student_npk: '400003', title: 'Broken Cert', expires_at: future },
        ],
      })
      .mockResolvedValueOnce({ rowsAffected: [1] })
      .mockResolvedValueOnce({ rowsAffected: [1] })
      .mockResolvedValueOnce({ rowsAffected: [1] })
      .mockResolvedValueOnce({ rowsAffected: [1] })
      .mockRejectedValueOnce(new Error('db fail'));

    const res = await processExpiringCertificates(30);
    expect(res).toEqual({ processed: 3, notified: 2 });
    expect(mockPublish).toHaveBeenCalledTimes(2);
    expect(mockLog).toHaveBeenCalledWith(expect.objectContaining({ action: 'RECERTIFICATION' }));

    const stop = startRecertificationWorker(1000);
    expect(typeof stop).toBe('function');
    stop();
  });
});
