const QUALIFYING_PAPERS = [
  { name: 'Paper A (Indian Language)', paper: 'Paper A (Indian Language)' },
  { name: 'Paper B (English)', paper: 'Paper B (English)' }
];

const toNavItem = (doc) => {
  const item = {
    name: doc.name,
    path: doc.path || '',
    icon: doc.icon || 'chevron_right'
  };
  if (doc.queryParams && Object.keys(doc.queryParams).length) {
    item.queryParams = { ...doc.queryParams };
  }
  return item;
};

const withOptional = (child, subject, kind) => {
  const inject = kind === 'optional_mentorship'
    || kind === 'optional_series';
  if (!inject) return { ...child };
  return {
    ...child,
    queryParams: { ...(child.queryParams || {}), optionalSubject: subject }
  };
};

const buildStudentNav = (docs, user, configuredOptionalSubjects = []) => {
  const type = user?.type;
  if (!['fresh', 'pre', 'mains', 'combo'].includes(type)) {
    return [{ name: 'Dashboard', path: '/dashboard', icon: 'dashboard' }];
  }
  const optionalSubjects = [];
  const seen = new Set();
  configuredOptionalSubjects.forEach((subject) => {
    if (typeof subject !== 'string' || !subject.trim()) return;
    const name = subject.trim();
    const key = name.toLocaleLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    optionalSubjects.push(name);
  });

  const visible = (docs || []).filter((doc) =>
    doc.visible !== false
    && Array.isArray(doc.studentTypes)
    && doc.studentTypes.includes(type)
  );

  const byParent = new Map();
  visible.forEach((doc) => {
    const parent = doc.parentKey || '';
    if (!byParent.has(parent)) byParent.set(parent, []);
    byParent.get(parent).push(doc);
  });
  byParent.forEach((list) => {
    list.sort((left, right) => (left.sortOrder || 0) - (right.sortOrder || 0) || left.name.localeCompare(right.name));
  });

  const expand = (doc) => {
    const item = toNavItem(doc);
    const kids = (byParent.get(doc.key) || []).map(expand).filter(Boolean);
    const kind = doc.expandKind || '';

    if (kind === 'optional_mentorship' || kind === 'optional_series') {
      if (!optionalSubjects.length) return null;
      item.children = optionalSubjects.map((subject) => ({
        name: subject,
        path: '',
        icon: 'menu_book',
        children: kids.map((child) => withOptional(child, subject, kind))
      }));
      return item;
    }

    if (kind === 'essay') {
      item.children = kids.map((child) => {
        const name = child.name === 'Daily Answer Writing'
          ? 'Answer Writing'
          : child.name === 'Daily Answer Evaluation'
            ? 'Answer Evaluation'
            : child.name;
        if (name === 'Mains Test') {
          const queryParams = { ...(child.queryParams || {}) };
          delete queryParams.paper;
          return {
            ...child,
            name,
            path: '/mains-test-essay',
            queryParams: Object.keys(queryParams).length ? queryParams : undefined
          };
        }
        return {
          ...child,
          name,
          queryParams: { ...(child.queryParams || {}), paper: 'Essay' }
        };
      });
      return item;
    }

    if (kind === 'qualifying') {
      item.children = QUALIFYING_PAPERS.map((paper) => ({
        name: paper.name,
        path: '',
        icon: 'menu_book',
        children: kids.map((child) => ({
          ...child,
          queryParams: { ...(child.queryParams || {}), paper }
        }))
      }));
      return item;
    }

    if (kids.length) item.children = kids;
    return item;
  };

  return (byParent.get('') || []).map(expand).filter(Boolean);
};

module.exports = { buildStudentNav, QUALIFYING_PAPERS };
