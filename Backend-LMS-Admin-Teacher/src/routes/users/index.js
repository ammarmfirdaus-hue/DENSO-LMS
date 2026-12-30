// Mounts user query, mutation, and profile management routes.
const express = require('express');
const { authenticate } = require('../../middleware/auth');
const { registerUserQueryRoutes } = require('./queries');
const { registerUserMutationRoutes } = require('./mutations');

const router = express.Router();
router.use(authenticate);

registerUserQueryRoutes(router);
registerUserMutationRoutes(router);

module.exports = router;

