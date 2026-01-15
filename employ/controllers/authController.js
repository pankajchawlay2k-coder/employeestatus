const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const User = require('../models/User');
const { sendResetEmail } = require('../utils/email');

exports.register = async (req, res) => {
  const { name, email, password, role, age, department, position } = req.body;
  console.log('Register request body:', { name, email, password: password ? '***' : undefined, role, age, department, position });

  // Basic input validation
  if (!name || !email || !password) {
    return res.status(400).json({ message: 'Name, email and password are required' });
  }
  if (typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ message: 'Password must be at least 6 characters' });
  }

  try {
    const existing = await User.findOne({ email });
    if (existing) return res.status(400).json({ message: 'Email already in use' });

    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(password, salt);

    const user = new User({ name, email, passwordHash: hash, role: role || 'employee', age, department, position });
    await user.save();

    // Emit real-time event so admin and other clients know a new user registered
    try {
      const io = req.app && req.app.get('io');
      if (io) {
        const payload = { user: { id: user._id, name: user.name, email: user.email, role: user.role, currentStatus: user.currentStatus, age: user.age, department: user.department, position: user.position } };
        io.to('admins').emit('user:created', payload);
        io.to('employees').emit('user:created', payload);
      }
    } catch (e) {
      console.error('Error emitting user created event:', e);
    }

    const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET || 'secret', { expiresIn: '7d' });

    res.json({ token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.login = async (req, res) => {
  const { email, password } = req.body;

  // Basic validation
  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required' });
  }

  try {
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: 'Invalid credentials' });

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) return res.status(400).json({ message: 'Invalid credentials' });

    // Update user status to 'Active' upon successful login
    user.currentStatus = 'Active';
    user.isActive = true;
    await user.save();

    const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET || 'secret', { expiresIn: '7d' });

    // Emit real-time event to notify admin dashboard
    try {
      const io = req.app && req.app.get('io');
      if (io) {
        const payload = {
          userId: user._id,
          name: user.name,
          status: user.currentStatus,
          isActive: true,
          isFaceDetected: false // Assuming not detected on login
        };
        io.to('admins').emit('employee:status', payload);
      }
    } catch (e) {
      console.error('Error emitting login status event:', e);
    }

    res.json({ token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

// Request a password reset: generates token and emails link (or logs to console)
exports.forgotPassword = async (req, res) => {
  const { email } = req.body;
  try {
    const user = await User.findOne({ email });
    // Always return success message to avoid revealing whether email exists
    if (!user) return res.json({ message: 'If that email is registered, a reset link has been sent.' });

    const token = crypto.randomBytes(20).toString('hex');
    user.resetPasswordToken = token;
    user.resetPasswordExpires = Date.now() + 3600000; // 1 hour
    await user.save();

    const base = process.env.BASE_URL || `http://localhost:${process.env.PORT || 4000}`;
    const resetLink = `${base}/reset.html?token=${token}`;

    // send email (or log)
    try {
      await sendResetEmail(user.email, resetLink);
    } catch (e) {
      console.error('Error sending reset email:', e);
    }

    res.json({ message: 'If that email is registered, a reset link has been sent.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

// Reset password using token
exports.resetPassword = async (req, res) => {
  const { token, password } = req.body;
  try {
    const user = await User.findOne({ resetPasswordToken: token, resetPasswordExpires: { $gt: Date.now() } });
    if (!user) return res.status(400).json({ message: 'Invalid or expired token' });

    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(password, salt);
    user.passwordHash = hash;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();

    res.json({ message: 'Password updated successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

// Return current user info based on token
exports.me = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-passwordHash -resetPasswordToken -resetPasswordExpires');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ user });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

// Logout function - for JWT, we just return success since it's stateless
exports.logout = async (req, res) => {
  try {
    // Update user status to 'Offline' on logout
    const user = await User.findById(req.user.id);
    if (user) {
      user.currentStatus = 'Offline';
      user.isActive = false;
      await user.save();

      // Emit real-time event to notify admin dashboard
      try {
        const io = req.app && req.app.get('io');
        if (io) {
          const payload = {
            userId: user._id,
            name: user.name,
            status: 'Offline',
            isActive: false,
            isFaceDetected: false
          };
          io.to('admins').emit('employee:status', payload);
        }
      } catch (e) {
        console.error('Error emitting logout status event:', e);
      }
    }

    res.json({ message: 'Logged out successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};
