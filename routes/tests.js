const express = require('express');
const router = express.Router();
const { getTests, getTestById, submitTest, checkTestAvailability } = require('../controllers/testController');
const { auth, studentAuth } = require('../middleware/auth');
const { apiLimiter } = require('../middleware/rateLimiter');
const requireSeb = require('../middleware/requireSeb');

router.use(auth, apiLimiter);

router.get('/', getTests);
router.get('/:id', requireSeb, getTestById);
router.post('/:id/submit', studentAuth, requireSeb, submitTest);
router.get('/:id/availability', checkTestAvailability);

module.exports = router;