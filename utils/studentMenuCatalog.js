const TYPES_ALL = ['fresh', 'pre', 'mains', 'combo'];
const TYPES_PRE = ['pre', 'combo'];
const TYPES_MAINS = ['mains', 'combo'];
const TYPES_ENROLLED = ['pre', 'mains', 'combo'];

const item = (key, name, extra = {}) => ({
  key,
  name,
  nameHi: extra.nameHi || '',
  path: extra.path || '',
  icon: extra.icon || 'chevron_right',
  parentKey: extra.parentKey || '',
  sortOrder: extra.sortOrder ?? 0,
  visible: extra.visible !== false,
  studentTypes: extra.studentTypes || TYPES_ALL,
  queryParams: extra.queryParams || {},
  expandKind: extra.expandKind || ''
});

const mainsTrack = (parentKey, types, start, shortAnswerLabels = false, testPath = '/mains-tests', routePrefix = parentKey, routeOverrides = {}) => [
  item(`${parentKey}-mains-test`, 'Mains Test', { parentKey, path: testPath, icon: 'quiz', studentTypes: types, sortOrder: start }),
  item(`${parentKey}-daw`, shortAnswerLabels ? 'Answer Writing' : 'Daily Answer Writing', { parentKey, path: routeOverrides.answerWriting || `/${routePrefix}-answer-writing`, icon: 'description', studentTypes: types, sortOrder: start + 1 }),
  item(`${parentKey}-eval`, shortAnswerLabels ? 'Answer Evaluation' : 'Daily Answer Evaluation', { parentKey, path: routeOverrides.results || `/${routePrefix}-results`, icon: 'assignment', studentTypes: types, sortOrder: start + 2 }),
  item(`${parentKey}-materials`, 'Study Materials', { parentKey, path: routeOverrides.materials || `/${routePrefix}-materials`, icon: 'library_books', studentTypes: types, sortOrder: start + 3 }),
  item(`${parentKey}-sessions`, 'Mentorship Sessions', { parentKey, path: routeOverrides.sessions || `/${routePrefix}-sessions`, icon: 'groups', studentTypes: types, sortOrder: start + 4 }),
  item(`${parentKey}-live`, 'Live Test', { parentKey, path: routeOverrides.liveTest || `/${routePrefix}-live-test`, icon: 'description', studentTypes: types, sortOrder: start + 5 })
];

const DEFAULT_STUDENT_MENUS = [
  item('dashboard', 'Dashboard', { path: '/dashboard', icon: 'dashboard', sortOrder: 10 }),
  item('demo-test', 'Demo Test', { path: '/demo-tests', icon: 'assignment', studentTypes: ['fresh'], sortOrder: 20 }),
  item('mentorship', 'Mentorship Course', { icon: 'school', studentTypes: TYPES_ENROLLED, sortOrder: 30 }),
  item('prelims-exam', 'Prelims Examination', { parentKey: 'mentorship', icon: 'quiz', studentTypes: TYPES_PRE, sortOrder: 10 }),
  item('prelims-tests', 'Tests (GS and CSAT)', { parentKey: 'prelims-exam', path: '/prelims-tests', icon: 'quiz', studentTypes: TYPES_PRE, sortOrder: 10 }),
  item('prelims-results', 'Results', { parentKey: 'prelims-exam', path: '/prelims-results', icon: 'assignment', studentTypes: TYPES_PRE, sortOrder: 20 }),
  item('pre-materials', 'Resources / Study Notes', { parentKey: 'prelims-exam', path: '/pre-materials', icon: 'library_books', studentTypes: TYPES_PRE, sortOrder: 30 }),
  item('pre-session', 'Mentorship Sessions', { parentKey: 'prelims-exam', path: '/pre-session', icon: 'groups', studentTypes: TYPES_PRE, sortOrder: 40 }),
  item('prelims-live', 'Live Test', { parentKey: 'prelims-exam', path: '/prelims-live-test', icon: 'live_tv', studentTypes: TYPES_PRE, sortOrder: 50 }),
  item('mains-exam', 'Mains Examination', { parentKey: 'mentorship', icon: 'edit_note', studentTypes: TYPES_MAINS, sortOrder: 20 }),
  ...mainsTrack('mains-exam', TYPES_MAINS, 10, false, '/mains-mentorship', 'mains-exam', {
    answerWriting: '/mains-mentorship-essay-answer-writing',
    results: '/mains-mentorship-results',
    materials: '/mains-mentorship-study-materials',
    sessions: '/mains-mentorship-sessions',
    liveTest: '/mentorship-live-test'
  }),
  item('optional-mentorship', 'Optional Mentorship Course', {
    icon: 'menu_book', studentTypes: TYPES_MAINS, sortOrder: 40, expandKind: 'optional_mentorship'
  }),
  ...mainsTrack('optional-mentorship', TYPES_MAINS, 10, false, '/optional-mentorship-tests', 'optional-mentorship'),
  item('test-series', 'Test Series', { icon: 'event_note', studentTypes: TYPES_ENROLLED, sortOrder: 50 }),
  item('prelims-series', 'Prelims Test Series', { parentKey: 'test-series', icon: 'quiz', studentTypes: TYPES_PRE, sortOrder: 10 }),
  item('prelims-series-tests', 'Tests (GS and CSAT)', { parentKey: 'prelims-series', path: '/prelims-test-series', icon: 'event_note', studentTypes: TYPES_PRE, sortOrder: 10 }),
  item('prelims-series-results', 'Results', { parentKey: 'prelims-series', path: '/prelims-test-series-results', icon: 'assignment', studentTypes: TYPES_PRE, sortOrder: 20 }),
  item('prelims-series-materials', 'Resources / Study Notes', { parentKey: 'prelims-series', path: '/prelims-test-series-materials', icon: 'library_books', studentTypes: TYPES_PRE, sortOrder: 30 }),
  item('prelims-series-sessions', 'Mentorship Sessions', { parentKey: 'prelims-series', path: '/prelims-test-series-sessions', icon: 'groups', studentTypes: TYPES_PRE, sortOrder: 40 }),
  item('mains-series', 'Mains Test Series', { parentKey: 'test-series', icon: 'edit_note', studentTypes: TYPES_MAINS, sortOrder: 20 }),
  item('mains-series-tests', 'Tests', { parentKey: 'mains-series', path: '/mains-test-series', icon: 'event_note', studentTypes: TYPES_MAINS, sortOrder: 10 }),
  item('mains-series-daw', 'Answer Writing', { parentKey: 'mains-series', path: '/mains-test-series-answer-writing', icon: 'description', studentTypes: TYPES_MAINS, sortOrder: 20 }),
  item('mains-series-eval', 'Answer Evaluation', { parentKey: 'mains-series', path: '/mains-test-series-results', icon: 'assignment', studentTypes: TYPES_MAINS, sortOrder: 30 }),
  item('mains-series-materials', 'Study Materials', { parentKey: 'mains-series', path: '/mains-mentorship-study-materials', icon: 'library_books', studentTypes: TYPES_MAINS, sortOrder: 40 }),
  item('mains-series-sessions', 'Mentorship Sessions', { parentKey: 'mains-series', path: '/mains-mentorship-sessions', icon: 'groups', studentTypes: TYPES_MAINS, sortOrder: 50 }),
  item('mains-series-live', 'Live Test', { parentKey: 'mains-series', path: '/mentorship-live-test', icon: 'description', studentTypes: TYPES_MAINS, sortOrder: 60 }),
  item('optional-series', 'Optional Test Series', {
    icon: 'edit_note', studentTypes: TYPES_MAINS, sortOrder: 60, expandKind: 'optional_series'
  }),
  item('optional-series-tests', 'Tests', {
    parentKey: 'optional-series', path: '/mains-test-series', icon: 'event_note', studentTypes: TYPES_MAINS, sortOrder: 10
  }),
  item('essay', 'Essay', { icon: 'edit_note', studentTypes: TYPES_MAINS, sortOrder: 70, expandKind: 'essay' }),
  ...mainsTrack('essay', TYPES_MAINS, 10, true, '/mains-test-essay', 'essay'),
  item('qualifying', 'Qualifying Papers', { icon: 'menu_book', studentTypes: TYPES_MAINS, sortOrder: 80, expandKind: 'qualifying' }),
  ...mainsTrack('qualifying', TYPES_MAINS, 10, false, '/qualifying-tests', 'qualifying'),
  item('live-classes', 'Live classes', { icon: 'live_tv', studentTypes: TYPES_ENROLLED, sortOrder: 90 }),
  item('live-current', 'Daily Current Affairs', { parentKey: 'live-classes', path: '/view/current', icon: 'article', studentTypes: TYPES_ENROLLED, sortOrder: 10 }),
  item('live-gs', 'G.S.', { parentKey: 'live-classes', path: '/live-gs-resources', icon: 'menu_book', studentTypes: TYPES_ENROLLED, sortOrder: 20 }),
  item('live-csat', 'CSAT', { parentKey: 'live-classes', path: '/live-csat-tests', icon: 'quiz', studentTypes: TYPES_ENROLLED, sortOrder: 30 }),
  item('support', 'Support Tickets', { path: '/support-tickets', icon: 'support', sortOrder: 100 })
];

module.exports = {
  DEFAULT_STUDENT_MENUS,
  TYPES_ALL
};
