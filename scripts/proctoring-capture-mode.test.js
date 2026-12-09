const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('screen-only sessions persist their capture mode for admin monitoring', async () => {
  let update;
  const ProctorSession = {
    findOneAndUpdate: async (_query, value) => {
      update = value;
      return { _id: 'session-1', captureMode: 'screen', recordings: [{ _id: 'recording-1' }] };
    }
  };
  const module = { exports: {} };
  const source = fs.readFileSync(path.join(__dirname, '../controllers/proctorController.js'), 'utf8');

  vm.runInNewContext(source, {
    exports: module.exports,
    module,
    Date,
    require(name) {
      if (name === '../models/ProctorSession') return ProctorSession;
      if (name === '../models/Result') return {};
      if (name === '../config/r2') return { getPublicR2Url: () => null };
      throw new Error(`Unexpected dependency: ${name}`);
    }
  });

  let response;
  await module.exports.start({
    body: { testId: 'test-1', consent: true, captureMode: 'screen' },
    user: { _id: 'student-1' }
  }, {
    status() { return this; },
    json(value) { response = value; }
  });

  assert.equal(update.$set.captureMode, 'screen');
  assert.equal(update.$push.recordings.captureMode, 'screen');
  assert.equal(response.data.captureMode, 'screen');
  assert.equal(response.recordingId, 'recording-1');
});
