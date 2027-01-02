const express = require('express');
const router = express.Router();
const pdfController = require('../controllers/pdfController');
const { auth } = require('../middleware/auth');



router.get('/question-paper-instructions', auth, pdfController.getQuestionPaperInstructionConfig);

// Get question paper as base64
router.post('/question-paper-base64', auth, pdfController.getQuestionPaperBase64);

module.exports = router;