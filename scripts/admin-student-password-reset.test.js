const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const express = require('express');

function loadModule(relativePath, dependencies) {
  const file = path.join(__dirname, '..', relativePath);
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), {
    module,
    exports: module.exports,
    require: name => name in dependencies
      ? dependencies[name]
      : require(require.resolve(name, { paths: [path.dirname(file)] }))
  });
  return module.exports;
}

test('admin student profile updates can reset a password without returning it', async t => {
  let savedCount = 0;
  let findFilter;
  const student = {
    _id: 'student-id',
    role: 'student',
    password: 'old-hash',
    save: async () => { savedCount += 1; }
  };
  const noOp = (_req, _res, next) => next();
  const route = loadModule('routes/admin.js', {
    '../controllers/adminController': {
      createTest: noOp,
      getTests: noOp,
      updateTest: noOp,
      deleteTest: noOp,
      getTestResults: noOp,
      getTestAnalytics: noOp,
      getAllResults: noOp,
      getPlatformStatistics: noOp,
      getDashboardCharts: noOp,
      getStudents: noOp,
      updateUserType: noOp,
      getUsersByType: noOp,
      deleteUser: noOp,
      reopenExam: noOp
    },
    '../middleware/auth': { auth: noOp, adminAuth: noOp },
    '../middleware/validation': { testValidation: noOp, handleValidationErrors: noOp },
    '../middleware/rateLimiter': { apiLimiter: noOp },
    '../models/User': {
      findOne: async filter => {
        findFilter = filter;
        return student;
      }
    }
  });
  const app = express();
  app.use(express.json());
  app.use('/api/admin', route);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));

  const url = `http://127.0.0.1:${server.address().port}/api/admin/students/student-id/profile`;
  const baseProfile = { fullName: 'Student Name', email: 'student@example.com', phone: '1234567890' };
  const updated = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...baseProfile, newPassword: 'new-pass-123', confirmPassword: 'new-pass-123' })
  });
  assert.equal(updated.status, 200);
  assert.equal(findFilter._id, 'student-id');
  assert.equal(findFilter.role, 'student');
  assert.equal(student.password, 'new-pass-123');
  assert.equal(savedCount, 1);
  assert.equal((await updated.json()).data.password, undefined);

  const mismatched = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...baseProfile, newPassword: 'new-pass-456', confirmPassword: 'different' })
  });
  assert.equal(mismatched.status, 400);
  assert.equal(student.password, 'new-pass-123');
  assert.equal(savedCount, 1);

  const tooShort = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...baseProfile, newPassword: 'short', confirmPassword: 'short' })
  });
  assert.equal(tooShort.status, 400);
  assert.equal(student.password, 'new-pass-123');
  assert.equal(savedCount, 1);

  const unchanged = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(baseProfile)
  });
  assert.equal(unchanged.status, 200);
  assert.equal(student.password, 'new-pass-123');
  assert.equal(savedCount, 2);
});
