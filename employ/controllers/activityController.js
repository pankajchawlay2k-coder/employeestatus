const ActivitySession = require('../models/ActivitySession');

exports.startSession = async (req, res) => {
  const userId = req.user.id;
  try {
    const session = new ActivitySession({ userId, startTime: new Date() });
    await session.save();
    res.json({ sessionId: session._id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.endSession = async (req, res) => {
  const { sessionId } = req.body;
  try {
    const session = await ActivitySession.findById(sessionId);
    if (!session) return res.status(404).json({ message: 'Session not found' });
    session.endTime = new Date();
    // totalActiveSeconds calc and other updates would be done here
    await session.save();
    res.json({ message: 'Session ended' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.ping = async (req, res) => {
  const { sessionId, isActive, isFaceDetected, timestamp } = req.body;
  try {
    let session = null;
    if (sessionId) session = await ActivitySession.findById(sessionId);
    if (!session) {
      session = await ActivitySession.findOne({ userId: req.user.id, endTime: null });
    }
    if (!session) {
      session = new ActivitySession({ userId: req.user.id, startTime: timestamp ? new Date(timestamp) : new Date() });
    }

    session.activityPings.push({ timestamp: timestamp ? new Date(timestamp) : new Date(), isActive, isFaceDetected });
    await session.save();
    res.json({ message: 'Ping recorded', sessionId: session._id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};