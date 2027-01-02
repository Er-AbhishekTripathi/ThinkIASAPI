const QbankState = require('../models/QbankState');
const {
  getDefaultQuestionPaperInstructionConfig,
  normalizeQuestionPaperInstructionConfig
} = require('../utils/questionPaperInstructions');

const getQuestionPaperInstructionConfig = async () => {
  const saved = await QbankState.findOne().sort({ updatedAt: -1 }).select('state.questionPaperInstructions').lean();
  const configuration = saved?.state?.questionPaperInstructions;
  if (configuration == null) return getDefaultQuestionPaperInstructionConfig();

  return normalizeQuestionPaperInstructionConfig(configuration);
};

module.exports = { getQuestionPaperInstructionConfig };
