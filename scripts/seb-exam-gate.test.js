const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const requireSeb = require('../middleware/requireSeb');

const configKey = 'a'.repeat(64);
const apiOrigin = 'https://api.example.test';
const requestUrl = `${apiOrigin}/api/tests/test-1`;
const validHash = crypto.createHash('sha256').update(requestUrl + configKey, 'utf8').digest('hex');

function runMiddleware(header) {
  let nextCalled = false;
  let statusCode = 200;
  let responseBody;
  const req = {
    originalUrl: '/api/tests/test-1',
    get: name => name.toLowerCase() === 'x-safeexambrowser-configkeyhash' ? header : undefined
  };
  const res = {
    status(code) { statusCode = code; return this; },
    json(body) { responseBody = body; return this; }
  };

  requireSeb(req, res, () => { nextCalled = true; });
  return { nextCalled, statusCode, responseBody };
}

test('allows an exam request with the matching Safe Exam Browser Config Key hash', () => {
  process.env.SEB_CONFIG_KEY = configKey;
  process.env.SEB_API_ORIGIN = apiOrigin;

  const result = runMiddleware(validHash);

  assert.equal(result.nextCalled, true);
  assert.equal(result.statusCode, 200);
});

test('rejects requests without a valid Safe Exam Browser Config Key hash', () => {
  process.env.SEB_CONFIG_KEY = configKey;
  process.env.SEB_API_ORIGIN = apiOrigin;

  const result = runMiddleware('0'.repeat(64));

  assert.equal(result.nextCalled, false);
  assert.equal(result.statusCode, 403);
  assert.equal(result.responseBody.code, 'SEB_REQUIRED');
});

test('fails closed when Safe Exam Browser verification is not configured', () => {
  delete process.env.SEB_CONFIG_KEY;
  delete process.env.SEB_API_ORIGIN;

  const result = runMiddleware(validHash);

  assert.equal(result.nextCalled, false);
  assert.equal(result.statusCode, 503);
  assert.equal(result.responseBody.code, 'SEB_CONFIG_MISSING');
});
