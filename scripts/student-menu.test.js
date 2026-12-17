const { test } = require('node:test');
const assert = require('node:assert/strict');
const { getMenuItems } = require('../utils/helpers');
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

test('hidden and type-filtered menus are omitted', () => {
  const docs = [
    { key: 'a', name: 'Shown', path: '/a', icon: 'a', parentKey: '', sortOrder: 1, visible: true, studentTypes: ['pre'] },
    { key: 'b', name: 'Hidden', path: '/b', icon: 'b', parentKey: '', sortOrder: 2, visible: false, studentTypes: ['pre'] },
    { key: 'c', name: 'Mains only', path: '/c', icon: 'c', parentKey: '', sortOrder: 3, visible: true, studentTypes: ['mains'] }
  ];
  const nav = buildStudentNav(docs, { type: 'pre' });
  assert.deepEqual(nav.map(item => item.name), ['Shown']);
});
