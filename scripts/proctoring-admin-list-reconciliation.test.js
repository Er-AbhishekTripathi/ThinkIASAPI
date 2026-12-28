const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('admin session list completes legacy active sessions with a saved exam result', async () => {
  const session = {
    _id: 'session-1',
    status: 'active',
    testModel: 'Test',
    student: { _id: 'student-1' },
    test: { _id: 'test-1' }
  };
  const submittedAt = new Date('2026-11-24T00:00:00.000Z');
  let bulkUpdates;
  const sessionQuery = {
    populate() { return this; },
    sort() { return this; },
    limit() { return this; },
    lean: async () => [session]
  };
  const resultQuery = {
    select() { return this; },
    lean: async () => [{ student: 'student-1', test: 'test-1', submittedAt }]
  };
  const ProctorSession = {
    find: () => sessionQuery,
    bulkWrite: async updates => { bulkUpdates = updates; }
  };
  const Result = { find: () => resultQuery };
  const module = { exports: {} };
  const source = fs.readFileSync(path.join(__dirname, '../controllers/proctorController.js'), 'utf8');

  vm.runInNewContext(source, {
    exports: module.exports,
    module,
    Date,
    Map,
    require(name) {
      if (name === '../models/ProctorSession') return ProctorSession;
      if (name === '../models/Result') return Result;
      if (name === '../config/r2') return { getPublicR2Url: () => null };
      throw new Error(`Unexpected dependency: ${name}`);
    }
  });

  const response = {
    set() { return this; },
    json(value) { this.body = value; }
  };
  await module.exports.adminList({}, response);

  assert.equal(response.body.data[0].status, 'completed');
  assert.equal(response.body.data[0].completedAt.getTime(), submittedAt.getTime());
  assert.equal(bulkUpdates[0].updateOne.update.$set.status, 'completed');
  assert.equal(bulkUpdates[0].updateOne.update.$unset.liveSignal, 1);
});
