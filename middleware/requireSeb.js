const crypto = require('crypto');

const configKeyHeader = 'x-safeexambrowser-configkeyhash';

module.exports = (req, res, next) => {
  const configKey = process.env.SEB_CONFIG_KEY?.trim().toLowerCase();
  const apiOrigin = process.env.SEB_API_ORIGIN?.trim();
  if (!configKey || !apiOrigin || !/^[a-f0-9]{64}$/.test(configKey)) {
    return res.status(503).json({
      success: false,
      code: 'SEB_CONFIG_MISSING',
      message: 'Safe Exam Browser verification is not configured.'
    });
  }

  let baseUrl;
  try {
    baseUrl = new URL(apiOrigin);
    if (!['http:', 'https:'].includes(baseUrl.protocol) || baseUrl.pathname !== '/' || baseUrl.search || baseUrl.hash) {
      throw new Error('SEB_API_ORIGIN must be an origin without a path.');
    }
  } catch {
    return res.status(503).json({
      success: false,
      code: 'SEB_CONFIG_MISSING',
      message: 'Safe Exam Browser verification is not configured.'
    });
  }

  const requestUrl = new URL(req.originalUrl, baseUrl).href;
  const expectedHash = crypto.createHash('sha256').update(requestUrl + configKey, 'utf8').digest();
  const receivedHash = req.get(configKeyHeader) || '';
  if (!/^[a-f0-9]{64}$/i.test(receivedHash)) return deny(res);

  const receivedDigest = Buffer.from(receivedHash, 'hex');
  if (!crypto.timingSafeEqual(expectedHash, receivedDigest)) return deny(res);

  next();
};

function deny(res) {
  return res.status(403).json({
    success: false,
    code: 'SEB_REQUIRED',
    message: 'Open this exam using the configured Safe Exam Browser.'
  });
}
