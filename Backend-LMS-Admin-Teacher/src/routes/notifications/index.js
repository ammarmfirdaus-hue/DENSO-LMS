const express = require('express');
const { registerNotificationMediaAndStreamRoutes } = require('./streams');
const { registerNotificationCrudRoutes } = require('./crud');
const { registerNotificationSendRoutes } = require('./send');

const router = express.Router();

// Media upload/serving and authentication barrier stay registered before authenticated notification CRUD/send routes.
registerNotificationMediaAndStreamRoutes(router);
registerNotificationCrudRoutes(router);
registerNotificationSendRoutes(router);

module.exports = router;

