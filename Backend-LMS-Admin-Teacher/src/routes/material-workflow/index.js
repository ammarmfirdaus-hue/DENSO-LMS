// Mounts material submission, reviewer workflow, and published asset routes.
const express = require('express');
const { registerSubmissionRoutes } = require('./submissions');
const { registerReviewRoutes } = require('./review');
const { registerPublishedRoutes } = require('./published');

const router = express.Router();

registerSubmissionRoutes(router);
registerReviewRoutes(router);
registerPublishedRoutes(router);

module.exports = router;

