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
    '../models/ExamReopen': { find: () => ({ lean: async () => [] }) },
    '../models/User': {},
    '../middleware/auth': {
      auth: (req, _res, next) => {
        req.user = { role: 'student', type: 'mains', _id: 'student-id' };
        next();
      },
      adminAuth: (_req, _res, next) => next()
    },
    '../services/firebaseNotificationService': { publishSystemNotification: async () => {} },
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
    status: 'live',
    isActive: true,
    optionalSubject: { $in: ['', null] }
  });

  const subjectResponse = await fetch(`${baseUrl}?optionalSubject=History`);
  assert.equal(subjectResponse.status, 200);
  assert.deepEqual(JSON.parse(JSON.stringify(capturedFilters[1])), {
    kind: 'mains',
    status: 'live',
    isActive: true,
    optionalSubject: { $regex: '^History$', $options: 'i' }
  });
});

test('student series listing hides questionless slots and series', async t => {
  const papers = [
    { _id: 'exam-ready', seriesId: 'series-ready', slotId: 'slot-ready', title: 'Ready test', questionUids: ['question-1'] },
    { _id: 'exam-empty', seriesId: 'series-ready', slotId: 'slot-empty', title: 'Empty test', questionUids: [] },
    { _id: 'exam-only-empty', seriesId: 'series-empty', slotId: 'slot-only-empty', title: 'Empty series test', questionUids: [] }
  ];
  const makeSeries = (id, name, slotIds) => {
    const item = {
      _id: id,
      name,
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
    makeSeries('series-ready', 'Series with questions', ['slot-ready', 'slot-empty']),
    makeSeries('series-empty', 'Series without questions', ['slot-only-empty'])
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
      find: () => ({ sort: async () => series }),
      findOne: async filter => seriesById.get(String(filter._id)) || null
    },
    '../models/Test': Test,
    '../models/Question': {},
    '../models/MainsQuestion': {},
    '../models/Result': { find: () => ({ select: () => ({ lean: async () => [] }) }) },
    '../models/ExamReopen': { find: () => ({ lean: async () => [] }) },
    '../models/User': {},
    '../middleware/auth': {
      auth: (req, _res, next) => {
        req.user = { role: 'student', type: 'mains', _id: 'student-id' };
        next();
      },
      adminAuth: (_req, _res, next) => next()
    },
    '../services/firebaseNotificationService': { publishSystemNotification: async () => {} },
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
  assert.deepEqual(body.data.map(item => item.name), ['Series with questions']);
  assert.equal(body.data[0].totalTests, 1);
  assert.deepEqual(body.data[0].testDates.map(slot => slot._id), ['slot-ready']);

  const emptySlotResponse = await fetch(`${baseUrl}/series-ready/slots/slot-empty/questions`);
  assert.equal(emptySlotResponse.status, 404);
});
