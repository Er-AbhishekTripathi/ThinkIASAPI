const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadController(updateMany) {
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../controllers/notificationController.js'), 'utf8'), {
    module,
    exports: module.exports,
    require(name) {
      if (name === '../models/Notification') return { updateMany };
      if (name === '../models/DeviceToken') return {};
      if (name === '../services/firebaseNotificationService') return {};
      if (name === '../utils/notificationAudience') {
        return { visibleAudiences: type => type === 'pre' ? ['all', 'pre'] : ['all', type] };
      }
      throw new Error(`Unexpected dependency: ${name}`);
    }
  });
  return module.exports;
}

test('marks every notification for the authenticated student audience as read', async () => {
  let filter;
  let update;
  const controller = loadController(async (query, operation) => {
    filter = query;
    update = operation;
    return { modifiedCount: 3 };
  });
  let response;

  await controller.markAllRead({ user: { _id: 'student-1', role: 'student', type: 'pre' } }, {
    json(value) { response = value; }
  });

  assert.equal(JSON.stringify(filter), JSON.stringify({ audience: { $in: ['all', 'pre'] } }));
  assert.equal(JSON.stringify(update), JSON.stringify({ $addToSet: { readBy: 'student-1' } }));
  assert.equal(response.updated, 3);
});
