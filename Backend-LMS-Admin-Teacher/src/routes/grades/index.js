// Mounts grade summary, quiz answer review, and overall grading routes.
const express = require('express');
const { authenticate } = require('../../middleware/auth');
const { registerGradeSummaryRoutes } = require('./summary');
const { registerGradeQuizAnswerRoutes } = require('./quiz-answers');
const { registerGradeReleaseRoutes } = require('./release');

const router = express.Router();
router.use(authenticate);

registerGradeSummaryRoutes(router);
registerGradeQuizAnswerRoutes(router);
registerGradeReleaseRoutes(router);

module.exports = router;

