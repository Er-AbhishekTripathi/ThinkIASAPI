const escapeRegex = (value) => String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const essayOr = [
  { paper: { $regex: '^essay$', $options: 'i' } },
  { subject: { $regex: '^essay$', $options: 'i' } }
];

const qualifyingOr = [
  { paper: { $regex: 'paper\\s*a', $options: 'i' } },
  { paper: { $regex: 'paper\\s*b', $options: 'i' } },
  { paper: { $regex: 'qualifying', $options: 'i' } },
  { subject: { $regex: 'paper\\s*a', $options: 'i' } },
  { subject: { $regex: 'paper\\s*b', $options: 'i' } },
  { subject: { $regex: 'qualifying', $options: 'i' } },
  { subject: { $regex: 'compulsory', $options: 'i' } }
];

const mainsPaperQuery = (paper) => {
  const requested = String(paper || '').trim();
  if (/^essay$/i.test(requested)) return { $or: essayOr };
  if (/^optional$/i.test(requested)) {
    return { optionalSubject: { $exists: true, $nin: ['', null] } };
  }
  if (/^qualifying$/i.test(requested)) return { $or: qualifyingOr };
  if (/paper\s*a/i.test(requested)) {
    return { $or: [{ paper: { $regex: 'paper\\s*a', $options: 'i' } }, { subject: { $regex: 'paper\\s*a', $options: 'i' } }] };
  }
  if (/paper\s*b/i.test(requested)) {
    return { $or: [{ paper: { $regex: 'paper\\s*b', $options: 'i' } }, { subject: { $regex: 'paper\\s*b', $options: 'i' } }] };
  }
  if (requested) {
    return { paper: { $regex: `^${escapeRegex(requested)}$`, $options: 'i' } };
  }
  return { $nor: [...essayOr, ...qualifyingOr] };
};

module.exports = { mainsPaperQuery, escapeRegex };
