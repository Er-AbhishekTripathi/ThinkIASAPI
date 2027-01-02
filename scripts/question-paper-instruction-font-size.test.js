const { test } = require('node:test');
const assert = require('node:assert/strict');
const PDFDocument = require('pdfkit');
const { getQuestionPaperInstructionPdfItems } = require('../utils/questionPaperInstructions');
const { addContentToPDF } = require('../controllers/pdfController');

test('PDF instructions retain inline font sizes for English and Hindi', () => {
  const english = getQuestionPaperInstructionPdfItems(
    '<p><strong>1.</strong> <span style="font-size:24px">English instruction</span></p>'
  )[0];
  const hindi = getQuestionPaperInstructionPdfItems(
    '<p><strong>1.</strong> <span style="font-size:32px">हिंदी निर्देश</span></p>'
  )[0];

  assert.equal(english.fontSize, 18);
  assert.equal(hindi.fontSize, 24);
});

test('question-paper PDF applies configured instruction font sizes', async () => {
  const doc = new PDFDocument({ size: 'A4', margins: { top: 28, bottom: 18, left: 28, right: 28 } });
  const fontSizes = [];
  const originalFontSize = doc.fontSize;
  doc.fontSize = function (size) {
    if (typeof size === 'number') fontSizes.push(size);
    return originalFontSize.call(this, size);
  };
  const finished = new Promise((resolve, reject) => {
    doc.on('data', () => {});
    doc.once('end', resolve);
    doc.once('error', reject);
  });

  addContentToPDF(doc, {
    title: 'Font size test',
    duration: 60,
    marksPerQuestion: 2,
    questions: []
  }, 'en', false, {
    en: {
      heading: 'INSTRUCTIONS',
      html: '<p>Normal instruction.</p><p><strong>1.</strong> <span style="font-size:32px">Larger instruction.</span></p>'
    },
    hi: { heading: 'अनुदेश', html: '<p>Hindi instruction.</p>' }
  });
  doc.end();
  await finished;

  assert.ok(fontSizes.includes(8.4), 'unstyled instructions keep the existing default size');
  assert.ok(fontSizes.includes(24), '32px instruction text is rendered at 24pt');
});
