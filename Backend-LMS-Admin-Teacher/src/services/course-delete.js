const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const { sql, pool } = require('../config/database');
const { getQuizStore } = require('./quiz-store');
const { resetLearnerStatsCache } = require('./learner-stats');
const { materialFileOnDisk, resolveStoredThumbnailPath } = require('../routes/courses/helpers');

async function purgeMysqlCourseRecords(courseCode) {
  const mysqlPool = getQuizStore();
  const mysqlConn = await mysqlPool.getConnection();
  try {
    await mysqlConn.beginTransaction();
    const [mCourses] = await mysqlConn.query('SELECT course_id FROM courses WHERE course_code=?', [courseCode]);
    if (mCourses.length) {
      const mIds = mCourses.map((mc) => mc.course_id);
      const coursePh = mIds.map(() => '?').join(',');
      const [mQuizzes] = await mysqlConn.query(
        `SELECT quiz_id FROM course_quizzes WHERE course_id IN (${coursePh})`,
        mIds
      );
      if (mQuizzes.length) {
        const qIds = mQuizzes.map((q) => q.quiz_id);
        const ph = qIds.map(() => '?').join(',');
        await mysqlConn
          .query(`DELETE FROM course_quiz_attempt_sessions WHERE quiz_id IN (${ph})`, qIds)
          .catch(() => {});
        await mysqlConn.query(`DELETE FROM course_quiz_attempts WHERE quiz_id IN (${ph})`, qIds);
        await mysqlConn.query(`DELETE FROM course_quiz_questions WHERE quiz_id IN (${ph})`, qIds);
        await mysqlConn.query(`DELETE FROM course_quizzes WHERE course_id IN (${coursePh})`, mIds);
      }
      await mysqlConn.query(
        `DELETE mp FROM material_progress mp
         JOIN course_materials m ON m.material_id=mp.material_id
         JOIN course_sessions s ON s.session_id=m.session_id
         WHERE s.course_id IN (${coursePh})`,
        mIds
      );
      await mysqlConn.query(
        `DELETE m FROM course_materials m
         JOIN course_sessions s ON s.session_id=m.session_id
         WHERE s.course_id IN (${coursePh})`,
        mIds
      );
      await mysqlConn.query(`DELETE FROM course_sessions WHERE course_id IN (${coursePh})`, mIds);
      await mysqlConn
        .query(
          `DELETE FROM course_prerequisites WHERE course_id IN (${coursePh}) OR prerequisite_course_id IN (${coursePh})`,
          [...mIds, ...mIds]
        )
        .catch(() => {});
      await mysqlConn.query(`DELETE FROM course_enrollments WHERE course_id IN (${coursePh})`, mIds);
      await mysqlConn.query(`DELETE FROM course_enrollment_requests WHERE course_id IN (${coursePh})`, mIds);
      await mysqlConn.query(`DELETE FROM courses WHERE course_id IN (${coursePh})`, mIds);
    }
    await mysqlConn.commit();
  } catch (mysqlErr) {
    await mysqlConn.rollback().catch(() => {});
    throw mysqlErr;
  } finally {
    mysqlConn.release();
  }
}

function unlinkDeletedCourseFiles(thumbnailPath, filePathsToDelete) {
  if (thumbnailPath) {
    const coverOnDisk = resolveStoredThumbnailPath(thumbnailPath);
    if (coverOnDisk && fsSync.existsSync(coverOnDisk)) fs.unlink(coverOnDisk).catch(() => {});
  }
  for (const fp of filePathsToDelete) {
    const onDisk = materialFileOnDisk(fp);
    if (onDisk && fsSync.existsSync(onDisk)) fs.unlink(onDisk).catch(() => {});
  }
}

// Permanently deletes a course and all linked records across MySQL, SQL Server, and disk uploads.
async function deleteCoursePermanently(courseId, actorNpk) {
  let mssqlTx = null;
  try {
    const courseRes = await pool
      .request()
      .input('cid', sql.BigInt, courseId)
      .query('SELECT course_id, course_code, title, thumbnail_path FROM dbo.courses WHERE course_id=@cid');
    const course = courseRes.recordset[0];
    if (!course) {
      const err = new Error('Course tidak ditemukan.');
      err.status = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }

    const materialFilesRes = await pool.request().input('cid', sql.BigInt, courseId)
      .query(`SELECT m.file_path FROM dbo.course_materials m
        JOIN dbo.course_sessions s ON s.session_id=m.session_id
        WHERE s.course_id=@cid AND m.file_path IS NOT NULL
        UNION
        SELECT ms.file_path FROM dbo.material_submissions ms
        JOIN dbo.course_sessions s ON s.session_id=ms.session_id
        WHERE s.course_id=@cid AND ms.file_path IS NOT NULL`);
    const filePathsToDelete = materialFilesRes.recordset.map((r) => r.file_path).filter(Boolean);

    await purgeMysqlCourseRecords(course.course_code);

    mssqlTx = new sql.Transaction(pool);
    await mssqlTx.begin();
    try {
      const txReq = () =>
        new sql.Request(mssqlTx).input('cid', sql.BigInt, courseId).input('code', sql.VarChar(30), course.course_code);
      await txReq().query(`
        DELETE FROM dbo.forum_likes
        WHERE (target_type='thread' AND target_id IN (SELECT thread_id FROM dbo.forum_threads WHERE course_code=@code))
           OR (target_type='reply' AND target_id IN (
             SELECT r.reply_id FROM dbo.forum_replies r
             JOIN dbo.forum_threads t ON t.thread_id=r.thread_id
             WHERE t.course_code=@code
           ));
        DELETE FROM dbo.forum_replies WHERE thread_id IN (SELECT thread_id FROM dbo.forum_threads WHERE course_code=@code);
        DELETE FROM dbo.forum_threads WHERE course_code=@code;
        DELETE FROM dbo.forum_session_settings WHERE course_code=@code;
        DELETE FROM dbo.material_review_links WHERE submission_id IN (
          SELECT ms.submission_id FROM dbo.material_submissions ms
          JOIN dbo.course_sessions cs ON cs.session_id=ms.session_id
          WHERE cs.course_id=@cid
        );
        DELETE FROM dbo.material_submissions WHERE session_id IN (SELECT session_id FROM dbo.course_sessions WHERE course_id=@cid);
        DELETE FROM dbo.course_materials WHERE session_id IN (SELECT session_id FROM dbo.course_sessions WHERE course_id=@cid);
        DELETE FROM dbo.course_review_links WHERE course_id=@cid;
        DELETE FROM dbo.course_target_students WHERE course_id=@cid;
        DELETE FROM dbo.course_prerequisites WHERE course_id=@cid OR prerequisite_course_id=@cid;
        DELETE FROM dbo.scorm_packages WHERE course_id=@cid;
        UPDATE dbo.xapi_statements SET course_id=NULL WHERE course_id=@cid;
        UPDATE dbo.courses SET recertify_course_id=NULL WHERE recertify_course_id=@cid;
        DELETE FROM dbo.course_sessions WHERE course_id=@cid;
        DELETE FROM dbo.student_progress_snapshots WHERE course_code=@code;
        UPDATE dbo.student_certificates SET course_id=NULL WHERE course_id=@cid;
        DELETE FROM dbo.courses WHERE course_id=@cid;
      `);
      await mssqlTx.commit();
      mssqlTx = null;
    } catch (mssqlErr) {
      if (mssqlTx) await mssqlTx.rollback().catch(() => {});
      throw mssqlErr;
    }

    unlinkDeletedCourseFiles(course.thumbnail_path, filePathsToDelete);

    await pool
      .request()
      .input('actor', sql.VarChar(50), actorNpk)
      .input('action', sql.VarChar(60), 'course.delete')
      .input('details', sql.NVarChar(500), `Admin menghapus course ${course.course_code} (${course.title})`)
      .query(
        'INSERT INTO dbo.activity_logs(employee_npk, activity_type, description) VALUES(@actor, @action, @details)'
      )
      .catch(() => {});

    resetLearnerStatsCache();
    return { deleted: true, course_code: course.course_code, title: course.title };
  } catch (error) {
    if (mssqlTx) await mssqlTx.rollback().catch(() => {});
    throw error;
  }
}

module.exports = { deleteCoursePermanently };
