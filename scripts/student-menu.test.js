const { test } = require('node:test');
const assert = require('node:assert/strict');
const { getMenuItems } = require('../utils/helpers');
const { mainsPaperQuery } = require('../utils/paperScope');
const { DEFAULT_STUDENT_MENUS } = require('../utils/studentMenuCatalog');
const { buildStudentNav } = require('../utils/studentMenuTree');

test('default student catalog matches getMenuItems for combo and fresh', () => {
  const optionals = ['History', 'Geography'];
  const combo = getMenuItems({ role: 'student', type: 'combo' }, optionals);
  assert.deepEqual(combo, buildStudentNav(DEFAULT_STUDENT_MENUS, { role: 'student', type: 'combo' }, optionals));
  assert.ok(combo.some(item => item.name === 'Mentorship Course'));
  assert.ok(combo.some(item => item.name === 'Optional Mentorship Course'));
  const qualifying = combo.find(item => item.name === 'Qualifying Papers');
  assert.deepEqual(qualifying.children.map(item => item.name), ['Paper A (Indian Language)', 'Paper B (English)']);
  const fresh = getMenuItems({ role: 'student', type: 'fresh' });
  assert.deepEqual(fresh.map(item => item.name), ['Dashboard', 'Demo Test', 'Support Tickets']);
  assert.ok(getMenuItems({ role: 'admin' }).some(item =>
    item.name === 'Website Page Manage' && item.children.some(child => child.path === '/student-menu')
  ));
});

test('mains paper query keeps GS, Essay and Qualifying lists separate', () => {
  const general = mainsPaperQuery('');
  assert.ok(general.$nor.some(item => item.paper?.$regex === '^essay$'));
  assert.ok(general.$nor.some(item => item.paper?.$regex === 'paper\\s*a'));
  assert.equal(mainsPaperQuery('Essay').$or[0].paper.$regex, '^essay$');
  assert.ok(mainsPaperQuery('Paper A (Indian Language)').$or[0].paper.$regex.includes('paper'));
});

test('hidden and type-filtered menus are omitted', () => {
  const docs = [
    { key: 'a', name: 'Shown', path: '/a', icon: 'a', parentKey: '', sortOrder: 1, visible: true, studentTypes: ['pre'] },
    { key: 'b', name: 'Hidden', path: '/b', icon: 'b', parentKey: '', sortOrder: 2, visible: false, studentTypes: ['pre'] },
    { key: 'c', name: 'Mains only', path: '/c', icon: 'c', parentKey: '', sortOrder: 3, visible: true, studentTypes: ['mains'] }
  ];
  const nav = buildStudentNav(docs, { type: 'pre' });
  assert.deepEqual(nav.map(item => item.name), ['Shown']);
});

test('Essay submenu uses concise answer-writing labels for default and saved menus', () => {
  const defaultNav = buildStudentNav(DEFAULT_STUDENT_MENUS, { type: 'mains' });
  const essay = defaultNav.find(item => item.name === 'Essay');
  assert.deepEqual(essay.children.map(item => item.name), [
    'Mains Test',
    'Answer Writing',
    'Answer Evaluation',
    'Study Materials',
    'Mentorship Sessions',
    'Live Test'
  ]);
  assert.equal(essay.children[0].path, '/mains-test-essay');
  assert.equal(essay.children[0].queryParams, undefined);
  assert.equal(essay.children[1].path, '/essay-answer-writing');
  assert.ok(defaultNav.find(item => item.name === 'Mentorship Course').children
    .find(item => item.name === 'Mains Examination').children
    .some(item => item.name === 'Daily Answer Writing'));

  const savedMenus = DEFAULT_STUDENT_MENUS.map(item =>
    item.key === 'essay-daw'
      ? { ...item, name: 'Daily Answer Writing' }
      : item.key === 'essay-eval'
        ? { ...item, name: 'Daily Answer Evaluation' }
        : item
  );
  const savedEssay = buildStudentNav(savedMenus, { type: 'mains' }).find(item => item.name === 'Essay');
  assert.ok(savedEssay.children.some(item => item.name === 'Answer Writing'));
  assert.ok(savedEssay.children.some(item => item.name === 'Answer Evaluation'));
});
