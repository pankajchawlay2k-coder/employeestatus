require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const ActivitySession = require('../models/ActivitySession');

const DB = process.env.MONGO_URI || 'mongodb://localhost:27017/productivity_pulse';

async function seed() {
  await mongoose.connect(DB, { useNewUrlParser: true, useUnifiedTopology: true });
  console.log('Connected to DB for seeding');

  // Create or update admin
  const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@local.test';
  const adminPass = process.env.SEED_ADMIN_PASSWORD || 'adminpass';
  let admin = await User.findOne({ email: adminEmail });
  const hash = await bcrypt.hash(adminPass, 10);
  if (!admin) {
    admin = await User.create({ name: 'Admin', email: adminEmail, passwordHash: hash, role: 'admin', department: 'Operations' });
    console.log('Created admin', adminEmail);
  } else {
    admin.passwordHash = hash;
    admin.role = 'admin';
    await admin.save();
    console.log('Updated admin credentials', adminEmail);
  }

  // Create sample users
  const sampleUsers = [
    { name: 'Alice Baker', email: 'alice@example.com', department: 'Development', position: 'Engineer' },
    { name: 'Bob Carter', email: 'bob@example.com', department: 'Design', position: 'Designer' },
    { name: 'Carol Diaz', email: 'carol@example.com', department: 'Marketing', position: 'Marketer' },
    { name: 'Dan Evans', email: 'dan@example.com', department: 'Sales', position: 'Sales' },
    { name: 'Eve Fox', email: 'eve@example.com', department: 'QA', position: 'QA' }
  ];

  for (const u of sampleUsers) {
    let user = await User.findOne({ email: u.email });
    if (!user) {
      user = await User.create({ name: u.name, email: u.email, passwordHash: hash, department: u.department, position: u.position, role: 'employee' });
      console.log('Created user', u.email);
    } else {
      console.log('User exists', u.email);
    }

    // Create a session for today with some pings
    const start = new Date(); start.setHours(9,0,0,0);
    const session = new ActivitySession({ userId: user._id, startTime: start, endTime: new Date(), totalActiveSeconds: 3600 });
    // add some pings across the hour
    for (let i=0;i<60;i+=5) {
      const t = new Date(start.getTime() + i*1000);
      const apps = ['Facebook', 'Twitter', 'Instagram', 'LinkedIn', 'YouTube', 'Gmail', 'GitHub', 'Dashboard'];
      const websites = ['facebook.com', 'twitter.com', 'instagram.com', 'linkedin.com', 'youtube.com', 'gmail.com', 'github.com', 'localhost'];
      const randomAppIndex = Math.floor(Math.random() * apps.length);
      session.activityPings.push({
        timestamp: t,
        isActive: Math.random() > 0.3,
        isFaceDetected: Math.random() > 0.15,
        appName: apps[randomAppIndex],
        website: websites[randomAppIndex]
      });
    }
    session.idlePeriods = [{ start: new Date(start.getTime() + 15*1000), end: new Date(start.getTime() + 25*1000) }];
    await session.save();
    console.log('Created session for', u.email);
  }

  console.log('Seeding complete. Closing DB.');
  await mongoose.disconnect();
}

seed().catch(err => { console.error('Seeding error', err); process.exit(1); });
