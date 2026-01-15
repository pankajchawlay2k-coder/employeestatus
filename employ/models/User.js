const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['employee', 'admin'], default: 'employee' },
  isActive: { type: Boolean, default: false },
  currentStatus: { type: String, enum: ['Offline', 'Active', 'Idle', 'Away'], default: 'Offline' },
  // Optional profile fields
  age: { type: Number },
  department: { type: String },
  position: { type: String },
  avatarUrl: { type: String },
  // Fields for password reset flow
  resetPasswordToken: { type: String },
  resetPasswordExpires: { type: Date },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('User', UserSchema);