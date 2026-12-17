const StudentMenu = require('../models/StudentMenu');
const { DEFAULT_STUDENT_MENUS } = require('../utils/studentMenuCatalog');
const { buildStudentNav } = require('../utils/studentMenuTree');
const { getMenuItems } = require('../utils/helpers');

const slugify = (value) => String(value || '')
  .trim()
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .slice(0, 80);

const ensureStudentMenus = async () => {
  const count = await StudentMenu.countDocuments();
  if (count === 0) {
    await StudentMenu.insertMany(DEFAULT_STUDENT_MENUS);
  }
};

const listMenus = async () => {
  await ensureStudentMenus();
  return StudentMenu.find().sort({ parentKey: 1, sortOrder: 1, name: 1 }).lean();
};

const uniqueKey = async (name, existingId) => {
  const base = slugify(name) || `menu-${Date.now()}`;
  let key = base;
  let n = 1;
  while (await StudentMenu.exists({ key, ...(existingId ? { _id: { $ne: existingId } } : {}) })) {
    n += 1;
    key = `${base}-${n}`;
  }
  return key;
};

const sanitize = (body, { isCreate } = {}) => {
  const studentTypes = Array.isArray(body.studentTypes)
    ? [...new Set(body.studentTypes.filter((type) => ['fresh', 'pre', 'mains', 'combo'].includes(type)))]
    : ['fresh', 'pre', 'mains', 'combo'];
  const data = {
    name: String(body.name || '').trim(),
    nameHi: String(body.nameHi || '').trim(),
    path: String(body.path || '').trim(),
    icon: String(body.icon || 'chevron_right').trim() || 'chevron_right',
    parentKey: String(body.parentKey || '').trim(),
    sortOrder: Number.isFinite(Number(body.sortOrder)) ? Number(body.sortOrder) : 0,
    visible: body.visible !== false,
    studentTypes: studentTypes.length ? studentTypes : ['fresh', 'pre', 'mains', 'combo'],
    queryParams: body.queryParams && typeof body.queryParams === 'object' && !Array.isArray(body.queryParams)
      ? body.queryParams
      : {},
    expandKind: ['optional_mentorship', 'optional_series', 'essay', 'qualifying'].includes(body.expandKind)
      ? body.expandKind
      : ''
  };
  if (!data.name) throw new Error('Menu name is required.');
  if (isCreate && body.key) data.key = slugify(body.key);
  return data;
};

const createMenu = async (body) => {
  const data = sanitize(body, { isCreate: true });
  data.key = data.key || await uniqueKey(data.name);
  if (data.parentKey && data.parentKey === data.key) throw new Error('A menu cannot be its own parent.');
  if (data.parentKey && !await StudentMenu.exists({ key: data.parentKey })) {
    throw new Error('Parent menu was not found.');
  }
  return StudentMenu.create(data);
};

const updateMenu = async (id, body) => {
  const current = await StudentMenu.findById(id);
  if (!current) return null;
  const data = sanitize(body);
  if (data.parentKey === current.key) throw new Error('A menu cannot be its own parent.');
  if (data.parentKey && !await StudentMenu.exists({ key: data.parentKey, _id: { $ne: current._id } })) {
    throw new Error('Parent menu was not found.');
  }
  Object.assign(current, data);
  await current.save();
  return current;
};

const descendantKeys = async (rootKey) => {
  const all = await StudentMenu.find().select('key parentKey').lean();
  const children = new Map();
  all.forEach((doc) => {
    const parent = doc.parentKey || '';
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent).push(doc.key);
  });
  const keys = [];
  const walk = (key) => {
    (children.get(key) || []).forEach((child) => {
      keys.push(child);
      walk(child);
    });
  };
  walk(rootKey);
  return keys;
};

const deleteMenu = async (id) => {
  const current = await StudentMenu.findById(id);
  if (!current) return null;
  const keys = [current.key, ...(await descendantKeys(current.key))];
  await StudentMenu.deleteMany({ key: { $in: keys } });
  return { deletedCount: keys.length };
};

const resetMenus = async () => {
  await StudentMenu.deleteMany({});
  await StudentMenu.insertMany(DEFAULT_STUDENT_MENUS);
  return listMenus();
};

const menusForStudent = async (user, configuredOptionalSubjects = []) => {
  try {
    await ensureStudentMenus();
    const docs = await StudentMenu.find().lean();
    if (!docs.length) return getMenuItems(user, configuredOptionalSubjects);
    return buildStudentNav(docs, user, configuredOptionalSubjects);
  } catch (_) {
    return getMenuItems(user, configuredOptionalSubjects);
  }
};

module.exports = {
  ensureStudentMenus,
  listMenus,
  createMenu,
  updateMenu,
  deleteMenu,
  resetMenus,
  menusForStudent
};
