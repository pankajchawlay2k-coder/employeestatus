require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');

const DB = process.env.MONGO_URI || 'mongodb://localhost:27017/productivity_pulse';

async function main() {
  const args = process.argv.slice(2);
  if (args.length < 2) {
    console.error('Usage: node set-admin-password.js <email> <newPassword>');
    process.exit(1);
  }

  const [email, newPassword] = args;
  if (newPassword.length < 6) {
    console.error('Password must be at least 6 characters');
    process.exit(1);
  }

  try {
    await mongoose.connect(DB, { useNewUrlParser: true, useUnifiedTopology: true });
    console.log('Connected to DB');

    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(newPassword, salt);

    let user = await User.findOne({ email });
    if (user) {
      user.passwordHash = hash;
      // optionally promote to admin
      user.role = 'admin';
      user.isActive = true;
      await user.save();
      console.log(`Updated password for existing user: ${email} (role set to admin)`);
    } else {
      user = new User({ name: 'Admin', email, passwordHash: hash, role: 'admin', isActive: true });
      await user.save();
      console.log(`Created new admin user: ${email}`);
    }

    process.exit(0);
  } catch (err) {
    console.error('Error:', err);
    process.exit(1);
  }
}

main();
