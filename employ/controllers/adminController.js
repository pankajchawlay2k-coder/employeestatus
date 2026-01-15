const User = require('../models/User');
const ActivitySession = require('../models/ActivitySession');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

exports.listUsers = async (req, res) => {
  try {
    const page = parseInt(req.query.page, 10);
    const limit = parseInt(req.query.limit, 10);
    if (!isNaN(page) && !isNaN(limit)) {
      const skip = (Math.max(1, page) - 1) * limit;
      const total = await User.countDocuments();
      const users = await User.find().select('-passwordHash').skip(skip).limit(limit);
      const totalPages = Math.ceil(total / limit) || 1;
      return res.json({ users, page: Math.max(1, page), totalPages, total });
    }

    const users = await User.find().select('-passwordHash');
    res.json(users);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.getTotalEmployees = async (req, res) => {
  try {
    const total = await User.countDocuments();
    res.json({ total });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.getActiveUsersCount = async (req, res) => {
  try {
    const activeCount = await User.countDocuments({ currentStatus: { $in: ['Online', 'Active'] } });
    res.json({ activeCount });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.getActivityForUser = async (req, res) => {
  const { userId } = req.params;
  const { start, end } = req.query; // optional date range
  try {
    const query = { userId };
    if (start || end) query.startTime = {};
    if (start) query.startTime.$gte = new Date(start);
    if (end) query.startTime.$lte = new Date(end);

    const sessions = await ActivitySession.find(query);
    res.json(sessions);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.exportActivityCSV = async (req, res) => {
  const { userId } = req.params;
  const { start, end } = req.query;
  try {
    const query = { userId };
    if (start || end) query.startTime = {};
    if (start) query.startTime.$gte = new Date(start);
    if (end) query.startTime.$lte = new Date(end);

    const sessions = await ActivitySession.find(query).sort({ startTime: 1 });
    // CSV header
    let csv = 'sessionId,startTime,endTime,totalActiveSeconds,activityPingCount\n';
    sessions.forEach(s => {
      csv += `${s._id},${s.startTime?.toISOString() || ''},${s.endTime?.toISOString() || ''},${s.totalActiveSeconds || 0},${(s.activityPings||[]).length}\n`;
    });
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="activity_${userId}.csv"`);
    res.send(csv);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.activitySummary = async (req, res) => {
  const { userId } = req.params;
  try {
    // Build a simple last-7-days summary: labels and active minutes
    const labels = [];
    const activeMinutes = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setHours(0,0,0,0);
      d.setDate(d.getDate() - i);
      const start = new Date(d);
      const end = new Date(d);
      end.setHours(23,59,59,999);

      const sessions = await ActivitySession.find({ userId, startTime: { $gte: start, $lte: end } });
      // count active pings where both isActive and isFaceDetected true
      let activeCount = 0;
      sessions.forEach(s => {
        activeCount += (s.activityPings || []).filter(p => p.isActive && p.isFaceDetected).length;
      });
      // assume each ping approximates 5 seconds (matching client interval), convert to minutes
      const minutes = Math.round((activeCount * 5) / 60);
      labels.push(d.toLocaleDateString());
      activeMinutes.push(minutes);
    }

    res.json({ labels, activeMinutes });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

// Get recent activity pings across all users (most recent first)
exports.recentActivity = async (req, res) => {
  try {
    const limit = parseInt(req.query.limit, 10) || 100;
    // unwind activityPings and sort by timestamp desc
    const pipeline = [
      { $unwind: '$activityPings' },
      { $sort: { 'activityPings.timestamp': -1 } },
      { $limit: limit },
      { $project: { userId: '$userId', sessionId: '$_id', ping: '$activityPings' } }
    ];

    const pings = await ActivitySession.aggregate(pipeline);
    // attach user names
    const userIds = [...new Set(pings.map(p => p.userId.toString()))];
    const users = await User.find({ _id: { $in: userIds } }).select('name');
    const userMap = new Map(users.map(u => [u._id.toString(), u.name]));

    const result = pings.map(p => ({ userId: p.userId, name: userMap.get(p.userId.toString()) || 'Unknown', sessionId: p.sessionId, ping: p.ping }));

    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

// Create new user (admin only)
exports.createUser = async (req, res) => {
  try {
    const { name, email, password, department, position, age } = req.body;

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'User with this email already exists' });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // Create new user
    const newUser = new User({
      name,
      email,
      passwordHash,
      department: department || '',
      position: position || '',
      age: age ? parseInt(age, 10) : null,
      role: 'employee', // default role
      currentStatus: 'Offline'
    });

    await newUser.save();

    // Return user without password
    const userResponse = {
      _id: newUser._id,
      name: newUser.name,
      email: newUser.email,
      department: newUser.department,
      position: newUser.position,
      age: newUser.age,
      role: newUser.role,
      currentStatus: newUser.currentStatus
    };

    res.status(201).json({ message: 'User created successfully', user: userResponse });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

// Aggregate user summary for admin dashboard (today's metrics)
exports.usersSummary = async (req, res) => {
  try {
    const startOfDay = new Date();
    startOfDay.setHours(0,0,0,0);
    const users = await User.find().select('name email department position age currentStatus isActive');
    const result = [];

    for (const u of users) {
      const sessions = await ActivitySession.find({ userId: u._id, startTime: { $gte: startOfDay } });
      let totalActiveSeconds = 0;
      let totalPings = 0;
      let activeFacePings = 0;
      let breaksCount = 0;

      sessions.forEach(s => {
        const pings = s.activityPings || [];
        const activePingsCount = pings.filter(p => p.isActive && p.isFaceDetected).length;

        // Use stored totalActiveSeconds if > 0, otherwise calculate from pings
        if (s.totalActiveSeconds > 0) {
            totalActiveSeconds += s.totalActiveSeconds;
        } else {
            totalActiveSeconds += activePingsCount * 5;
        }

        totalPings += pings.length;
        activeFacePings += activePingsCount;
        breaksCount += (s.idlePeriods || []).length;
      });

      const focus = totalPings ? Math.round((activeFacePings / totalPings) * 100) : 0;

      // Determine real status based on isActive field and recent activity
      let status = 'Offline';
      if (u.isActive && u.currentStatus !== 'Offline') {
        status = u.currentStatus;
      }

      result.push({
        userId: u._id,
        name: u.name,
        department: u.department,
        position: u.position,
        status: status,
        isActive: u.isActive,
        activeSeconds: totalActiveSeconds,
        focus,
        breaks: breaksCount
      });
    }

    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

// Update user (admin only)
exports.updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, department, position, age, role, currentStatus } = req.body;

    const updateData = {};
    if (name !== undefined) updateData.name = name;
    if (email !== undefined) updateData.email = email;
    if (department !== undefined) updateData.department = department;
    if (position !== undefined) updateData.position = position;
    if (age !== undefined) updateData.age = age;
    if (role !== undefined) updateData.role = role;
    if (currentStatus !== undefined) updateData.currentStatus = currentStatus;

    const user = await User.findByIdAndUpdate(id, updateData, { new: true }).select('-passwordHash');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({ message: 'User updated successfully', user });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

// Delete user (admin only)
exports.deleteUser = async (req, res) => {
  try {
    const { id } = req.params;

    const user = await User.findByIdAndDelete(id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Also delete associated activity sessions
    await ActivitySession.deleteMany({ userId: id });

    res.json({ message: 'User deleted successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

// Analytics summary for dashboard cards
exports.analyticsSummary = async (req, res) => {
  try {
    // Get all activity sessions
    const sessions = await ActivitySession.find();

    // Calculate total sessions
    const totalSessions = sessions.length;

    // Calculate average session time
    let totalSessionTime = 0;
    let sessionCount = 0;
    sessions.forEach(session => {
      if (session.startTime && session.endTime) {
        const duration = (session.endTime - session.startTime) / 1000; // in seconds
        totalSessionTime += duration;
        sessionCount++;
      } else if (session.totalActiveSeconds) {
        totalSessionTime += session.totalActiveSeconds;
        sessionCount++;
      }
    });
    const avgSessionTime = sessionCount > 0 ? Math.round(totalSessionTime / sessionCount) : 0;

    // Calculate productivity trend (average focus score across all users today)
    const startOfDay = new Date();
    startOfDay.setHours(0,0,0,0);
    const todaySessions = await ActivitySession.find({ startTime: { $gte: startOfDay } });

    let totalFocusScore = 0;
    let focusCount = 0;
    const userFocusMap = new Map();

    todaySessions.forEach(session => {
      const pings = session.activityPings || [];
      const totalPings = pings.length;
      const activeFacePings = pings.filter(p => p.isActive && p.isFaceDetected).length;
      const focus = totalPings > 0 ? (activeFacePings / totalPings) * 100 : 0;

      if (!userFocusMap.has(session.userId.toString())) {
        userFocusMap.set(session.userId.toString(), []);
      }
      userFocusMap.get(session.userId.toString()).push(focus);
    });

    // Average focus per user, then average across users
    userFocusMap.forEach(focuses => {
      const avgUserFocus = focuses.reduce((sum, f) => sum + f, 0) / focuses.length;
      totalFocusScore += avgUserFocus;
      focusCount++;
    });
    const productivityTrend = focusCount > 0 ? Math.round(totalFocusScore / focusCount) : 0;

    // Calculate break frequency (average breaks per user today)
    let totalBreaks = 0;
    let userCount = 0;
    const userBreaksMap = new Map();

    todaySessions.forEach(session => {
      const breaks = session.idlePeriods ? session.idlePeriods.length : 0;
      if (!userBreaksMap.has(session.userId.toString())) {
        userBreaksMap.set(session.userId.toString(), 0);
      }
      userBreaksMap.set(session.userId.toString(), userBreaksMap.get(session.userId.toString()) + breaks);
    });

    userBreaksMap.forEach(breaks => {
      totalBreaks += breaks;
      userCount++;
    });
    const breakFrequency = userCount > 0 ? Math.round(totalBreaks / userCount) : 0;

    res.json({
      totalSessions,
      avgSessionTime,
      productivityTrend,
      breakFrequency
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};
