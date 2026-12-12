const Test = require('../models/Test');
const Result = require('../models/Result');
const Question = require('../models/Question');
const QbankState = require('../models/QbankState');
const TestSeries = require('../models/TestSeries');

class TestService {
  static async getQbankTestVisibility() {
    const savedState = await QbankState.findOne().sort({ updatedAt: -1 }).select('state.tests').lean();
    const tests = savedState?.state?.tests;
    if (!Array.isArray(tests)) return new Map();

    return new Map(tests.map(test => {
      const key = String(test._id || test.id || test.key || '');
      return [key, String(test.status || 'live').toLowerCase() === 'live'];
    }).filter(([key]) => key));
  }

  static async isStudentTestVisible(test, userId) {
    const isEssay = /^essay$/i.test(String(test.paper || '')) || /^essay$/i.test(String(test.subject || ''));
    if (!test?.isActive) return false;
    if (!isEssay && (!Array.isArray(test.questionUids) || test.questionUids.length === 0)) return false;
    if (test.seriesId) {
      const series = await TestSeries.findById(test.seriesId).select('status isActive').lean();
      if (!series) return false;
      if (!series.isActive || series.status !== 'live') {
        if (!userId) return false;
        const ExamReopen = require('../models/ExamReopen');
        const reopen = await ExamReopen.exists({ test: test._id, user: userId, until: { $gte: new Date() } });
        if (!reopen) return false;
      }
    }
    if (!test.qbankKey) return true;

    const visibility = await this.getQbankTestVisibility();
    return visibility.get(String(test.qbankKey)) === true;
  }

  static async filterVisibleStudentTests(tests) {
    const visibility = await this.getQbankTestVisibility();
    return tests.filter(test => {
      const isEssay = /^essay$/i.test(String(test.paper || '')) || /^essay$/i.test(String(test.subject || ''));
      const hasQuestions = Array.isArray(test.questionUids) && test.questionUids.length > 0;
      if (!isEssay && !hasQuestions) return false;
      return !test.qbankKey || visibility.get(String(test.qbankKey)) === true;
    });
  }

  static async createTest(testData) {
  // Validate endTime is after startTime
  if (testData.startTime && testData.endTime) {
    if (new Date(testData.endTime) <= new Date(testData.startTime)) {
      throw new Error('End time must be after start time');
    }
  }
  
  // Validate that all question UIDs exist
  if (testData.questionUids && testData.questionUids.length > 0) {
    const existingQuestions = await Question.find({ 
      uid: { $in: testData.questionUids },
      isActive: true 
    }).select('uid');
    
    const existingUids = existingQuestions.map(q => q.uid);
    const missingUids = testData.questionUids.filter(uid => !existingUids.includes(uid));
    
    if (missingUids.length > 0) {
      throw new Error(`Some questions not found or inactive: ${missingUids.join(', ')}`);
    }
  }
  
  return await Test.create(testData);
}

  static async getTestById(testId, options = {}) {
    const query = Test.findById(testId);
    
    if (options.populateCreator) {
      query.populate('createdBy', 'fullName email');
    }
    
    if (options.populateQuestions) {
      query.populate({
        path: 'questions',
        select: '_id question description options correctAnswer uid tags',
        populate: {
          path: 'tags',
          select: 'tag'
        }
      });
    }
    
    return await query.exec();
  }

  static async getAvailableTestsForStudent(userId) {
  const now = new Date();
  const ExamReopen = require('../models/ExamReopen');
  const reopens = userId ? await ExamReopen.find({ user: userId, until: { $gte: now } }).select('test') : [];
  const reopenIds = new Set(reopens.map(item => String(item.test)));
  const tests = await Test.find({
    isActive: true,
    $or: [
      { qbankKind: 'pre' },
      { qbankKind: { $exists: false } }
    ],
    $and: [
      { $or: [{ endTime: { $gt: now } }, { _id: { $in: reopens.map(item => item.test) } }] },
      { $or: [{ seriesId: null }, { seriesId: { $exists: false } }] }
    ]
  })
    .populate({
      path: 'questions',
      select: '_id question uid',
      match: { isActive: true }
    })
    .sort({ startTime: 1 })
    .exec();

  const visibleTests = await this.filterVisibleStudentTests(tests);
  return visibleTests.filter(test => new Date(test.endTime) > now || reopenIds.has(String(test._id)));
}

  static async getTestWithValidation(testId, userId, userRole) {
    const test = await this.getTestById(testId, { populateQuestions: true });
    if (!test) throw new Error('Test not found');

    const now = new Date();
    const endTime = test.endTime;

    if (userRole === 'student') {
      if (now < test.startTime) throw new Error('Test has not started yet');
      if (now > endTime) throw new Error('Test has ended');

      const existingResult = await Result.findOne({ test: testId, student: userId });
      if (existingResult) throw new Error('Test already submitted');
    }

    return test;
  }

  static async updateTest(testId, updateData) {
  // Validate endTime is after startTime if both are being updated
  if (updateData.startTime && updateData.endTime) {
    if (new Date(updateData.endTime) <= new Date(updateData.startTime)) {
      throw new Error('End time must be after start time');
    }
  }
  
  // If only endTime is updated, fetch current startTime
  if (updateData.endTime && !updateData.startTime) {
    const existingTest = await Test.findById(testId);
    if (!existingTest) {
      throw new Error('Test not found');
    }
    if (new Date(updateData.endTime) <= existingTest.startTime) {
      throw new Error('End time must be after start time');
    }
  }
  
  // If only startTime is updated, fetch current endTime
  if (updateData.startTime && !updateData.endTime) {
    const existingTest = await Test.findById(testId);
    if (!existingTest) {
      throw new Error('Test not found');
    }
    if (new Date(updateData.startTime) >= existingTest.endTime) {
      throw new Error('Start time must be before end time');
    }
  }
  
  // Validate question UIDs if they are being updated
  if (updateData.questionUids && updateData.questionUids.length > 0) {
    const existingQuestions = await Question.find({ 
      uid: { $in: updateData.questionUids },
      isActive: true 
    }).select('uid');
    
    const existingUids = existingQuestions.map(q => q.uid);
    const missingUids = updateData.questionUids.filter(uid => !existingUids.includes(uid));
    
    if (missingUids.length > 0) {
      throw new Error(`Some questions not found or inactive: ${missingUids.join(', ')}`);
    }
  }
  
  return await Test.findByIdAndUpdate(
    testId, 
    updateData, 
    { new: true, runValidators: true }
  );
}

  static async deleteTest(testId) {
    const test = await Test.findByIdAndDelete(testId);
    if (test) {
      await Result.deleteMany({ test: testId });
    }
    return test;
  }

  static async getTestsByCreator(creatorId) {
    return await Test.find({ createdBy: creatorId, seriesId: { $in: [null, undefined] } })
      .populate({
        path: 'questions',
        select: '_id question.english uid',
        match: { isActive: true }
      })
      .sort({ createdAt: -1 });
  }

  static async getAllActiveTests() {
    return await Test.find({ isActive: true, seriesId: { $in: [null, undefined] } })
      .populate({
        path: 'questions',
        select: '_id question.english uid',
        match: { isActive: true }
      })
      .sort({ startTime: 1 });
  }

  static async getTestWithFullQuestions(testId) {
    return await Test.findById(testId)
      .populate({
        path: 'questions',
        select: '_id question description options correctAnswer uid tags',
        populate: {
          path: 'tags',
          select: 'tag'
        }
      })
      .populate('createdBy', 'fullName email')
      .exec();
  }

  static async getAvailableMainsTestsForStudent(userId, optionalSubject = '', includeOptionalSubjects = false, paper = '') {
      const now = new Date();
      const ExamReopen = require('../models/ExamReopen');
      const reopens = userId ? await ExamReopen.find({ user: userId, until: { $gte: now } }).select('test') : [];
      const subjectFilter = optionalSubject
        ? { optionalSubject }
        : includeOptionalSubjects
          ? {}
          : { $or: [{ optionalSubject: '' }, { optionalSubject: { $exists: false } }, { optionalSubject: null }] };
      const essayMatch = {
        $or: [
          { paper: { $regex: '^essay$', $options: 'i' } },
          { subject: { $regex: '^essay$', $options: 'i' } }
        ]
      };
      const paperFilter = /^essay$/i.test(String(paper || '').trim())
        ? essayMatch
        : paper
          ? { paper: { $regex: `^${String(paper).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } }
          : { $nor: essayMatch.$or };
      const tests = await Test.find({
        isActive: true,
        qbankKind: 'mains',
        ...subjectFilter,
        ...paperFilter,
        $and: [
          { $or: [{ endTime: { $gt: now } }, { _id: { $in: reopens.map(item => item.test) } }] },
          { $or: [{ seriesId: null }, { seriesId: { $exists: false } }] }
        ]
      })
        .populate({
          path: 'questions',
          select: '_id question uid',
          match: { isActive: true }
        })
        .sort({ startTime: 1 })
        .exec();
      return this.filterVisibleStudentTests(tests);
  }
}

module.exports = TestService;