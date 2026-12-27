// Jest global setup: loads the isolated security-test environment and closes DB/store connections after the run.
const { afterAll } = require('@jest/globals');
require('./security-test-helpers');
const quizStore = require('../../src/services/quiz-store');
const studentAuth = require('../../src/services/student-auth');

// Close quiz store and student-auth pools after all tests to avoid open handles.
afterAll(async () => {
  await quizStore.closeQuizStore().catch(() => {});
  await studentAuth.closeStudentAuthPool().catch(() => {});
});
