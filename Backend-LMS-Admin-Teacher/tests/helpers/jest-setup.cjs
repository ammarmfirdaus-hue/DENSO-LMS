require('./security-test-helpers');
const quizStore = require('../../src/services/quiz-store');
const studentAuth = require('../../src/services/student-auth');

afterAll(async () => {
  await quizStore.closeQuizStore().catch(() => {});
  await studentAuth.closeStudentAuthPool().catch(() => {});
});
