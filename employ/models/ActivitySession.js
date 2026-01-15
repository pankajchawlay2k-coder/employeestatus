const mongoose = require('mongoose');

const PingSchema = new mongoose.Schema({
  timestamp: { type: Date, required: true },
  isActive: { type: Boolean, required: true },
  isFaceDetected: { type: Boolean, required: true },
  appName: { type: String, default: '' },
  website: { type: String, default: '' }
});

const IdlePeriodSchema = new mongoose.Schema({
  start: Date,
  end: Date
});

const ActivitySessionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  startTime: { type: Date, required: true },
  endTime: { type: Date },
  totalActiveSeconds: { type: Number, default: 0 },
  activityPings: [PingSchema],
  idlePeriods: [IdlePeriodSchema]
});

module.exports = mongoose.model('ActivitySession', ActivitySessionSchema);