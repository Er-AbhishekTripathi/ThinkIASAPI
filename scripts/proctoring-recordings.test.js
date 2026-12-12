const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadController(overrides = {}) {
  const source = fs.readFileSync(path.join(__dirname, '../controllers/proctorController.js'), 'utf8');
  const module = { exports: {} };
  vm.runInNewContext(source, {
    exports: module.exports,
    module,
    Date,
    Map,
    require(name) {
      if (name === '../models/ProctorSession') return overrides.ProctorSession || {};
      if (name === '../models/Result') return overrides.Result || {};
      if (name === '../config/r2') return overrides.r2 || { getPublicR2Url: () => null };
      throw new Error(`Unexpected dependency: ${name}`);
    }
  });
  return module.exports;
}

test('each consented monitoring start appends a separately identified recording', async () => {
  const session = { _id: 'session-1', recordings: [] };
  let nextRecordingId = 1;
  const ProctorSession = {
    findOneAndUpdate: async (_filter, update) => {
      session.recordings.push({
        _id: `recording-${nextRecordingId++}`,
        ...update.$push.recordings
      });
      return session;
    }
  };
  const controller = loadController({ ProctorSession });
  const startSession = async () => {
    let response;
    await controller.start({
      body: { testId: 'test-1', consent: true, captureMode: 'screen' },
      user: { _id: 'student-1' }
    }, {
      status() { return this; },
      json(value) { response = value; }
    });
    return response;
  };

  const first = await startSession();
  const second = await startSession();

  assert.equal(first.recordingId, 'recording-1');
  assert.equal(second.recordingId, 'recording-2');
  assert.equal(session.recordings.length, 2);
  assert.equal(session.recordings[1].captureMode, 'screen');
});

test('end and complete update only the matching recording segment', async () => {
  const updates = [];
  const ProctorSession = {
    findOneAndUpdate: async (filter, update) => {
      updates.push({ filter, update });
      return { _id: 'session-1' };
    }
  };
  const controller = loadController({
    ProctorSession,
    r2: { getPublicR2Url: () => 'https://cdn.example/recording.webm' }
  });

  await controller.end({
    params: { id: 'session-1' },
    user: { _id: 'student-1' },
    body: { recordingId: 'recording-2' }
  }, {
    status() { return this; },
    json() {}
  });

  await controller.complete({
    params: { id: 'session-1' },
    user: { _id: 'student-1' },
    body: { recordingId: 'recording-2' },
    file: { key: 'recording-key' }
  }, {
    status() { return this; },
    json() {}
  });

  assert.equal(updates[0].filter['recordings._id'], 'recording-2');
  assert.equal(updates[0].update.$set['recordings.$.status'], 'upload_pending');
  assert.equal(updates[1].filter['recordings._id'], 'recording-2');
  assert.equal(updates[1].update.$set['recordings.$.status'], 'completed');
  assert.equal(updates[1].update.$set['recordings.$.recordingUrl'], 'https://cdn.example/recording.webm');
});
