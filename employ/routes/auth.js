const express = require('express');
const router = express.Router();
const { register, login, forgotPassword, resetPassword, me, logout } = require('../controllers/authController');
const { loginLimiter } = require('../middleware/rateLimiter');
const auth = require('../middleware/auth');

router.post('/register', register);
router.post('/login', loginLimiter, login);
router.post('/logout', auth, logout);
router.post('/forgot', forgotPassword);
router.post('/reset', resetPassword);
router.get('/me', auth, me);

module.exports = router;