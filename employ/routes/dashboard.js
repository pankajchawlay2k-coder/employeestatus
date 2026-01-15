const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { getProfile, getUserStats, getUserActivity, getMe, getUsers, getTasks, createTask, updateTask, deleteTask } = require('../controllers/userController');

// User Dashboard Routes
router.get('/profile', auth, getProfile);
router.get('/stats', auth, getUserStats);
router.get('/activity', auth, getUserActivity);

// Task Routes
router.get('/tasks', auth, getTasks);
router.post('/tasks', auth, createTask);
router.put('/tasks/:id', auth, updateTask);
router.delete('/tasks/:id', auth, deleteTask);

// Legacy/Other Routes
router.get('/me', auth, getMe);
router.get('/users', getUsers); // public list of users

module.exports = router;
