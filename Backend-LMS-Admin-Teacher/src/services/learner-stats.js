const studentAuth = require('./student-auth');

const DEFAULT_LEARNER_STATS = Object.freeze({
  enrolled_students: 0,
  in_progress_students: 0,
  completed_students: 0,
  not_started_students: 0,
});

const STATS_CACHE_TTL_MS = 15000;
const statsCache = new Map();
const inflightStats = new Map();

function resetLearnerStatsCache() {
  statsCache.clear();
  inflightStats.clear();
}

// Queries MariaDB once for learner stats per course_code.
async function queryCourseLearnerStatsMap(cleanCodes) {
  const statsMap = new Map();
  const studentPool = studentAuth.getStudentManagementPool();
  if (!studentPool) return statsMap;
  const placeholders = cleanCodes.map(() => '?').join(',');
  const [statRows] = await studentPool.execute(
    `SELECT c.course_code,
            COUNT(*) AS enrolled_students,
            SUM(CASE WHEN e.enrollment_status = 'completed' THEN 1 ELSE 0 END) AS completed_students,
            SUM(CASE
              WHEN e.enrollment_status = 'active' AND (
                COALESCE(e.progress, 0) > 0
                OR e.opened_at IS NOT NULL
                OR EXISTS (
                  SELECT 1 FROM material_progress mp
                  JOIN course_materials m ON m.material_id = mp.material_id AND m.is_active = 1
                  JOIN course_sessions cs ON cs.session_id = m.session_id AND cs.status = 'active'
                  WHERE cs.course_id = c.course_id AND mp.student_id = e.student_id
                    AND mp.progress_status IN ('in_progress', 'completed')
                )
                OR EXISTS (
                  SELECT 1 FROM course_quiz_attempts qa
                  JOIN course_quizzes q ON q.quiz_id = qa.quiz_id
                  WHERE q.course_id = c.course_id AND qa.student_id = e.student_id
                )
              ) THEN 1 ELSE 0 END) AS in_progress_students
     FROM course_enrollments e
     JOIN courses c ON c.course_id = e.course_id
     JOIN student_accounts s ON s.student_id = e.student_id AND s.status = 'active'
     WHERE e.enrollment_status IN ('active', 'completed')
       AND c.course_code IN (${placeholders})
     GROUP BY c.course_code`,
    cleanCodes
  );
  for (const r of statRows) {
    const enrolled = Number(r.enrolled_students || 0);
    const completed = Number(r.completed_students || 0);
    const inProgress = Number(r.in_progress_students || 0);
    statsMap.set(String(r.course_code), {
      enrolled_students: enrolled,
      in_progress_students: inProgress,
      completed_students: completed,
      not_started_students: Math.max(0, enrolled - completed - inProgress),
    });
  }
  return statsMap;
}

// Aggregates enrolled, in-progress, and completed student counts per course_code from Student MySQL (with 15s single-flight cache).
async function loadCourseLearnerStatsMap(courseCodes, logContext = 'courses', options = {}) {
  const cleanCodes = (Array.isArray(courseCodes) ? courseCodes : []).filter(Boolean);
  if (!cleanCodes.length) return new Map();

  const useCache = options?.useCache ?? !(process.env.NODE_ENV === 'test' || Boolean(process.env.JEST_WORKER_ID));
  if (!useCache) {
    try {
      return await queryCourseLearnerStatsMap(cleanCodes);
    } catch (statErr) {
      console.error(`Failed to load learner stats for ${logContext}:`, statErr.message);
      return new Map();
    }
  }

  const cacheKey = [...new Set(cleanCodes.map(String))].sort((a, b) => a.localeCompare(b)).join('\u0001');
  const now = Date.now();
  const cached = statsCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }
  if (inflightStats.has(cacheKey)) {
    return inflightStats.get(cacheKey);
  }

  const pending = (async () => {
    try {
      const result = await queryCourseLearnerStatsMap(cleanCodes);
      if (statsCache.size >= 200) statsCache.clear();
      statsCache.set(cacheKey, { value: result, expiresAt: Date.now() + STATS_CACHE_TTL_MS });
      return result;
    } catch (statErr) {
      console.error(`Failed to load learner stats for ${logContext}:`, statErr.message);
      return cached ? cached.value : new Map();
    } finally {
      inflightStats.delete(cacheKey);
    }
  })();

  inflightStats.set(cacheKey, pending);
  return pending;
}

module.exports = {
  DEFAULT_LEARNER_STATS,
  loadCourseLearnerStatsMap,
  resetLearnerStatsCache,
};
