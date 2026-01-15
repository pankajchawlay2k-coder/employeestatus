require('dotenv').config();
const path = require('path');
const http = require('http');
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

const authRoutes = require('./routes/auth');
const activityRoutes = require('./routes/activity');
const adminRoutes = require('./routes/admin');
const dashboardRoutes = require('./routes/dashboard');
const userRoutes = require('./routes/user');

const { setupSocket } = require('./config/socket'); // will add shortly

const app = express();
const server = http.createServer(app);

const io = require('socket.io')(server, {
  cors: {
    origin: process.env.CORS_ORIGIN || '*',
    methods: ['GET', 'POST']
  }
});

// make io available to request handlers so controllers can emit events
app.set('io', io);

app.use(express.json());
app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10000
});
app.use(limiter);

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/activity', activityRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/user', userRoutes);

// Serve static frontend
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

// DB connect
const DB = process.env.MONGO_URI || 'mongodb://localhost:27017/productivity_pulse';
mongoose.connect(DB, { useNewUrlParser: true, useUnifiedTopology: true })
  .then(() => console.log('MongoDB connected'))
  .catch(err => {
    console.error('MongoDB connection error:', err);
    console.error('Failed to connect to MongoDB - ensure Mongo is running and MONGO_URI is set correctly (see .env.example).');
    process.exit(1);
  });

// Setup socket logic (basic placeholder using io instance)
require('./config/socket')(io);

// Health check
app.get('/health', (req, res) => res.json({ status: 'ok' }));

const PORT = process.env.PORT || 4000;

if (require.main === module) {
  // Allow overriding the bind host for flexibility
  const HOST = process.env.HOST || '127.0.0.1';
  const MAX_PORT_TRIES = 10;
  let attempt = 0;

  const tryListen = (port) => {
    server.listen(port, HOST)
      .once('listening', () => {
        const addr = server.address();
        console.log(`Server listening on ${addr.address}:${addr.port}`);
      })
      .once('error', (err) => {
        if (err && err.code === 'EADDRINUSE' && attempt < MAX_PORT_TRIES) {
          console.warn(`Port ${port} in use, trying ${port + 1}...`);
          attempt++;
          setTimeout(() => tryListen(port + 1), 200);
          return;
        }

        console.error('Server error:', err);
        if (err && err.code === 'EADDRINUSE') {
          console.error(`EADDRINUSE: address already in use. To free the port run: npx kill-port ${port} or stop the process using it.`);
          if (process.platform === 'win32') {
            console.error(`Windows tip: run \"netstat -aon | findstr :${port}\" to find the PID, then \"taskkill /PID <pid> /F\" to stop it.`);
          } else {
            console.error(`Unix tip: run \"lsof -i :${port}\" or \"fuser -k ${port}/tcp\" to free the port.`);
          }
        }
        process.exit(1);
      });
  };

  tryListen(Number(PORT));

  process.on('uncaughtException', (err) => {
    console.error('Uncaught exception:', err);
    process.exit(1);
  });

  process.on('SIGINT', async () => {
    console.log('Received SIGINT, shutting down...');
    server.close(() => process.exit(0));
  });
}

module.exports = { app, server, io };