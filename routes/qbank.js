const express = require('express');
const Test = require('../models/Test');
const Question = require('../models/Question');
const QbankState = require('../models/QbankState');
const User = require('../models/User');

const router = express.Router();

const correctAnswerIndex = (value) => {
  const normalized = String(value ?? '').trim().toUpperCase();
  if (/^[A-D]$/.test(normalized)) return normalized.charCodeAt(0) - 65;
  const parsed = Number(normalized);
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 3 ? parsed : 0;
};

const questionUid = (value) => {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return '';
  return value.uid || value.questionUid || value.id || String(value._id || '');
};

const parseDate = (date, time) => {
  if (!date) return null;
  const value = new Date(time && String(date).includes('T') === false ? `${String(date).slice(0, 10)}T${time}` : date);
  return Number.isNaN(value.getTime()) ? null : value;
};

const parseScheduleEnd = (date, startTime, duration, status) => {
  const parsed = parseDate(date);
  if (parsed) {
    const raw = String(date);
    const hasTime = raw.includes('T') || /\d{1,2}:\d{2}/.test(raw);
    return hasTime ? parsed : new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate(), 23, 59, 59);
  }
  if (status === 'live') return new Date('2099-12-31T23:59:59.999Z');
  if (!startTime) return null;
  return new Date(startTime.getTime() + duration * 60000);
};

router.get('/questions', async (req, res, next) => {
  try {
    const saved = await QbankState.findOne().sort({ updatedAt: -1 });
    const questions = Array.isArray(saved?.state?.questions) ? saved.state.questions : [];
    const exam = String(req.query.exam || '').trim().toLowerCase();
    const mapped = questions
      .filter((question) => question && !question.deleted && question.id)
      .filter((question) => !exam || String(question.exam || '').trim().toLowerCase() === exam)
      .map((question) => {
        const englishOptions = Array.isArray(question.options) ? question.options : [];
        const hindiOptions = Array.isArray(question.optionsHi)
          ? question.optionsHi
          : (Array.isArray(question.hiOptions) ? question.hiOptions : []);
        return {
          _id: String(question.id),
          uid: String(question.id),
          exam: question.exam || '',
          subject: question.subject || '',
          paper: question.paper || '',
          kind: question.kind || '',
          contentType: question.contentType === 'math' ? 'math' : 'text',
          formulaLatex: String(question.formulaLatex || ''),
          question: { english: String(question.en || ''), hindi: String(question.hi || '') },
          description: { english: String(question.explanation || ''), hindi: '' },
          options: [0, 1, 2, 3].map((index) => ({
            english: String(typeof englishOptions[index] === 'string' ? englishOptions[index] : (englishOptions[index]?.en || '')),
            hindi: String(typeof hindiOptions[index] === 'string' ? hindiOptions[index] : (hindiOptions[index]?.hi || '')),
            formulaLatex: String(question.optionFormulas?.[index] || '')
          })),
          correctAnswer: correctAnswerIndex(question.correct),
          tags: [question.exam, question.subject, question.paper, question.kind].filter(Boolean),
          isActive: true
        };
      });
    const exams = [...new Set(questions.map((question) => String(question.exam || '').trim()).filter(Boolean))];
    res.json({ questions: mapped, exams });
  } catch (error) {
    next(error);
  }
});

router.get('/state', async (req, res, next) => {
  try {
    const saved = await QbankState.findOne().sort({ updatedAt: -1 });
    res.json(saved ? saved.state : null);
  } catch (error) {
    next(error);
  }
});

router.put('/state', async (req, res, next) => {
  try {
    await QbankState.findOneAndUpdate({}, { state: req.body }, { upsert: true, new: true });

    const tests = Array.isArray(req.body?.tests) ? req.body.tests : [];
    const questions = Array.isArray(req.body?.questions) ? req.body.questions : [];
    const admin = await User.findOne({ role: 'admin', isActive: { $ne: false } }).select('_id');
    if (!admin) return res.status(409).json({ success: false, message: 'No active admin user found for test synchronization.' });

    for (const question of questions) {
      if (!question?.id || question.deleted) continue;
      const englishOptions = Array.isArray(question.options)
        ? question.options.map((option) => typeof option === 'string' ? option : String(option?.en || option?.english || option || ''))
        : [];
      const storedHindiOptions = Array.isArray(question.optionsHi)
        ? question.optionsHi
        : Array.isArray(question.hiOptions)
          ? question.hiOptions
          : [];
      const hindiOptions = storedHindiOptions
        .map((option) => typeof option === 'string' ? option : String(option?.hi || option?.hindi || option || ''));
      const options = [0, 1, 2, 3].map((index) => ({
        english: englishOptions[index] || `Option ${index + 1}`,
        hindi: hindiOptions[index] || '',
        formulaLatex: String(question.optionFormulas?.[index] || '')
      }));
      await Question.findOneAndUpdate(
        { uid: String(question.id) },
        {
          uid: String(question.id),
          contentType: question.contentType === 'math' ? 'math' : 'text',
          formulaLatex: String(question.formulaLatex || ''),
          question: { english: String(question.en || `Question ${question.id}`), hindi: String(question.hi || '') },
          description: { english: String(question.explanation || '') , hindi: '' },
          options,
          correctAnswer: correctAnswerIndex(question.correct),
          tags: [],
          isActive: !question.deleted,
          createdBy: admin._id
        },
        { upsert: true, new: true, runValidators: true }
      );
    }

    for (const item of tests) {
      const qbankKey = String(item._id || item.id || item.key || '');
      if (!qbankKey) continue;
      const qbankKind = String(item.kind || 'PRELIMS').toUpperCase() === 'MAINS' ? 'mains' : 'pre';

      const duration = Number(item.duration || item.minutes || 180) || 180;
      const startTime = parseDate(item.start || item.date || item.startDate || item.startTime, item.time);
      const endTime = parseScheduleEnd(item.end || item.endDate || item.endTime, startTime, duration, String(item.status || '').toLowerCase());
      const marksPerQuestion = Number(item.marksPerQ ?? item.marksPerQuestion ?? 2) || 0;
      const questionIds = Array.isArray(item.questionIds) ? item.questionIds : [];

      const subject = typeof item.subject === 'string' ? item.subject.trim() : '';
      const paper = typeof item.paper === 'string' ? item.paper.trim() : '';
      const payload = {
        title: String(item.name || item.title || 'Prelims Test'),
        description: String(item.description || ''),
        subject: /^essay$/i.test(subject) || /^essay$/i.test(paper) ? 'Essay' : subject,
        optionalSubject: typeof item.optionalSubject === 'string' ? item.optionalSubject.trim() : '',
        paper: /^essay$/i.test(subject) || /^essay$/i.test(paper) ? 'Essay' : paper,
        startTime: startTime || new Date(),
        endTime: endTime || new Date((startTime || new Date()).getTime() + duration * 60000),
        duration,
        marksPerQuestion,
        negativeMarks: Number(item.negMarks ?? item.negativeMarks ?? 0) || 0,
        questionUids: questionIds.map(questionUid).filter(Boolean),
        introPage: String(item.intro || item.introPage || ''),
        introPageHi: String(item.introHi || item.introPageHi || ''),
        introFontSize: Number(item.introFontSize || 18) || 18,
        questionPaperPDF: String(item.questionPaperPDF || ''),
        questionPaperPDFHi: String(item.questionPaperPDFHi || ''),
        isActive: String(item.status || 'live').toLowerCase() === 'live',
        createdBy: admin._id,
        qbankKey,
        qbankKind,
        examName: String(item.exam || item.examName || '')
      };

      await Test.findOneAndUpdate({ qbankKey }, payload, { upsert: true, new: true, runValidators: true });
    }

    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
