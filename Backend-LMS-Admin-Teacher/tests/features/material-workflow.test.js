// Material workflow rules tests: submission edit permission matrix and reviewer validation schemas.
const assert = require('node:assert/strict');
const { test } = require('@jest/globals');
const { getSubmissionEditDecision } = require('../../src/services/material-workflow-rules');
const { reviewerSchema, reviewerUpdateSchema } = require('../../src/services/reviewer-rules');

// Edit decisions follow role/status rules: owners may edit rejected items, admins may edit pending/rejected, finals are locked.
test('material edit permissions use the production workflow rules', async () => {
  const cases = [
    ['teacher owns rejected submission', { userRole: 'teacher', isSubmitter: true, status: 'rejected' }, { allowed: true }],
    ['teacher owns pending admin submission', { userRole: 'teacher', isSubmitter: true, status: 'pending_admin' }, { allowed: false, code: 'CANNOT_EDIT_PENDING_APPROVAL' }],
    ['teacher owns pending reviewer submission', { userRole: 'teacher', isSubmitter: true, status: 'pending_review' }, { allowed: false, code: 'CANNOT_EDIT_IN_REVIEW' }],
    ['teacher owns approved submission', { userRole: 'teacher', isSubmitter: true, status: 'approved' }, { allowed: false, code: 'CANNOT_EDIT_FINAL' }],
    ['teacher owns published submission', { userRole: 'teacher', isSubmitter: true, status: 'published' }, { allowed: false, code: 'CANNOT_EDIT_FINAL' }],
    ['teacher tries another submitter material', { userRole: 'teacher', isSubmitter: false, status: 'rejected' }, { allowed: false, code: 'FORBIDDEN' }],
    ['admin edits pending admin submission', { userRole: 'admin', isSubmitter: false, status: 'pending_admin' }, { allowed: true }],
    ['admin edits rejected submission', { userRole: 'admin', isSubmitter: false, status: 'rejected' }, { allowed: true }],
    ['admin cannot edit during review', { userRole: 'admin', isSubmitter: false, status: 'pending_review' }, { allowed: false, code: 'CANNOT_EDIT_IN_REVIEW' }],
    ['admin cannot edit final submission', { userRole: 'admin', isSubmitter: false, status: 'published' }, { allowed: false, code: 'CANNOT_EDIT_FINAL' }],
    ['unexpected workflow status is denied', { userRole: 'teacher', isSubmitter: true, status: 'archived' }, { allowed: false, code: 'INVALID_STATUS' }],
    ['non-editor role is denied', { userRole: 'student', isSubmitter: true, status: 'rejected' }, { allowed: false, code: 'FORBIDDEN' }]
  ];

  for (const [_name, input, expected] of cases) {
    assert.deepEqual(getSubmissionEditDecision(input), expected);
  }
});

// Reviewer schemas normalize emails, enforce password strength, and reject invalid statuses on update.
test('reviewer creation and update use production validation schemas', async () => {
  await (async () => {
    const parsed = reviewerSchema.safeParse({
      npk: 'REV-001', fullname: 'Budi Santoso', email: 'BUDI@DENSO.CO.ID',
      password: 'StrongPassword123!', department: 'Human Resources', position: 'HRD Manager'
    })();
    assert.equal(parsed.success, true);
    assert.equal(parsed.data.email, 'budi@denso.co.id');
    assert.equal(parsed.data.department, 'Human Resources');
    assert.equal(parsed.data.position, 'HRD Manager');
  });

  await (async () => {
    assert.equal(reviewerSchema.safeParse({ npk: 'REV-002', fullname: 'Siti Aminah', email: 'siti@example.test', password: 'short' }).success, false);
    assert.equal(reviewerSchema.safeParse({ npk: 'REV-003', fullname: 'Ahmad Dahlan', email: 'not-an-email', password: 'SecureLongPassword2026!' }).success, false);
  })();

  await (async () => {
    const parsed = reviewerUpdateSchema.safeParse({ fullname: 'Siti Aminah', email: 'SITI@DENSO.CO.ID', status: 'inactive' });
    assert.equal(parsed.success, true);
    assert.equal(parsed.data.email, 'siti@denso.co.id');
    assert.equal(parsed.data.password, undefined);
    assert.equal(reviewerUpdateSchema.safeParse({ fullname: 'Siti Aminah', email: 'siti@denso.co.id', status: 'root' }).success, false);
  })();
});
