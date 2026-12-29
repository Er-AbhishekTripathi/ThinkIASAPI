const CONTENT_SCOPES = ['pre', 'mains', 'essay', 'qualifying', 'optional'];
const ANSWER_WRITING_SCOPES = ['pre', 'mains', 'essay', 'qualifying', 'optional'];

const normalizeContentScope = (value, fallback = 'pre') =>
  CONTENT_SCOPES.includes(String(value || '').trim()) ? String(value).trim() : fallback;

const normalizeAnswerWritingScope = (value, fallback = 'mains') =>
  ANSWER_WRITING_SCOPES.includes(String(value || '').trim()) ? String(value).trim() : fallback;

const planForScope = (scope) => (scope === 'pre' ? 'pre' : 'mains');

module.exports = {
  CONTENT_SCOPES,
  ANSWER_WRITING_SCOPES,
  normalizeContentScope,
  normalizeAnswerWritingScope,
  planForScope
};
