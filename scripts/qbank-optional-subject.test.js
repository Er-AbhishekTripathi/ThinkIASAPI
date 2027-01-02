const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const express = require('express');
const TestModel = require('../models/Test');
const { formatTestForStudent } = require('../utils/helpers');

function loadModule(relativePath, dependencies) {
  const file = path.join(__dirname, '..', relativePath);
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), {
    module,
    exports: module.exports,
    require: name => name in dependencies
      ? dependencies[name]
      : require(require.resolve(name, { paths: [path.dirname(file)] }))
  });
  return module.exports;
}

test('Mains QBank optional-subject metadata reaches the student test response', async t => {
  let syncedTest;
  const route = loadModule('routes/qbank.js', {
    '../models/Test': {
      findOneAndUpdate: async (_filter, payload) => { syncedTest = payload; }
    },
    '../models/Question': { findOneAndUpdate: async () => {} },
    '../models/QbankState': { findOneAndUpdate: async () => {} },
    '../models/User': { findOne: () => ({ select: async () => ({ _id: 'admin-id' }) }) },
    '../middleware/auth': {
      auth: (_req, _res, next) => next(),
      adminAuth: (_req, _res, next) => next()
    }
  });
  const app = express();
  app.use(express.json());
  app.use('/qbank', route);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));

  const response = await fetch(`http://127.0.0.1:${server.address().port}/qbank/state`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      questions: [],
      tests: [{
        id: 'mains-geography',
        kind: 'MAINS',
        title: 'Geography Main Test',
        titleHi: 'भूगोल मुख्य परीक्षा',
        subject: 'Geography',
        optionalSubject: '  Geography  ',
        paper: ' GS-I ',
        description: '<p>Geography test description</p>',
        descriptionHi: '<p>भूगोल परीक्षा विवरण</p>',
        status: 'live',
        start: '2026-12-28T18:00',
        end: '2026-12-30T23:00',
        duration: 180,
        questionIds: []
      }]
    })
  });

  assert.equal(response.status, 200);
  assert.equal(syncedTest.qbankKind, 'mains');
  assert.equal(syncedTest.subject, 'Geography');
  assert.equal(syncedTest.optionalSubject, 'Geography');
  assert.equal(syncedTest.paper, 'GS-I');
  assert.equal(syncedTest.titleHi, 'भूगोल मुख्य परीक्षा');
  assert.equal(syncedTest.description, '<p>Geography test description</p>');
  assert.equal(syncedTest.descriptionHi, '<p>भूगोल परीक्षा विवरण</p>');
  assert.equal(Object.hasOwn(syncedTest, 'introPage'), false);
  assert.equal(Object.hasOwn(syncedTest, 'introPageHi'), false);
  assert.ok(TestModel.schema.path('paper'));
  assert.equal(+syncedTest.endTime, +new Date('2026-12-30T23:00'));
  assert.ok(TestModel.schema.path('subject'));
  assert.ok(TestModel.schema.path('titleHi'));
  assert.ok(TestModel.schema.path('optionalSubject'));
  assert.ok(TestModel.schema.path('descriptionHi'));

  const studentTest = formatTestForStudent({
    ...syncedTest,
    _id: 'student-test-id',
    questions: []
  });
  assert.equal(studentTest.optionalSubject, 'Geography');
  assert.equal(studentTest.titleHi, 'भूगोल मुख्य परीक्षा');
  assert.equal(studentTest.paper, '');
  assert.equal(studentTest.descriptionHi, '<p>भूगोल परीक्षा विवरण</p>');

  const essayResponse = await fetch(`http://127.0.0.1:${server.address().port}/qbank/state`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      questions: [],
      tests: [{
        id: 'mains-essay',
        kind: 'MAINS',
        title: 'Essay Test',
        subject: 'Essay',
        paper: 'GS-I',
        intro: '<p>Essay instructions</p>',
        introHi: '<p>निबंध निर्देश</p>',
        status: 'live',
        start: '2026-12-28T18:00',
        end: '2026-12-30T23:00',
        duration: 180,
        questionIds: []
      }]
    })
  });
  assert.equal(essayResponse.status, 200);
  assert.equal(syncedTest.subject, 'Essay');
  assert.equal(syncedTest.paper, 'Essay');
  assert.equal(syncedTest.introPage, '<p>Essay instructions</p>');
  assert.equal(syncedTest.introPageHi, '<p>निबंध निर्देश</p>');
});

test('QBank sync stores bilingual test titles and descriptions', async t => {
  let syncedTest;
  const route = loadModule('routes/qbank.js', {
    '../models/Test': {
      findOneAndUpdate: async (_filter, payload) => { syncedTest = payload; }
    },
    '../models/Question': { findOneAndUpdate: async () => {} },
    '../models/QbankState': { findOneAndUpdate: async () => {} },
    '../models/User': { findOne: () => ({ select: async () => ({ _id: 'admin-id' }) }) },
    '../middleware/auth': {
      auth: (_req, _res, next) => next(),
      adminAuth: (_req, _res, next) => next()
    }
  });
  const app = express();
  app.use(express.json());
  app.use('/qbank', route);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));

  const response = await fetch(`http://127.0.0.1:${server.address().port}/qbank/state`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      questions: [],
      tests: [{
        id: 'bilingual-test',
        kind: 'MAINS',
        title: 'Bilingual test',
        titleHi: 'द्विभाषी टेस्ट',
        description: '<p>English description</p>',
        descriptionHi: '<p>हिंदी विवरण</p>',
        status: 'draft',
        duration: 180,
        questionIds: []
      }]
    })
  });

  assert.equal(response.status, 200);
  assert.equal(syncedTest.description, '<p>English description</p>');
  assert.equal(syncedTest.descriptionHi, '<p>हिंदी विवरण</p>');
  assert.equal(syncedTest.titleHi, 'द्विभाषी टेस्ट');
});

test('QBank sync preserves copied introductions when the draft has no per-test content', async t => {
  const existing = {
    introPage: '<p>Copied English introduction</p>',
    introPageHi: '<p>कॉपी किया गया परिचय</p>',
    descriptionHi: '<p>Saved Hindi description</p>'
  };
  let syncedTest;
  const route = loadModule('routes/qbank.js', {
    '../models/Test': {
      findOneAndUpdate: async (_filter, payload) => { syncedTest = { ...existing, ...payload }; }
    },
    '../models/Question': { findOneAndUpdate: async () => {} },
    '../models/QbankState': { findOneAndUpdate: async () => {} },
    '../models/User': { findOne: () => ({ select: async () => ({ _id: 'admin-id' }) }) },
    '../middleware/auth': {
      auth: (_req, _res, next) => next(),
      adminAuth: (_req, _res, next) => next()
    }
  });
  const app = express();
  app.use(express.json());
  app.use('/qbank', route);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));

  const response = await fetch(`http://127.0.0.1:${server.address().port}/qbank/state`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      questions: [],
      tests: [{
        id: 'mains-copied-intro',
        kind: 'MAINS',
        title: 'Mains test',
        status: 'live',
        duration: 180,
        questionIds: [],
        intro: '',
        introHi: ''
      }]
    })
  });

  assert.equal(response.status, 200);
  assert.equal(syncedTest.introPage, existing.introPage);
  assert.equal(syncedTest.introPageHi, existing.introPageHi);
  assert.equal(syncedTest.descriptionHi, existing.descriptionHi);
});

test('QBank Suite Hindi options are synchronized to test questions', async t => {
  let syncedQuestion;
  const route = loadModule('routes/qbank.js', {
    '../models/Test': { findOneAndUpdate: async () => {} },
    '../models/Question': {
      findOneAndUpdate: async (_filter, payload) => { syncedQuestion = payload; }
    },
    '../models/QbankState': { findOneAndUpdate: async () => {} },
    '../models/User': { findOne: () => ({ select: async () => ({ _id: 'admin-id' }) }) },
    '../middleware/auth': {
      auth: (_req, _res, next) => next(),
      adminAuth: (_req, _res, next) => next()
    }
  });
  const app = express();
  app.use(express.json());
  app.use('/qbank', route);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));

  const response = await fetch(`http://127.0.0.1:${server.address().port}/qbank/state`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      questions: [{
        id: 'prelims-question-1',
        en: 'Choose the correct combination',
        hi: 'सही संयोजन चुनें',
        options: ['1 and 2', '2 and 3', '3 only', '3 and 4'],
        optionsHi: ['1 और 2', '2 और 3', 'केवल 3', '3 और 4'],
        contentType: 'math',
        formulaLatex: '\\frac{1}{2}',
        optionFormulas: ['x^2', '', '', ''],
        correct: 'C'
      }],
      tests: []
    })
  });

  assert.equal(response.status, 200);
  assert.equal(syncedQuestion.contentType, 'math');
  assert.equal(syncedQuestion.formulaLatex, '\\frac{1}{2}');
  assert.equal(syncedQuestion.correctAnswer, 2);
  assert.deepEqual(
    JSON.parse(JSON.stringify(syncedQuestion.options)),
    [
      { english: '1 and 2', hindi: '1 और 2', formulaLatex: 'x^2' },
      { english: '2 and 3', hindi: '2 और 3', formulaLatex: '' },
      { english: '3 only', hindi: 'केवल 3', formulaLatex: '' },
      { english: '3 and 4', hindi: '3 और 4', formulaLatex: '' }
    ]
  );
});

test('QBank state sanitizes both rich question-paper instructions before saving', async t => {
  let savedState;
  const route = loadModule('routes/qbank.js', {
    '../models/Test': { findOneAndUpdate: async () => {} },
    '../models/Question': { findOneAndUpdate: async () => {} },
    '../models/QbankState': {
      findOneAndUpdate: async (_filter, update) => { savedState = update.state; }
    },
    '../models/User': { findOne: () => ({ select: async () => ({ _id: 'admin-id' }) }) },
    '../middleware/auth': {
      auth: (_req, _res, next) => next(),
      adminAuth: (_req, _res, next) => next()
    }
  });
  const app = express();
  app.use(express.json());
  app.use('/qbank', route);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));

  const response = await fetch(`http://127.0.0.1:${server.address().port}/qbank/state`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      questions: [],
      tests: [],
      questionPaperInstructions: {
        en: {
          heading: 'INSTRUCTIONS',
          html: '<p style="color:#ff0000;text-align:center"><span style="font-size:32px">English</span> <script>alert(1)</script><img src="javascript:alert(1)" onerror="alert(1)"></p>'
        },
        hi: { heading: 'अनुदेश', html: '<p>हिंदी निर्देश</p>' }
      }
    })
  });

  assert.equal(response.status, 200);
  const englishHtml = savedState.questionPaperInstructions.en.html;
  assert.match(englishHtml, /English/);
  assert.match(englishHtml, /color:\s*#ff0000/);
  assert.match(englishHtml, /text-align:\s*center/);
  assert.match(englishHtml, /font-size:\s*32px/);
  assert.doesNotMatch(englishHtml, /<script|javascript:|onerror/i);
  assert.equal(savedState.questionPaperInstructions.hi.html, '<p>हिंदी निर्देश</p>');
});

test('Mains test API defaults to tests without an optional subject and supports subject links', async () => {
  const filters = [];
  const readyAfter = new Date(Date.now() + 60_000);
  const testRecords = [
    { title: 'Questionless test', questionUids: [], endTime: readyAfter },
    { title: 'Question-ready test', questionUids: ['question-1'], endTime: readyAfter }
  ];
  const Test = {
    find: filter => {
      filters.push(filter);
      const query = {
        populate: () => query,
        sort: () => query,
        exec: async () => testRecords
      };
      return query;
    }
  };
  const QbankState = {
    findOne: () => {
      const query = {
        sort: () => query,
        select: () => query,
        lean: async () => ({ state: { tests: [] } })
      };
      return query;
    }
  };
  const testService = loadModule('services/testService.js', {
    '../models/Test': Test,
    '../models/Result': {},
    '../models/Question': {},
    '../models/QbankState': QbankState,
    '../models/TestSeries': {},
    '../models/ExamReopen': { find: () => ({ select: async () => [] }) }
  });

  const generalMains = await testService.getAvailableMainsTestsForStudent('student-id');
  const geographyMains = await testService.getAvailableMainsTestsForStudent('student-id', 'Geography');
  const essayMains = await testService.getAvailableMainsTestsForStudent('student-id', '', false, 'Essay');

  assert.equal(filters[0].qbankKind, 'mains');
  assert.equal(filters[0].$or[0].optionalSubject, '');
  assert.equal(filters[0].$or[1].optionalSubject.$exists, false);
  assert.equal(filters[1].optionalSubject, 'Geography');
  assert.equal(filters[1].$or, undefined);
  assert.equal(filters[0].$nor[0].paper.$regex, '^essay$');
  assert.equal(filters[0].$nor[1].subject.$regex, '^essay$');
  assert.ok(filters[0].$nor.some(item => item.paper?.$regex === 'paper\\s*a'));
  assert.ok(filters[0].$nor.some(item => item.paper?.$regex === 'paper\\s*b'));
  assert.equal(filters[2].$or[0].paper.$regex, '^essay$');
  assert.equal(filters[2].$or[1].subject.$regex, '^essay$');
  assert.deepEqual(generalMains.map(item => item.title), ['Question-ready test']);
  assert.deepEqual(geographyMains.map(item => item.title), ['Question-ready test']);
  assert.deepEqual(essayMains.map(item => item.title), ['Question-ready test']);
  assert.equal(await testService.isStudentTestVisible({ isActive: true, questionUids: [] }), false);
  assert.equal(await testService.isStudentTestVisible({ isActive: true, questionUids: ['question-1'] }), true);
  const prelimsTests = await testService.getAvailableTestsForStudent('student-id');
  assert.deepEqual(prelimsTests.map(item => item.title), ['Question-ready test']);

  let requestedSubject;
  let requestedPaperValue;
  const controller = loadModule('controllers/testController.js', {
    '../services/testService': {
      getAvailableMainsTestsForStudent: async (_userId, subject, _includeOptional, requestedPaper) => {
        requestedSubject = subject;
        requestedPaperValue = requestedPaper;
        return [];
      },
      getAvailableTestsForStudent: async () => []
    },
    '../services/resultService': { getStudentTestResult: async () => null },
    '../utils/helpers': { formatTestForStudent: test => test },
    '../middleware/errorHandler': { handleError: () => {} },
    '../utils/messages': { en: { serverError: 'Server error' } },
    '../utils/examAccess': { examWindow: () => ({}), activeReopen: async () => null },
    '../utils/planAccess': { canAccessPlan: () => true },
    '../models/ProctorSession': {}
  });
  await controller.getTests(
    {
      user: { role: 'student', type: 'mains', _id: 'student-id' },
      query: { kind: 'mains', optionalSubject: ' Geography ' }
    },
    { json: () => {} }
  );
  assert.equal(requestedSubject, 'Geography');
  await controller.getTests(
    {
      user: { role: 'student', type: 'mains', _id: 'student-id' },
      query: { kind: 'mains', paper: ' Essay ' }
    },
    { json: () => {} }
  );
  assert.equal(requestedPaperValue, 'Essay');
});
