const express = require('express');
const { authenticate } = require('../../middleware/auth');
const { resolveStoredThumbnailPath } = require('./helpers');
const { registerPublicRoutes } = require('./public');
const { registerQueryRoutes } = require('./queries');
const { registerMutationRoutes } = require('./mutations');
const { registerReviewRoutes } = require('./review');
const { registerSessionMaterialRoutes } = require('./sessions-materials');

const router = express.Router();

// Public routes must stay mounted before authentication middleware.
registerPublicRoutes(router);

router.use(authenticate);

registerQueryRoutes(router);
registerMutationRoutes(router);
registerReviewRoutes(router);
registerSessionMaterialRoutes(router);

module.exports = router;
module.exports.resolveStoredThumbnailPath = resolveStoredThumbnailPath;
