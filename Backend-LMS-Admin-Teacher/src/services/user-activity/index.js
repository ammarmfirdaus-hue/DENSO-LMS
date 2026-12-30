// Aggregates directory listing and detailed timeline builders for user activity analytics.
const { listUserActivityDirectory } = require('./directory');
const { getUserActivityDetail } = require('./details');

module.exports = {
  listUserActivityDirectory,
  getUserActivityDetail,
};
