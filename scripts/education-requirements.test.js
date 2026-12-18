const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseCSV, validateQuestions, parseQuestionImportFile } = require('../utils/questionImport');
const { mergePlanAccess } = require('../utils/planAccess');
const { visibleAudiences, audienceTypes } = require('../utils/notificationAudience');
const { normalizeMaterialLink } = require('../utils/materialLink');
const TestSeries = require('../models/TestSeries');
const Question = require('../models/Question');
const mongoose = require('mongoose');
const { getTestSeriesEndTime, shouldCompleteTestSeries } = require('../utils/testSeriesSchedule');

const question = () => ({ question: {english: 'Capital of India?', hindi: 'भारत की राजधानी?'}, description: {english:'',hindi:''}, options: ['Delhi','Mumbai','Chennai','Kolkata'].map(english=>({english,hindi:''})), correctAnswer: 0, tags: [] });
const series = changes => new TestSeries({ kind:'mains', name:'Series', description:'Practice', startDate:'2026-09-01', endDate:'2026-09-30', testDates:[{date:'2026-09-10',time:'09:00',duration:180}], createdBy: new mongoose.Types.ObjectId(), ...changes });

test('CSV preserves Hindi, commas, escaped quotes and multiline fields', () => {
  const rows = parseCSV('\uFEFFQuestion (English),Question (Hindi),Option A (English),Option B (English),Option C (English),Option D (English),Correct Answer,Description (English)\r\n"Capital, of India?",भारत की राजधानी?,Delhi,Mumbai,Chennai,Kolkata,A,"Line 1\nA ""quoted"" explanation"');
  validateQuestions(rows);
  assert.equal(rows[0].question.hindi, 'भारत की राजधानी?');
  assert.equal(rows[0].description.english, 'Line 1\nA "quoted" explanation');
  assert.equal(rows[0].correctAnswer, 0);
});
test('malformed CSV and invalid question rows fail before persistence', () => {
  assert.throws(()=>parseCSV('Question (English)\n"unfinished'), /unclosed/);
  assert.throws(()=>parseCSV('a,b\n1,2,3'), /column count/);
  assert.throws(()=>parseCSV('a,a\n1,2'), /duplicate headers/);
  assert.throws(()=>validateQuestions([{...question(),correctAnswer:4}]), /correctAnswer/);
  assert.throws(()=>validateQuestions([{...question(),options:[]}]), /four English options/);
  assert.throws(()=>validateQuestions([]), /between 1 and 1000/);
});
test('questions may omit explanations while retaining bilingual options', async () => {
  const document = new Question({...question(),createdBy:new mongoose.Types.ObjectId()});
  await document.validate();
  assert.equal(document.question.hindi, 'भारत की राजधानी?');
});
test('series validates schedule range, unique slots and time format', async () => {
  await series({}).validate();
  const subjectSeries = series({ subject: 'Polity', optionalSubject: 'History' });
  await subjectSeries.validate();
  assert.equal(subjectSeries.subject, 'Polity');
  assert.equal(subjectSeries.optionalSubject, 'History');
  await assert.rejects(series({endDate:'2026-08-01'}).validate(), /valid start and end date/);
  await assert.rejects(series({testDates:[]}).validate(), /between 1 and 1000/);
  await assert.rejects(series({testDates:[{date:'2026-10-01',time:'09:00',duration:180}]}).validate(), /within the series/);
  await assert.rejects(series({testDates:[{date:'2026-09-10',time:'25:00',duration:180}]}).validate());
  await assert.rejects(series({testDates:[{date:'2026-09-10',time:'09:00',duration:180},{date:'2026-09-10',time:'09:00',duration:180}]}).validate(), /Duplicate/);
});
test('test series completes only after its last scheduled test slot ends', () => {
  const schedule = {
    status: 'live',
    isActive: true,
    testDates: [
      { date: '2026-12-09', time: '10:00', duration: 60 },
      { date: '2026-12-10', time: '09:30', duration: 120 }
    ]
  };
  const end = getTestSeriesEndTime(schedule);

  assert.equal(end.toISOString(), '2026-12-10T06:00:00.000Z');
  assert.equal(shouldCompleteTestSeries(schedule, new Date('2026-12-10T05:59:59.999Z')), false);
  assert.equal(shouldCompleteTestSeries(schedule, new Date('2026-12-10T06:00:00.000Z')), true);
  assert.equal(shouldCompleteTestSeries({ ...schedule, status: 'draft' }, new Date('2026-12-11')), false);
});
test('upgrade retains previous access including combo', () => {
  assert.equal(mergePlanAccess('fresh','pre'),'pre');
  assert.equal(mergePlanAccess('pre','mains'),'combo');
  assert.equal(mergePlanAccess('mains','pre'),'combo');
  assert.equal(mergePlanAccess('combo','pre'),'combo');
});
test('notification feed and push audiences agree for combined subscriptions', () => {
  assert.deepEqual(visibleAudiences('combo'),['all','pre','mains','combo']);
  assert.deepEqual(visibleAudiences('pre'),['all','pre']);
  assert.deepEqual(visibleAudiences('mains'),['all','mains']);
  assert.deepEqual(visibleAudiences('fresh'),['fresh']);
  assert.deepEqual(audienceTypes('all'),['pre','mains','combo']);
  assert.deepEqual(audienceTypes('pre'),['pre','combo']);
  assert.deepEqual(audienceTypes('mains'),['mains','combo']);
  assert.ok(!visibleAudiences('fresh').includes('all'));
  assert.ok(!visibleAudiences('pre').includes('mains'));
});
test('plan pages stay on the purchased exam track', () => {
  const { canAccessPlan } = require('../utils/planAccess');
  assert.equal(canAccessPlan('pre','mains'), false);
  assert.equal(canAccessPlan('mains','pre'), false);
  assert.equal(canAccessPlan('fresh','pre'), false);
  assert.equal(canAccessPlan('combo','mains'), true);
  assert.equal(canAccessPlan('pre','pre'), true);
});
test('Drive links keep the correct file or folder and resource key', () => {
  assert.equal(normalizeMaterialLink('https://drive.google.com/open?id=abc-123&resourcekey=secret'), 'https://drive.google.com/file/d/abc-123/view?resourcekey=secret');
  assert.equal(normalizeMaterialLink('https://drive.google.com/drive/folders/folder123'), 'https://drive.google.com/drive/folders/folder123');
  assert.equal(normalizeMaterialLink('https://docs.google.com/document/d/abc/edit'), 'https://docs.google.com/document/d/abc/edit');
  assert.throws(()=>normalizeMaterialLink('javascript:alert(1)'), /HTTP/);
});
test('Google Sheet links convert to CSV export and exam windows honour reopen', () => {
  const { sheetCsvUrl, sheetParts } = require('../utils/googleSheetImport');
  const { examWindow } = require('../utils/examAccess');
  const { getMenuItems } = require('../utils/helpers');
  const url = 'https://docs.google.com/spreadsheets/d/abc123XYZ/edit?gid=99#gid=99';
  assert.deepEqual(sheetParts(url), { id: 'abc123XYZ', gid: '99' });
  assert.equal(sheetCsvUrl(url), 'https://docs.google.com/spreadsheets/d/abc123XYZ/export?format=csv&gid=99');
  assert.throws(() => sheetParts('https://example.com/sheet'), /valid Google Sheet/);
  const future = new Date(Date.now() + 60 * 1000);
  const past = new Date(Date.now() - 60 * 1000);
  const later = new Date(Date.now() + 120 * 1000);
  assert.equal(examWindow({ startTime: future, endTime: later }, null).waiting, true);
  assert.equal(examWindow({ startTime: past, endTime: later }, null).canTake, true);
  assert.equal(examWindow({ startTime: past, endTime: past }, { until: later }).canTake, true);
  assert.equal(examWindow({ startDateTime: past, endDateTime: past }, { until: later }).canTake, true);
  assert.equal(examWindow({ startTime: past, endTime: past }, { until: later }).endTime, later);
  const menuWithoutOptionalMasters = getMenuItems({ role: 'student', type: 'mains' });
  assert.ok(!menuWithoutOptionalMasters.some(item => item.name === 'Optional Mentorship Course'));
  assert.ok(!menuWithoutOptionalMasters.some(item => item.name === 'Optional Test Series'));
  const combo = getMenuItems(
    { role: 'student', type: 'combo' },
    ['History', 'Geography', 'PSIR', 'Hindi', 'Mathematics']
  );
  const mentorship = combo.find(item => item.name === 'Mentorship Course');
  const testSeries = combo.find(item => item.name === 'Test Series');
  const prelimsExam = mentorship.children.find(item => item.name === 'Prelims Examination');
  const mainsExam = mentorship.children.find(item => item.name === 'Mains Examination');
  assert.ok(prelimsExam.children.some(child => child.path === '/prelims-tests'));
  assert.ok(!prelimsExam.children.some(child => child.path === '/prelims-test-series'));
  assert.ok(mainsExam.children.some(child => child.path === '/mains-exam-sessions'));
  assert.ok(!mainsExam.children.some(child => child.path === '/pre-session'));
  assert.ok(testSeries.children.some(item => item.name === 'Prelims Test Series' && item.children.some(child => child.path === '/prelims-test-series')));
  assert.ok(testSeries.children.some(item => item.name === 'Mains Test Series' && item.children.some(child => child.path === '/mains-test-series')));
  const optionalMentorship = combo.find(item => item.name === 'Optional Mentorship Course');
  const historyOptional = optionalMentorship.children.find(item => item.name === 'History');
  assert.ok(historyOptional.children.some(child => child.path === '/optional-mentorship-answer-writing'));
  const historyMainTest = historyOptional.children.find(child => child.name === 'Mains Test');
  assert.equal(historyMainTest.path, '/optional-mentorship-tests');
  assert.equal(historyMainTest.queryParams.optionalSubject, 'History');
  const geographyOptional = optionalMentorship.children.find(item => item.name === 'Geography');
  const geographyMainTest = geographyOptional.children.find(child => child.name === 'Mains Test');
  assert.equal(geographyMainTest.path, '/optional-mentorship-tests');
  assert.equal(geographyMainTest.queryParams.optionalSubject, 'Geography');
  const optionalTestSeries = combo.find(item => item.name === 'Optional Test Series');
  const historySeries = optionalTestSeries.children.find(item => item.name === 'History').children[0];
  const geographySeries = optionalTestSeries.children.find(item => item.name === 'Geography').children[0];
  assert.equal(historySeries.path, '/mains-test-series');
  assert.equal(historySeries.queryParams.optionalSubject, 'History');
  assert.equal(geographySeries.queryParams.optionalSubject, 'Geography');
  assert.notEqual(
    historyMainTest.queryParams.optionalSubject,
    geographyMainTest.queryParams.optionalSubject
  );
  const customOptionalMenu = getMenuItems(
    { role: 'student', type: 'mains' },
    ['  Sociology  ', 'sociology', 'Anthropology']
  ).find(item => item.name === 'Optional Mentorship Course');
  assert.deepEqual(
    customOptionalMenu.children.map(item => item.name),
    ['Sociology', 'Anthropology']
  );
  assert.equal(
    customOptionalMenu.children.find(item => item.name === 'Sociology').children
      .find(item => item.name === 'Mains Test').queryParams.optionalSubject,
    'Sociology'
  );
  const customSeriesMenu = getMenuItems(
    { role: 'student', type: 'mains' },
    ['Sociology', 'Anthropology']
  ).find(item => item.name === 'Optional Test Series');
  assert.deepEqual(customSeriesMenu.children.map(item => item.name), ['Sociology', 'Anthropology']);
  const qualifyingMenu = combo.find(item => item.name === 'Qualifying Papers');
  assert.ok(qualifyingMenu);
  assert.deepEqual(qualifyingMenu.children.map(item => item.name), ['Paper A (Indian Language)', 'Paper B (English)']);
  assert.ok(qualifyingMenu.children.find(item => item.name === 'Paper B (English)'));
  const essayMenu = combo.find(item => item.name === 'Essay');
  assert.ok(essayMenu);
  const essayMainTest = essayMenu.children.find(child => child.path === '/mains-test-essay');
  assert.ok(essayMainTest);
  assert.equal(essayMainTest.queryParams, undefined);
  assert.ok(essayMenu.children.some(child => child.path === '/essay-answer-writing'));
  assert.ok(combo.some(item => item.name === 'Live classes'));
  assert.ok(combo.some(item => item.path === '/support-tickets'));
  const { slotDateTime, calendarDay } = require('../utils/istTime');
  const slot = slotDateTime({ date: '2026-09-23T00:00:00.000Z', time: '09:00' });
  assert.equal(calendarDay(slot), '2026-09-23');
  assert.equal(slot.getUTCHours(), 3);
  assert.equal(slot.getUTCMinutes(), 30);
  const mainsMenu = getMenuItems(
    { role: 'student', type: 'mains' },
    ['History', 'Geography', 'PSIR', 'Hindi', 'Mathematics']
  );
  const mainsMentorship = mainsMenu.find(item => item.name === 'Mentorship Course');
  const mainsGroup = mainsMentorship.children.find(item => item.name === 'Mains Examination');
  assert.ok(mainsGroup.children.some(child => child.path === '/mains-exam-sessions'));
  assert.ok(!mainsGroup.children.some(child => child.path === '/pre-session'));
  assert.ok(!mainsMentorship.children.some(item => item.name === 'Prelims Examination'));
  const mainsSeries = mainsMenu.find(item => item.name === 'Test Series').children.find(item => item.name === 'Mains Test Series');
  assert.ok(mainsSeries.children.some(child => child.path === '/mains-test-series'));
});

test('Google Sheet import retries alternate CSV export endpoints when the first export is blocked', async () => {
  const { fetchSheetQuestions } = require('../utils/googleSheetImport');
  const originalFetch = global.fetch;
  const calls = [];
  global.fetch = async (url) => {
    calls.push(String(url));
    if (String(url).includes('/export?format=csv')) {
      return { ok: false, status: 403, text: async () => 'Forbidden' };
    }
    if (String(url).includes('/gviz/tq')) {
      return { ok: true, text: async () => 'Question (English),Question (Hindi),Option A (English),Option B (English),Option C (English),Option D (English),Correct Answer\nCapital of India?,भारत की राजधानी?,Delhi,Mumbai,Chennai,Kolkata,A' };
    }
    return { ok: false, status: 404, text: async () => 'Not found' };
  };

  try {
    const rows = await fetchSheetQuestions('https://docs.google.com/spreadsheets/d/abc123XYZ/edit?gid=99#gid=99');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].question.english, 'Capital of India?');
    assert.ok(calls.some(call => call.includes('/gviz/tq')));
  } finally {
    global.fetch = originalFetch;
  }
});

test('DOCX uploads are converted into the same question schema as CSV files', async () => {
  const mammoth = require('mammoth');
  const originalExtract = mammoth.extractRawText;
  mammoth.extractRawText = async () => {
    return {
      value: `Question 1\nWhat is the capital of India?\nA) Delhi\nB) Mumbai\nC) Chennai\nD) Kolkata\nAnswer: A\nExplanation: Delhi is the capital city.`
    };
  };

  try {
    const rows = await parseQuestionImportFile(Buffer.from('fake-docx'), 'questions.docx');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].question.english, 'What is the capital of India?');
    assert.deepEqual(rows[0].options.map(item => item.english), ['Delhi', 'Mumbai', 'Chennai', 'Kolkata']);
    assert.equal(rows[0].correctAnswer, 0);
    assert.ok(rows[0].description.english.includes('Delhi is the capital city'));
  } finally {
    mammoth.extractRawText = originalExtract;
  }
});
test('web and app login accept the same student email regardless of case, and mobile number', () => {
  const { loginQuery } = require('../utils/loginAccount');
  const byEmail = loginQuery('  App.User@Email.COM ');
  assert.ok(byEmail.$or.some(item => item.email === 'app.user@email.com'));
  const byPhone = loginQuery('9415778282');
  assert.ok(byPhone.$or.some(item => item.phone === '9415778282'));
  assert.ok(byPhone.$or.some(item => item.phone === '+919415778282'));
});

