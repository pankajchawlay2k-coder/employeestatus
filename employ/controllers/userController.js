const User = require('../models/User');
const ActivitySession = require('../models/ActivitySession');
const Task = require('../models/Task');

exports.getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-passwordHash');
    if (!user) return res.status(404).json({ message: 'User not found' });
    // Transform to match frontend expectation { user: { id, name ... } }
    res.json({ user: { id: user._id, name: user.name, email: user.email, department: user.department, position: user.position } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-passwordHash');
    if (!user) return res.status(404).json({ message: 'User not found' });

    const startOfDay = new Date();
    startOfDay.setHours(0,0,0,0);
    const sessions = await ActivitySession.find({ userId: req.user.id, startTime: { $gte: startOfDay } });

    let activePings = 0;
    sessions.forEach(s => {
      activePings += (s.activityPings || []).filter(p => p.isActive && p.isFaceDetected).length;
    });

    res.json({ user, sessionsCount: sessions.length, activePings });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.getUserStats = async (req, res) => {
  try {
    const period = req.query.period || 'day';
    const now = new Date();
    let startTime = new Date();
    
    let chartLabels = [];
    let chartDataBuckets = []; // { total, active, faceActive }

    if (period === 'day') {
        startTime.setHours(0,0,0,0);
        chartLabels = ['9:00', '10:00', '11:00', '12:00', '1:00', '2:00', '3:00', '4:00', '5:00'];
        chartDataBuckets = new Array(9).fill(null).map(() => ({ total: 0, active: 0, faceActive: 0 }));
    } else if (period === 'week') {
        // Last 7 days
        startTime.setDate(now.getDate() - 6);
        startTime.setHours(0,0,0,0);
        
        for (let i = 0; i < 7; i++) {
            const d = new Date(startTime);
            d.setDate(d.getDate() + i);
            chartLabels.push(d.toLocaleDateString('en-US', { weekday: 'short' }));
            chartDataBuckets.push({ total: 0, active: 0, faceActive: 0 });
        }
    } else if (period === 'month') {
        // Last 4 weeks (28 days)
        startTime.setDate(now.getDate() - 27);
        startTime.setHours(0,0,0,0);
        chartLabels = ['Week 1', 'Week 2', 'Week 3', 'Week 4'];
        chartDataBuckets = new Array(4).fill(null).map(() => ({ total: 0, active: 0, faceActive: 0 }));
    }

    const sessions = await ActivitySession.find({ userId: req.user.id, startTime: { $gte: startTime } });

    let totalActiveSeconds = 0;
    let totalPings = 0;
    let activeFacePings = 0;
    let breaksCount = 0;

    sessions.forEach(s => {
      // Use pre-calculated totalActiveSeconds if available, otherwise estimate from pings
      if (s.totalActiveSeconds) {
        totalActiveSeconds += s.totalActiveSeconds;
      } else {
        const activePingsCount = (s.activityPings || []).filter(p => p.isActive && p.isFaceDetected).length;
        totalActiveSeconds += activePingsCount * 5; // Approx 5s per ping
      }
      
      const pings = s.activityPings || [];
      totalPings += pings.length;
      activeFacePings += pings.filter(p => p.isActive && p.isFaceDetected).length;
      
      // Chart aggregation
      pings.forEach(p => {
          const pTime = new Date(p.timestamp);
          if (pTime < startTime) return;

          if (period === 'day') {
              const hour = pTime.getHours();
              const index = hour - 9;
              if (index >= 0 && index < 9) {
                  chartDataBuckets[index].total++;
                  if (p.isActive) chartDataBuckets[index].active++;
                  if (p.isActive && p.isFaceDetected) chartDataBuckets[index].faceActive++;
              }
          } else if (period === 'week') {
              const diffTime = pTime.getTime() - startTime.getTime();
              const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
              if (diffDays >= 0 && diffDays < 7) {
                  chartDataBuckets[diffDays].total++;
                  if (p.isActive) chartDataBuckets[diffDays].active++;
                  if (p.isActive && p.isFaceDetected) chartDataBuckets[diffDays].faceActive++;
              }
          } else if (period === 'month') {
               const diffTime = pTime.getTime() - startTime.getTime();
               const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
               const weekIndex = Math.floor(diffDays / 7);
               if (weekIndex >= 0 && weekIndex < 4) {
                   chartDataBuckets[weekIndex].total++;
                   if (p.isActive) chartDataBuckets[weekIndex].active++;
                   if (p.isActive && p.isFaceDetected) chartDataBuckets[weekIndex].faceActive++;
               }
          }
      });
    });
    
    if (sessions.length > 1) breaksCount = sessions.length - 1;

    const focusScore = totalPings ? Math.round((activeFacePings / totalPings) * 100) : 0;

    // Get user's tasks
    const tasks = await Task.find({ userId: req.user.id });
    const tasksCompleted = tasks.filter(t => t.completed).length;
    const totalTasks = tasks.length;

    // Format active time
    const hours = Math.floor(totalActiveSeconds / 3600);
    const minutes = Math.floor((totalActiveSeconds % 3600) / 60);
    const activeTimeStr = hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;

    const chartFocus = chartDataBuckets.map(d => d.total ? Math.round((d.faceActive / d.total) * 100) : 0);
    const chartProd = chartDataBuckets.map(d => d.total ? Math.round((d.active / d.total) * 100) : 0);

    res.json({
      activeTime: activeTimeStr,
      activeTimeSeconds: totalActiveSeconds, // Added for frontend real-time increment
      focusScore: `${focusScore}%`,
      breaks: breaksCount,
      tasksCompleted,
      totalTasks,
      chartData: {
        labels: chartLabels,
        focusScores: chartFocus,
        productivity: chartProd
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.getUserActivity = async (req, res) => {
  try {
    // Get recent sessions and their pings
    const sessions = await ActivitySession.find({ userId: req.user.id })
      .sort({ startTime: -1 })
      .limit(10); // Last 10 sessions

    const activities = [];

    sessions.forEach(s => {
      activities.push({
        type: 'active',
        description: `Session started`,
        timestamp: s.startTime
      });

      // Add app activity from pings
      const pings = s.activityPings || [];
      const appActivities = {};

      pings.forEach(ping => {
        if (ping.appName && ping.appName !== 'Unknown App') {
          const appKey = ping.appName;
          if (!appActivities[appKey]) {
            appActivities[appKey] = {
              firstSeen: ping.timestamp,
              lastSeen: ping.timestamp,
              count: 0
            };
          }
          appActivities[appKey].lastSeen = ping.timestamp;
          appActivities[appKey].count++;
        }
      });

      // Add app activities to the list
      Object.keys(appActivities).forEach(appName => {
        const activity = appActivities[appName];
        activities.push({
          type: 'app',
          description: `Used ${appName} (${activity.count} activities)`,
          timestamp: activity.firstSeen
        });
      });

      // If session ended
      if (s.endTime) {
        activities.push({
          type: 'idle',
          description: `Session ended`,
          timestamp: s.endTime
        });
      }
    });

    // Sort by timestamp desc
    activities.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    res.json(activities);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

// Task management
exports.getTasks = async (req, res) => {
  try {
    const tasks = await Task.find({ userId: req.user.id }).sort({ createdAt: -1 });
    res.json(tasks);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.createTask = async (req, res) => {
  try {
    const { description } = req.body;
    if (!description) return res.status(400).json({ message: 'Description is required' });

    const task = new Task({
      userId: req.user.id,
      description
    });

    await task.save();
    res.status(201).json(task);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.updateTask = async (req, res) => {
  try {
    const { id } = req.params;
    const { completed } = req.body;

    const task = await Task.findOneAndUpdate(
      { _id: id, userId: req.user.id },
      { completed, completedAt: completed ? new Date() : null },
      { new: true }
    );

    if (!task) return res.status(404).json({ message: 'Task not found' });

    res.json(task);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.deleteTask = async (req, res) => {
  try {
    const { id } = req.params;
    const task = await Task.findOneAndDelete({ _id: id, userId: req.user.id });

    if (!task) return res.status(404).json({ message: 'Task not found' });

    res.json({ message: 'Task deleted' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

// Public list of users (no sensitive fields)
exports.getUsers = async (req, res) => {
  try {
    const users = await User.find().select('-passwordHash -resetPasswordToken -resetPasswordExpires');
    res.json(users);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};
