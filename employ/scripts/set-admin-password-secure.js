require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const readline = require('readline');
const User = require('../models/User');

const DB = process.env.MONGO_URI || 'mongodb://localhost:27017/productivity_pulse';

async function updatePassword(email, newPassword) {
  const salt = await bcrypt.genSalt(10);
  const hash = await bcrypt.hash(newPassword, salt);

  let user = await User.findOne({ email });
  if (user) {
    user.passwordHash = hash;
    user.role = 'admin';
    user.isActive = true;
    await user.save();
    console.log(`Updated password for existing user: ${email} (role set to admin)`);
  } else {
    user = new User({ name: 'Admin', email, passwordHash: hash, role: 'admin', isActive: true });
    await user.save();
    console.log(`Created new admin user: ${email}`);
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length < 1) {
    console.error('Usage: node set-admin-password-secure.js <email>');
    process.exit(1);
  }

  const [email] = args;

  try {
    await mongoose.connect(DB, { useNewUrlParser: true, useUnifiedTopology: true });
    console.log('Connected to DB');

    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.stdoutMuted = true;

    rl._writeToOutput = function _writeToOutput(stringToWrite) {
      if (rl.stdoutMuted) rl.output.write('*');
      else rl.output.write(stringToWrite);
    };

    rl.question('Enter new password: ', (p1) => {
      rl.output.write('\n');
      rl.question('Confirm new password: ', async (p2) => {
        rl.output.write('\n');
        rl.close();

        if (!p1 || p1.length < 6) {
          console.error('Password must be at least 6 characters');
          process.exit(1);
        }
        if (p1 !== p2) {
          console.error('Passwords do not match');
          process.exit(1);
        }

        try {
          await updatePassword(email, p1);
          process.exit(0);
        } catch (err) {
          console.error('Error updating password:', err);
          process.exit(1);
        }
      });
    });
  } catch (err) {
    console.error('DB connection error', err);
    process.exit(1);
  }
}

main();
