const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { startSession, endSession, ping } = require('../controllers/activityController');

router.post('/session/start', auth, startSession);
router.post('/session/end', auth, endSession);
router.post('/session/ping', auth, ping);

module.exports = router;