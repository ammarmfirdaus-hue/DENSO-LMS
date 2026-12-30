// Broadcasts notification events locally and across instances via Redis pub/sub.
const { EventEmitter } = require('node:events');
const { publishJson, subscribeJson } = require('../redis-store');

const CHANNEL = 'dls:events:notifications';
const notificationEvents = new EventEmitter();
notificationEvents.setMaxListeners(0);

subscribeJson(CHANNEL, (evt) => {
  if (evt) notificationEvents.emit('change', evt);
});

function publishNotificationEvent({
  roles,
  recipientNpk = null,
  type = 'notification_changed',
  showPopup = false,
  payload = null,
}) {
  const event = {
    roles: [...new Set(roles)],
    recipientNpk: recipientNpk ? String(recipientNpk) : null,
    type,
    showPopup: Boolean(showPopup),
    payload,
    id: Date.now(),
  };
  notificationEvents.emit('change', event);
  publishJson(CHANNEL, event);
}

module.exports = { notificationEvents, publishNotificationEvent };
