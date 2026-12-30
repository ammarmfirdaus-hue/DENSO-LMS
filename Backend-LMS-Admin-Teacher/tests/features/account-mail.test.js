const assert = require('node:assert/strict');
const { test } = require('@jest/globals');

let lastMessage = null;
jest.mock('nodemailer', () => ({
  createTransport: () => ({
    sendMail: async (message) => {
      lastMessage = message;
    },
  }),
}));
jest.mock('../../src/config/env', () => ({
  SMTP_HOST: 'smtp.example.test',
  SMTP_PORT: 587,
  SMTP_SECURE: 'false',
  SMTP_USER: 'lms@example.test',
  SMTP_PASSWORD: 'test-only-password',
  SMTP_FROM: 'lms@example.test',
}));
const { sendAccountCredentials } = require('../../src/services/mail/account-mail');

// Verifies account email contains the usable password in both plain text.
test('account email contains the usable password in both plain text', async () => {
  lastMessage = null;
  const password = 'Temp<Password>&123!';

  await sendAccountCredentials({
    to: 'student@example.test',
    fullname: 'QA User',
    npk: 'DLS-QA-1',
    role: 'student',
    password,
  });

  assert.match(lastMessage.text, new RegExp(`Kata sandi: ${password.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  assert.match(lastMessage.html, /Kata sandi<\/th>/);
  assert.match(lastMessage.html, /Temp&lt;Password&gt;&amp;123!/);
  assert.doesNotMatch(lastMessage.text, /Gunakan kata sandi yang sebelumnya/);
});

// Verifies account email refuses to send without an actual password.
test('account email refuses to send without an actual password', async () => {
  await assert.rejects(
    sendAccountCredentials({ to: 'student@example.test', fullname: 'QA User', npk: 'DLS-QA-1', role: 'student' }),
    {
      code: 'EMAIL_PASSWORD_REQUIRED',
    }
  );
});
