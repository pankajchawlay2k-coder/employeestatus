const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { getProfile, getUserStats, getUserActivity, getTasks, createTask, updateTask, deleteTask } = require('../controllers/userController');

// User Dashboard Routes
router.get('/profile', auth, getProfile);
router.get('/stats', auth, getUserStats);
router.get('/activity', auth, getUserActivity);

// Task Routes
router.get('/tasks', auth, getTasks);
router.post('/tasks', auth, createTask);
router.put('/tasks/:id', auth, updateTask);
router.delete('/tasks/:id', auth, deleteTask);

module.exports = router;
