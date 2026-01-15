const jwt = require('jsonwebtoken');
const User = require('../models/User');
const ActivitySession = require('../models/ActivitySession');

module.exports = function (io) {
  const onlineUsers = new Map(); // socketId -> userId

  io.on('connection', (socket) => {
    console.log('Socket connected:', socket.id);

    socket.on('authenticate', (payload) => {
      const token = payload && payload.token;
      if (!token) return;
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secret');
        socket.userId = decoded.id;
        socket.userRole = decoded.role;
        onlineUsers.set(socket.id, socket.userId);
        if (socket.userRole === 'admin') socket.join('admins');
        else socket.join('employees');
      } catch (err) {
        console.warn('Invalid socket token', err.message);
      }
    });

    socket.on('activity:update', async (payload) => {
      // require authenticated socket
      if (!socket.userId) return;
      try {
        const { isActive, isFaceDetected, timestamp, sessionId, appName, website } = payload;
        const time = timestamp ? new Date(timestamp) : new Date();

        // find or create an active session
        let session = null;
        if (sessionId) session = await ActivitySession.findById(sessionId);
        if (!session) {
          session = await ActivitySession.findOne({ userId: socket.userId, endTime: null });
        }
        if (!session) {
          session = new ActivitySession({ userId: socket.userId, startTime: time });
        }

        session.activityPings.push({ timestamp: time, isActive: !!isActive, isFaceDetected: !!isFaceDetected, appName: appName || '', website: website || '' });
        await session.save();

        // derive status
        let status = 'Away';
        if (isActive) status = 'Active';

        // update user status
        await User.findByIdAndUpdate(socket.userId, { currentStatus: status, isActive: status === 'Active' });

        // broadcast to admins
        const user = await User.findById(socket.userId).select('name email currentStatus');
        const ping = { timestamp: time, isActive: !!isActive, isFaceDetected: !!isFaceDetected, appName: appName || '', website: website || '', sessionId: session._id };
        io.to('admins').emit('employee:status', { userId: socket.userId, name: user ? user.name : 'Unknown', status, isActive, isFaceDetected });
        // send detailed activity ping as well
        io.to('admins').emit('employee:activity', { userId: socket.userId, name: user ? user.name : 'Unknown', ping });

      } catch (err) {
        console.error('Error handling activity:update', err);
      }
    });

    socket.on('user:status', async (payload) => {
      if (!socket.userId) return;
      const { status } = payload; // 'active', 'inactive', 'idle'
      try {
          let dbStatus = 'Idle';
          if (status === 'active') dbStatus = 'Active';
          else if (status === 'inactive') dbStatus = 'Away';
          else if (status === 'idle') dbStatus = 'Idle';

          await User.findByIdAndUpdate(socket.userId, { currentStatus: dbStatus, isActive: dbStatus === 'Active' });
          
          const user = await User.findById(socket.userId).select('name email currentStatus');
          io.to('admins').emit('employee:status', { 
              userId: socket.userId, 
              name: user ? user.name : 'Unknown', 
              status: dbStatus, 
              isActive: dbStatus === 'Active', 
              isFaceDetected: false 
          });
      } catch (err) {
          console.error('Error updating user status:', err);
      }
    });

    socket.on('joinAdmin', () => {
      socket.join('admins');
    });

    socket.on('disconnect', async () => {
      console.log('Socket disconnected:', socket.id);
      onlineUsers.delete(socket.id);

      // Set user status to offline when they disconnect
      if (socket.userId) {
        try {
          await User.findByIdAndUpdate(socket.userId, {
            currentStatus: 'Offline',
            isActive: false
          });

          // Notify admins of the status change
          const user = await User.findById(socket.userId).select('name');
          io.to('admins').emit('employee:status', {
            userId: socket.userId,
            name: user ? user.name : 'Unknown',
            status: 'Offline',
            isActive: false,
            isFaceDetected: false
          });
        } catch (err) {
          console.error('Error updating user status on disconnect:', err);
        }
      }
    });
  });
};