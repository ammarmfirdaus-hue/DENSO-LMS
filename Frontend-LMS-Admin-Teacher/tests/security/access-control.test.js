import assert from 'node:assert/strict';
import { test } from '@jest/globals';
import {
  canAccessAdminManagement,
  canAccessStaffPortal,
  canManageUsers,
  hasPermission,
  resolveRoleLabel,
} from '../../src/utils/access-control.js';

// Verifies hasPermission enforces RBAC arrays, empty lists, and missing user.
test('hasPermission enforces RBAC arrays, empty lists, and missing user', () => {
  assert.equal(hasPermission(null, 'courses.view'), false);
  assert.equal(hasPermission({ role: 'teacher' }, []), true);
  assert.equal(hasPermission({ role: 'admin' }, 'roles.manage'), true);
  assert.equal(hasPermission({ role: 'teacher' }, 'roles.manage'), false);
  assert.equal(
    hasPermission({ role: 'teacher', permissions: ['courses.view'] }, ['grades.view', 'courses.view']),
    true
  );
  assert.equal(hasPermission({ role: 'teacher', permissions: ['courses.view'] }, 'roles.manage'), false);
});

// Verifies canAccessStaffPortal checks explicit flag and falls back.
test('canAccessStaffPortal checks explicit flag and falls back', () => {
  assert.equal(canAccessStaffPortal(null), false);
  assert.equal(canAccessStaffPortal({ role: 'student', canAccessStaffPortal: true }), true);
  assert.equal(canAccessStaffPortal({ role: 'teacher', canAccessStaffPortal: false }), false);
  assert.equal(canAccessStaffPortal({ role: 'admin' }), true);
  assert.equal(canAccessStaffPortal({ role: 'teacher' }), true);
  assert.equal(canAccessStaffPortal({ role: 'student' }), false);
});

// Verifies resolveRoleLabel maps known role keys and handles fallback.
test('resolveRoleLabel maps known role keys and handles fallback', () => {
  assert.equal(resolveRoleLabel('admin'), 'Administrator');
  assert.equal(resolveRoleLabel('teacher'), 'Teacher');
  assert.equal(resolveRoleLabel('reviewer'), 'Reviewer');
  assert.equal(resolveRoleLabel('student'), 'Student');
  assert.equal(resolveRoleLabel('custom'), 'custom');
  assert.equal(resolveRoleLabel(''), '-');
});

// Verifies canAccessAdminManagement and canManageUsers support roles.
test('canAccessAdminManagement and canManageUsers support roles', () => {
  assert.equal(canAccessAdminManagement('admin'), true);
  assert.equal(canAccessAdminManagement('teacher'), false);
  assert.equal(canAccessAdminManagement({ role: 'reviewer', permissions: ['roles.manage'] }), true);
  assert.equal(canManageUsers('admin'), true);
  assert.equal(canManageUsers('teacher'), true);
  assert.equal(canManageUsers('student'), false);
  assert.equal(canManageUsers({ role: 'reviewer', permissions: ['users.view'] }), true);
});
