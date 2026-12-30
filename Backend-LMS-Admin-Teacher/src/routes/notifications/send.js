const { sql, pool } = require('../../config/database');
const { requirePermission } = require('../../middleware/auth');
const { listActiveStudentRecipients } = require('../../services/student-auth');
const { isMailConfigured } = require('../../services/mail/notification-mail');
const { publishNotificationEvent } = require('../../services/events/notification-events');
const { sendPushToAudience } = require('../../services/web-push');
const {
  notificationInputSchema,
  canSendToRoles,
  canSendToMembers,
  audienceLabel,
  emailBatches,
} = require('../../utils/notification-rules');
const { sendLimiter, trustedWriteOrigin, insertEmailOutboxBatches } = require('./helpers');

// Inserts one notification row for a single recipient member or role broadcast.
async function insertNotificationRow(transaction, { audience, recipientNpk = null, input, actor }) {
  const row = await new sql.Request(transaction)
    .input('audience', sql.VarChar(20), audience)
    .input('recipientNpk', sql.VarChar(50), recipientNpk)
    .input('title', sql.NVarChar(180), input.title)
    .input('message', sql.NVarChar(2000), input.message)
    .input('category', sql.VarChar(30), input.category)
    .input('priority', sql.VarChar(20), input.priority)
    .input('npk', sql.VarChar(50), actor.sub)
    .input('senderRole', sql.VarChar(20), actor.role)
    .input('senderName', sql.NVarChar(150), String(actor.name || actor.sub).slice(0, 150))
    .input('emailRequested', sql.Bit, input.sendEmail)
    .input('showPopup', sql.Bit, input.showPopup)
    .input('imageUrl', sql.NVarChar(500), input.imageUrl || null)
    .query(`INSERT INTO dbo.lms_notifications(audience_role,recipient_npk,title,message,category,priority,sender_npk,sender_role,sender_name,email_requested,show_popup,image_url)
      OUTPUT INSERTED.notification_id,INSERTED.audience_role,INSERTED.recipient_npk
      VALUES(@audience,@recipientNpk,@title,@message,@category,@priority,@npk,@senderRole,@senderName,@emailRequested,@showPopup,@imageUrl)`);
  return row.recordset[0];
}

function validateSendAuthorization(req, input) {
  if (input.targetMode === 'members') {
    if (!input.targetMembers || input.targetMembers.length === 0) {
      return { status: 400, code: 'INVALID_INPUT', message: 'Pilih setidaknya satu anggota penerima.' };
    }
    if (!canSendToMembers(req.user.role, input.targetMembers)) {
      return { status: 403, code: 'FORBIDDEN', message: 'Teacher hanya dapat mengirim notifikasi kepada Student.' };
    }
  } else {
    const targetRoles = [...new Set(input.targetRoles)];
    if (!targetRoles.length)
      return { status: 400, code: 'INVALID_INPUT', message: 'Pilih setidaknya satu role penerima.' };
    if (!canSendToRoles(req.user.role, targetRoles)) {
      return { status: 403, code: 'FORBIDDEN', message: 'Teacher hanya dapat mengirim notifikasi kepada Student.' };
    }
  }
  if (input.sendEmail && !isMailConfigured()) {
    return { status: 503, code: 'EMAIL_UNAVAILABLE', message: 'SMTP belum dikonfigurasi; notifikasi belum dikirim.' };
  }
  return null;
}

async function collectRoleEmailRecipients(targetRoles) {
  const recipients = [];
  if (targetRoles.includes('student')) {
    recipients.push(...(await listActiveStudentRecipients(5001)));
  }
  const employeeRoles = targetRoles.filter((role) => role === 'admin' || role === 'teacher');
  if (employeeRoles.length) {
    const employeeQuery = pool.request();
    const roleParameters = employeeRoles.map((role, index) => {
      employeeQuery.input(`role${index}`, sql.VarChar(20), role);
      return `@role${index}`;
    });
    const employees = await employeeQuery.query(`SELECT TOP (5001) employee_npk AS npk,fullname,email,role
      FROM dbo.employee_accounts WHERE status='active' AND role IN (${roleParameters.join(',')})
        AND email IS NOT NULL AND LTRIM(RTRIM(email))<>'' ORDER BY employee_npk`);
    recipients.push(
      ...employees.recordset.map((row) => ({ npk: row.npk, fullname: row.fullname, email: row.email, role: row.role }))
    );
  }
  return emailBatches(recipients);
}

async function insertMembersSequential(transaction, req, input, members, idx = 0, acc = []) {
  if (idx >= members.length) return acc;
  const member = members[idx];
  const inserted = await insertNotificationRow(transaction, {
    audience: member.role || 'student',
    recipientNpk: String(member.npk),
    input,
    actor: req.user,
  });
  acc.push({ ...inserted, member });
  return insertMembersSequential(transaction, req, input, members, idx + 1, acc);
}

async function handleMembersBroadcast(transaction, req, input) {
  const emailRecipients = input.sendEmail ? emailBatches(input.targetMembers.filter((m) => Boolean(m.email))) : [];
  if (emailRecipients.length >= 5001) {
    await transaction.rollback().catch(() => {});
    return {
      status: 413,
      body: {
        error: {
          code: 'EMAIL_RECIPIENT_LIMIT',
          message: 'Jumlah penerima email melebihi batas 5.000 akun per pengiriman.',
        },
      },
    };
  }
  const created = await insertMembersSequential(transaction, req, input, input.targetMembers);
  if (input.sendEmail && emailRecipients.length) {
    const idByNpk = new Map(created.map((item) => [item.recipient_npk, item.notification_id]));
    await insertEmailOutboxBatches(transaction, emailRecipients, (recipient) => idByNpk.get(recipient.npk));
  }
  await transaction.commit();

  for (const member of input.targetMembers) {
    publishNotificationEvent({
      roles: [member.role || 'student'],
      recipientNpk: member.npk,
      type: 'notification_created',
      showPopup: Boolean(input.showPopup),
    });
  }
  sendPushToAudience({
    targetMembers: input.targetMembers,
    payload: {
      title: input.title,
      body: input.message,
      priority: input.priority,
      requireInteraction: input.priority === 'important' || Boolean(input.showPopup),
      notification_id: created[0]?.notification_id,
    },
  }).catch(() => {});

  return {
    status: 201,
    body: {
      created: input.targetMembers.length,
      recipients: input.targetMembers.map((m) => m.name || m.npk),
      emailQueued: input.sendEmail ? emailRecipients.length : 0,
    },
  };
}

// Registers the notification broadcast creation route (`POST /`).
function registerNotificationSendRoutes(router) {
  router.post('/', requirePermission('notifications.send'), trustedWriteOrigin, sendLimiter, async (req, res, next) => {
    const parsed = notificationInputSchema.safeParse(req.body);
    if (!parsed.success)
      return res
        .status(400)
        .json({ error: { code: 'INVALID_INPUT', message: 'Lengkapi judul, isi, kategori, dan penerima notifikasi.' } });
    const input = parsed.data;
    const authErr = validateSendAuthorization(req, input);
    if (authErr) return res.status(authErr.status).json({ error: { code: authErr.code, message: authErr.message } });

    try {
      const transaction = new sql.Transaction(pool);
      await transaction.begin();
      try {
        if (input.targetMode === 'members') {
          const outcome = await handleMembersBroadcast(transaction, req, input);
          return res.status(outcome.status).json(outcome.body);
        }

        const targetRoles = [...new Set(input.targetRoles)];
        const recipients = input.sendEmail ? await collectRoleEmailRecipients(targetRoles) : [];
        if (input.sendEmail && recipients.length >= 5001) {
          await transaction.rollback().catch(() => {});
          return res.status(413).json({
            error: {
              code: 'EMAIL_RECIPIENT_LIMIT',
              message: 'Jumlah penerima email melebihi batas 5.000 akun per pengiriman.',
            },
          });
        }

        const insertRolesSequential = async (idx = 0, acc = []) => {
          if (idx >= targetRoles.length) return acc;
          acc.push(
            await insertNotificationRow(transaction, {
              audience: targetRoles[idx],
              recipientNpk: null,
              input,
              actor: req.user,
            })
          );
          return insertRolesSequential(idx + 1, acc);
        };
        const created = await insertRolesSequential();
        if (input.sendEmail && recipients.length) {
          const idByRole = new Map(created.map((row) => [row.audience_role, row.notification_id]));
          await insertEmailOutboxBatches(
            transaction,
            recipients,
            (recipient) => idByRole.get(recipient.role || 'student') || idByRole.get('student')
          );
        }
        await transaction.commit();

        publishNotificationEvent({
          roles: targetRoles,
          type: 'notification_created',
          showPopup: Boolean(input.showPopup),
        });
        for (const role of targetRoles) {
          sendPushToAudience({
            audienceRole: role,
            payload: {
              title: input.title,
              body: input.message,
              priority: input.priority,
              requireInteraction: input.priority === 'important' || Boolean(input.showPopup),
              notification_id: created.find((r) => r.audience_role === role)?.notification_id,
            },
          }).catch(() => {});
        }
        return res.status(201).json({
          created: targetRoles.length,
          recipients: targetRoles.map(audienceLabel),
          emailQueued: input.sendEmail ? recipients.length : 0,
        });
      } catch (error) {
        await transaction.rollback().catch(() => {});
        throw error;
      }
    } catch (error) {
      next(error);
    }
  });
}

module.exports = { registerNotificationSendRoutes };
