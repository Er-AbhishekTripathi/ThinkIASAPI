require('dotenv').config();

const mongoose = require('mongoose');
const Test = require('../models/Test');
const TestSeries = require('../models/TestSeries');
const { cleanHtml } = require('../editor');
const { getQuestionPaperInstructionConfig } = require('../services/questionPaperInstructionsService');

const hasApplyFlag = process.argv.includes('--apply');

async function main() {
  if (!process.env.MONGO_URL) throw new Error('MONGO_URL is not configured.');
  await mongoose.connect(process.env.MONGO_URL, { serverSelectionTimeoutMS: 10000 });

  try {
    const instructions = await getQuestionPaperInstructionConfig();
    const english = cleanHtml(instructions.en?.html);
    const hindi = cleanHtml(instructions.hi?.html);

    if (!english || !hindi) throw new Error('Both shared language instructions must contain HTML.');
    if (english.length > 20000 || hindi.length > 20000) {
      throw new Error('Shared instructions exceed the test-series introduction size limit.');
    }

    const seriesFilter = { $or: [{ intro: { $ne: english } }, { introHi: { $ne: hindi } }] };
    const testFilter = { $or: [{ introPage: { $ne: english } }, { introPageHi: { $ne: hindi } }] };
    const [seriesCount, testCount] = await Promise.all([
      TestSeries.countDocuments(seriesFilter),
      Test.countDocuments(testFilter)
    ]);

    console.log(`Test series needing copy: ${seriesCount}`);
    console.log(`Tests needing copy: ${testCount}`);
    console.log(`Question-count placeholder present: ${english.includes('{{questionCount}}') || hindi.includes('{{questionCount}}')}`);

    if (!hasApplyFlag) {
      console.log('Dry run only. Re-run with --apply to copy the shared English and Hindi content.');
      return;
    }

    const [seriesResult, testResult] = await Promise.all([
      TestSeries.updateMany(seriesFilter, { $set: { intro: english, introHi: hindi } }, { runValidators: true }),
      Test.updateMany(testFilter, { $set: { introPage: english, introPageHi: hindi } }, { runValidators: true })
    ]);
    console.log(`Updated test series: ${seriesResult.modifiedCount}`);
    console.log(`Updated tests: ${testResult.modifiedCount}`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(error => {
  console.error(`Instruction copy failed (${error.name || 'Error'}): ${error.code || 'check API configuration and validation.'}`);
  process.exitCode = 1;
});
