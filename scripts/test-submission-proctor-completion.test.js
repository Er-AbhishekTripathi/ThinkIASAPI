const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadController(updateOne, errors = []) {
  const source = fs.readFileSync(path.join(__dirname, '../controllers/testController.js'), 'utf8');
  const result = { _id: 'result-1' };
  const resultService = {
    submitTest: async () => ({ result, score: 5, totalMarks: 10, percentage: 50, summary: {} })
  };
  const testService = { getTestById: async () => ({ _id: 'test-1' }), isStudentTestVisible: async () => true };
  const module = { exports: {} };

  vm.runInNewContext(source, {
    exports: module.exports,
    module,
    Date,
    console: { error: (...args) => errors.push(args) },
    require(name) {
      if (name === '../services/testService') return testService;
      if (name === '../services/resultService') return resultService;
      if (name === '../utils/helpers') return {};
      if (name === '../middleware/errorHandler') return { handleError(_res, error) { throw error; } };
      if (name === '../utils/messages') return { en: { serverError: 'Server error' } };
      if (name === '../utils/examAccess') return {};
      if (name === '../utils/planAccess') return { canAccessPlan: () => true };
      if (name === '../models/ProctorSession') return { updateOne };
      throw new Error(`Unexpected dependency: ${name}`);
    }
  });

  return module.exports.submitTest;
}

function createRequest() {
  return {
    params: { id: 'test-1' },
    user: { _id: 'student-1' },
    body: { answers: [], timeTaken: 60 }
  };
}

test('successful exam submission marks its proctoring session completed', async () => {
  let update;
  const submitTest = loadController(async (...args) => { update = args; });
  let response;

  await submitTest(createRequest(), { json: value => { response = value; } });

  assert.equal(response.resultId, 'result-1');
  assert.equal(JSON.stringify(update[0]), JSON.stringify({
    student: 'student-1',
    test: 'test-1',
    status: { $ne: 'completed' }
  }));
  assert.equal(update[1].$set.status, 'completed');
  assert.equal(update[1].$set.completedAt instanceof Date, true);
  assert.equal(update[1].$unset.liveSignal, 1);
});

test('proctoring update failure does not invalidate a saved exam submission', async () => {
  const errors = [];
  const submitTest = loadController(async () => { throw new Error('Monitoring unavailable'); }, errors);
  let response;

  await submitTest(createRequest(), { json: value => { response = value; } });

  assert.equal(response.resultId, 'result-1');
  assert.equal(errors.length, 1);
});
