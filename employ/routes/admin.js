const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { listUsers, getTotalEmployees, getActiveUsersCount, getActivityForUser, exportActivityCSV, activitySummary, usersSummary, createUser, updateUser, deleteUser } = require('../controllers/adminController');

// simple role check middleware
const requireAdmin = (req, res, next) => {
  if (req.user && req.user.role === 'admin') return next();
  return res.status(403).json({ message: 'Admin only' });
};

router.get('/users', auth, requireAdmin, listUsers);
router.get('/users/total', auth, requireAdmin, getTotalEmployees);
router.get('/users/active', auth, requireAdmin, getActiveUsersCount);
// today's aggregated per-user metrics for admin view
router.get('/users/summary', auth, requireAdmin, usersSummary);

// get single user by id (admin)
router.get('/users/:id', auth, requireAdmin, async (req, res) => {
  try {
    const User = require('../models/User');
    const user = await User.findById(req.params.id).select('-passwordHash -resetPasswordToken -resetPasswordExpires');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ user });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});
router.get('/activity/:userId', auth, requireAdmin, getActivityForUser);
router.get('/activity/:userId/export', auth, requireAdmin, exportActivityCSV);
router.get('/activity/:userId/summary', auth, requireAdmin, activitySummary);
// Recent activity across users
router.get('/activity/recent', auth, requireAdmin, require('../controllers/adminController').recentActivity);

// Analytics data for dashboard cards
router.get('/analytics/summary', auth, requireAdmin, require('../controllers/adminController').analyticsSummary);

// Create new user (admin only)
router.post('/users', auth, requireAdmin, createUser);

// Update user (admin only)
router.put('/users/:id', auth, requireAdmin, updateUser);

// Delete user (admin only)
router.delete('/users/:id', auth, requireAdmin, deleteUser);

module.exports = router;
