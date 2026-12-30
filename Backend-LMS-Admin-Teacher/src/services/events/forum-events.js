// Broadcasts forum updates locally and across instances via Redis pub/sub.
const { EventEmitter } = require('node:events');
const { publishJson, subscribeJson } = require('../redis-store');

const CHANNEL = 'dls:events:forum';
const forumEvents = new EventEmitter();
forumEvents.setMaxListeners(0);

subscribeJson(CHANNEL, (evt) => {
  if (evt) forumEvents.emit('change', evt);
});

function publishForumEvent(event) {
  const payload = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, ...event };
  forumEvents.emit('change', payload);
  publishJson(CHANNEL, payload);
}

module.exports = { forumEvents, publishForumEvent };
