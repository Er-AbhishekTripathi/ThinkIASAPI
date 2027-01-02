const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const express = require('express');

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

test('Mains test-series listing separates unassigned series from subject-specific series', async t => {
  const capturedFilters = [];
  const emptyQuery = value => ({ select: () => ({ lean: async () => value }) });
  const route = loadModule('routes/testSeries.js', {
    '../models/TestSeries': {
      find: filter => {
        capturedFilters.push(filter);
        return { sort: async () => [] };
      }
    },
    '../models/Test': { find: () => emptyQuery([]) },
    '../models/Question': {},
    '../models/MainsQuestion': {},
    '../models/Result': { find: () => emptyQuery([]) },
    '../models/ExamReopen': { find: () => ({ select: () => ({ lean: async () => [] }) }) },
    '../models/User': {},
    '../middleware/auth': {
      auth: (req, _res, next) => {
        req.user = { role: 'student', type: 'mains', _id: 'student-id' };
        next();
      },
      adminAuth: (_req, _res, next) => next()
    },
    '../services/firebaseNotificationService': { publishSystemNotification: async () => {} },
    '../services/testSeriesLifecycle': { closeExpiredTestSeries: async () => {} },
    '../utils/examAccess': { examWindow: () => ({}) },
    '../utils/istTime': { slotDateTime: () => new Date(), calendarDay: () => '', fromIst: () => new Date() }
  });
  const app = express();
  app.use('/mains-ts', route('mains'));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));

  const baseUrl = `http://127.0.0.1:${server.address().port}/mains-ts/student/all`;
  const generalResponse = await fetch(baseUrl);
  assert.equal(generalResponse.status, 200);
  assert.deepEqual(JSON.parse(JSON.stringify(capturedFilters[0])), {
    kind: 'mains',
    $or: [{ status: 'live', isActive: true }],
    optionalSubject: { $in: ['', null] }
  });

  const allResponse = await fetch(`${baseUrl}?includeOptionalSubjects=true`);
  assert.equal(allResponse.status, 200);
  assert.deepEqual(JSON.parse(JSON.stringify(capturedFilters[1])), {
    kind: 'mains',
    $or: [{ status: 'live', isActive: true }]
  });

  const subjectResponse = await fetch(`${baseUrl}?optionalSubject=History`);
  assert.equal(subjectResponse.status, 200);
  assert.deepEqual(JSON.parse(JSON.stringify(capturedFilters[2])), {
    kind: 'mains',
    $or: [{ status: 'live', isActive: true }],
    optionalSubject: { $regex: '^History$', $options: 'i' }
  });
});

test('Mains test listing includes optional subjects only when requested', async () => {
  const filters = [];
  const test = {
    _id: 'optional-test',
    questionUids: ['question-1'],
    endTime: new Date(Date.now() + 60_000)
  };
  const testService = loadModule('services/testService.js', {
    '../models/Test': {
      find: filter => {
        filters.push(filter);
        const query = {
          populate: () => query,
          sort: () => query,
          exec: async () => [test]
        };
        return query;
      }
    },
    '../models/Result': {},
    '../models/Question': {},
    '../models/QbankState': {
      findOne: () => ({
        sort() { return this; },
        select() { return this; },
        lean: async () => null
      })
    },
    '../models/TestSeries': {},
    '../models/ExamReopen': {
      find: () => ({
        select() { return this; },
        then: resolve => Promise.resolve([]).then(resolve)
      })
    }
  });

  const allSubjectTests = await testService.getAvailableMainsTestsForStudent('student-id', '', true);
  assert.deepEqual(allSubjectTests.map(item => item._id), ['optional-test']);
  assert.equal(Object.prototype.hasOwnProperty.call(filters[0], 'optionalSubject'), false);

  await testService.getAvailableMainsTestsForStudent('student-id');
  assert.deepEqual(JSON.parse(JSON.stringify(filters[1].$or)), [
    { optionalSubject: '' },
    { optionalSubject: { $exists: false } },
    { optionalSubject: null }
  ]);
});

test('student series listing supports all-subject queries and returns scheduled slots', async t => {
  const papers = [
    { _id: 'exam-ready', seriesId: 'series-ready', slotId: 'slot-ready', title: 'Ready test', questionUids: ['question-1'] },
    { _id: 'exam-empty', seriesId: 'series-ready', slotId: 'slot-empty', title: 'Empty test', questionUids: [] },
    { _id: 'exam-only-empty', seriesId: 'series-empty', slotId: 'slot-only-empty', title: 'Empty series test', questionUids: [] }
  ];
  const makeSeries = (id, name, slotIds, optionalSubject) => {
    const item = {
      _id: id,
      name,
      optionalSubject,
      kind: 'mains',
      status: 'live',
      isActive: true,
      startDate: '2026-12-01',
      endDate: '2026-12-30',
      testDates: slotIds.map(slotId => ({ _id: slotId, date: '2026-12-02', time: '21:00', duration: 180 })),
      toObject() {
        return {
          _id: this._id,
          name: this.name,
          kind: this.kind,
          status: this.status,
          isActive: this.isActive,
          startDate: this.startDate,
          endDate: this.endDate,
          testDates: this.testDates.map(slot => ({ ...slot }))
        };
      }
    };
    item.testDates.id = slotId => item.testDates.find(slot => slot._id === slotId);
    return item;
  };
  const series = [
    makeSeries('series-ready', 'Geography Series', ['slot-ready', 'slot-empty'], 'Geography'),
    makeSeries('series-empty', 'History Series', ['slot-only-empty'], 'History')
  ];
  const seriesById = new Map(series.map(item => [item._id, item]));
  const Test = {
    findOne: filter => {
      const paper = papers.find(item => item.seriesId === String(filter.seriesId) && item.slotId === String(filter.slotId));
      const document = paper ? { ...paper, save: async () => {} } : null;
      const query = {
        select: () => query,
        lean: async () => document,
        then: (resolve, reject) => Promise.resolve(document).then(resolve, reject)
      };
      return query;
    },
    find: filter => {
      const seriesIds = filter.seriesId.$in.map(String);
      const documents = papers.filter(item => seriesIds.includes(item.seriesId)).map(item => ({ ...item }));
      const query = { select: () => query, lean: async () => documents };
      return query;
    },
    deleteMany: async () => ({ deletedCount: 0 })
  };
  const route = loadModule('routes/testSeries.js', {
    '../models/TestSeries': {
      find: filter => ({
        sort: async () => filter.optionalSubject?.$regex
          ? series.filter(item => new RegExp(filter.optionalSubject.$regex, filter.optionalSubject.$options).test(item.optionalSubject))
          : series
      }),
      findOne: async filter => seriesById.get(String(filter._id)) || null
    },
    '../models/Test': Test,
    '../models/Question': {},
    '../models/MainsQuestion': {},
    '../models/Result': { find: () => ({ select: () => ({ lean: async () => [] }) }) },
    '../models/ExamReopen': { find: () => ({ select: () => ({ lean: async () => [] }) }) },
    '../models/User': {},
    '../middleware/auth': {
      auth: (req, _res, next) => {
        req.user = { role: 'student', type: 'mains', _id: 'student-id' };
        next();
      },
      adminAuth: (_req, _res, next) => next()
    },
    '../services/firebaseNotificationService': { publishSystemNotification: async () => {} },
    '../services/testSeriesLifecycle': { closeExpiredTestSeries: async () => {} },
    '../utils/examAccess': { examWindow: () => ({}) },
    '../utils/istTime': { slotDateTime: () => new Date('2026-12-02T15:30:00Z'), calendarDay: () => '', fromIst: () => new Date() }
  });
  const app = express();
  app.use('/mains-ts', route('mains'));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));

  const baseUrl = `http://127.0.0.1:${server.address().port}/mains-ts`;
  const response = await fetch(`${baseUrl}/student/all?optionalSubject=Geography`);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.data.map(item => item.name), ['Geography Series']);
  assert.equal(body.data[0].totalTests, 2);
  assert.deepEqual(body.data[0].testDates.map(slot => slot._id), ['slot-ready', 'slot-empty']);

  const allSubjectsResponse = await fetch(`${baseUrl}/student/all?includeOptionalSubjects=true`);
  assert.equal(allSubjectsResponse.status, 200);
  const allSubjectsBody = await allSubjectsResponse.json();
  assert.deepEqual(allSubjectsBody.data.map(item => item.name), ['Geography Series', 'History Series']);

  const emptySlotResponse = await fetch(`${baseUrl}/series-ready/slots/slot-empty/questions`);
  assert.equal(emptySlotResponse.status, 404);
});

test('new test series and generated tests inherit shared bilingual introductions', async t => {
  const sharedInstructions = {
    en: { html: '<p>Shared English {{questionCount}}</p>' },
    hi: { html: '<p>साझा हिन्दी {{questionCount}}</p>' }
  };
  let createdSeries;
  let createdTest;
  const item = {
    _id: 'new-series',
    name: 'New series',
    nameHi: 'नई टेस्ट सीरीज़',
    intro: sharedInstructions.en.html,
    introHi: sharedInstructions.hi.html,
    status: 'live',
    isActive: true,
    testDates: [{ _id: 'new-slot', date: '2026-12-02', time: '09:00', duration: 60 }],
    toObject() {
      return {
        _id: this._id,
        name: this.name,
        nameHi: this.nameHi,
        intro: this.intro,
        introHi: this.introHi,
        status: this.status,
        isActive: this.isActive,
        testDates: this.testDates.map(slot => ({ ...slot }))
      };
    }
  };
  item.testDates.id = id => item.testDates.find(slot => slot._id === id);

  const Test = {
    findOne: async () => null,
    create: async payload => { createdTest = payload; return payload; },
    find: () => ({ select: () => ({ lean: async () => [] }) }),
    deleteMany: async () => ({ deletedCount: 0 })
  };
  const route = loadModule('routes/testSeries.js', {
    '../models/TestSeries': {
      create: async payload => { createdSeries = payload; return item; }
    },
    '../models/Test': Test,
    '../models/Question': {},
    '../models/MainsQuestion': {},
    '../models/Result': {},
    '../models/ExamReopen': {},
    '../models/User': {},
    '../middleware/auth': {
      auth: (req, _res, next) => {
        req.user = { role: 'admin', type: 'mains', _id: 'admin-id' };
        next();
      },
      adminAuth: (_req, _res, next) => next()
    },
    '../services/firebaseNotificationService': { publishSystemNotification: async () => {} },
    '../services/testSeriesLifecycle': { closeExpiredTestSeries: async () => {} },
    '../services/questionPaperInstructionsService': {
      getQuestionPaperInstructionConfig: async () => sharedInstructions
    },
    '../editor': { cleanHtml: html => html },
    '../utils/examAccess': { examWindow: () => ({}) },
    '../utils/istTime': {
      slotDateTime: () => new Date('2026-12-02T09:00:00Z'),
      calendarDay: () => '',
      fromIst: () => new Date()
    }
  });
  const app = express();
  app.use(express.json());
  app.use('/mains-ts', route('mains'));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));

  const response = await fetch(`http://127.0.0.1:${server.address().port}/mains-ts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'New series',
      nameHi: 'नई टेस्ट सीरीज़',
      description: 'A test series',
      startDate: '2026-12-01',
      endDate: '2026-12-30',
      testDates: [{ date: '2026-12-02', time: '09:00', duration: 60 }],
      intro: '',
      introHi: ''
    })
  });

  assert.equal(response.status, 201);
  assert.equal(createdSeries.intro, sharedInstructions.en.html);
  assert.equal(createdSeries.introHi, sharedInstructions.hi.html);
  assert.equal(createdTest.introPage, sharedInstructions.en.html);
  assert.equal(createdTest.introPageHi, sharedInstructions.hi.html);
  assert.match(createdTest.titleHi, /^नई टेस्ट सीरीज़ - /);
});
