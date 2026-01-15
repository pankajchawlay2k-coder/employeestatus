// tracking.js: mouse/keyboard listeners, face-api integration, socket.io client

const socket = io();

let lastActivity = Date.now();
let isActive = true;
let faceDetected = false;
let sessionId = null;
let faceCheckInterval = null;
let faceVideoEl = null;

function throttle(fn, wait) {
  let last = 0;
  return function (...args) {
    const now = Date.now();
    if (now - last >= wait) {
      last = now;
      fn.apply(this, args);
    }
  };
}

function getCurrentAppInfo() {
  // For web applications, use the hostname as the app name
  // This will capture social media sites like facebook.com, twitter.com, etc.
  const hostname = window.location.hostname;
  if (hostname) {
    // Remove www. prefix if present
    const cleanHostname = hostname.replace(/^www\./, '');

    // Map common websites and apps to friendly names
    const appMappings = {
      'facebook.com': 'Facebook',
      'twitter.com': 'Twitter',
      'x.com': 'Twitter',
      'instagram.com': 'Instagram',
      'linkedin.com': 'LinkedIn',
      'youtube.com': 'YouTube',
      'tiktok.com': 'TikTok',
      'snapchat.com': 'Snapchat',
      'whatsapp.com': 'WhatsApp',
      'telegram.org': 'Telegram',
      'discord.com': 'Discord',
      'reddit.com': 'Reddit',
      'pinterest.com': 'Pinterest',
      'tumblr.com': 'Tumblr',
      'gmail.com': 'Gmail',
      'outlook.com': 'Outlook',
      'yahoo.com': 'Yahoo Mail',
      'netflix.com': 'Netflix',
      'amazon.com': 'Amazon',
      'ebay.com': 'eBay',
      'craigslist.org': 'Craigslist',
      'github.com': 'GitHub',
      'stackoverflow.com': 'Stack Overflow',
      'slack.com': 'Slack',
      'zoom.us': 'Zoom',
      'teams.microsoft.com': 'Microsoft Teams',
      'meet.google.com': 'Google Meet',
      'drive.google.com': 'Google Drive',
      'docs.google.com': 'Google Docs',
      'sheets.google.com': 'Google Sheets',
      'slides.google.com': 'Google Slides'
    };

    const appName = appMappings[cleanHostname] || cleanHostname;
    return { appName, website: cleanHostname };
  }
  return { appName: 'Unknown App', website: '' };
}

function reportActivity() {
  isActive = true;
  lastActivity = Date.now();
}

['mousemove', 'mousedown', 'keydown'].forEach(evt => {
  window.addEventListener(evt, throttle(reportActivity, 1000));
});

// Initialize face detection using face-api.js
async function initFaceDetection() {
  if (!window.faceapi) {
    console.warn('face-api.js not loaded');
    return;
  }

  // load models from CDN
  try {
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri('https://vladmandic.github.io/face-api/model/')
    ]);
  } catch (err) {
    console.warn('Failed to load face-api models. Error:', err);
  }

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    console.warn('Camera not available');
    return;
  }

  try {
    faceVideoEl = document.getElementById('face-video');
    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    faceVideoEl.srcObject = stream;
    await faceVideoEl.play();

    if (faceCheckInterval) clearInterval(faceCheckInterval);
    // low-frequency checks (every 10 seconds)
    faceCheckInterval = setInterval(async () => {
      try {
        const detection = await faceapi.detectSingleFace(faceVideoEl, new faceapi.TinyFaceDetectorOptions());
        faceDetected = !!detection;
        const txtEl = document.getElementById('face-text');
        if (txtEl) {
          txtEl.innerText = faceDetected ? 'Detected' : 'Not detected';
          txtEl.className = faceDetected ? 'status-active' : 'status-away';
        }
      } catch (e) {
        console.error('Face detection error', e);
      }
    }, 10000);
  } catch (err) {
    console.warn('Camera permission denied or error:', err);
    faceDetected = false;
    const txtEl = document.getElementById('face-text');
    if (txtEl) txtEl.innerText = 'Unavailable';
  }
}

function stopFaceDetection() {
  if (faceCheckInterval) { clearInterval(faceCheckInterval); faceCheckInterval = null; }
  if (faceVideoEl && faceVideoEl.srcObject) {
    const tracks = faceVideoEl.srcObject.getTracks();
    tracks.forEach(t => t.stop());
    faceVideoEl.srcObject = null;
  }
  faceDetected = false;
  const txtEl = document.getElementById('face-text');
  if (txtEl) txtEl.innerText = 'Stopped';
}

setInterval(() => {
  const now = Date.now();
  if (now - lastActivity > 120000) isActive = false; // idle after 2 mins (120000ms)
  const sessionIdNow = window.__sessionId || null;
  const { appName, website } = getCurrentAppInfo();
  const payload = { isActive, isFaceDetected: faceDetected, timestamp: new Date().toISOString(), sessionId: sessionIdNow, appName, website };
  socket.emit('activity:update', payload);
}, 10000); // every 10s

socket.on('connect', () => {
  const token = localStorage.getItem('token');
  socket.emit('authenticate', { token });
});

// React to new users being created so dashboards can show updated counts/lists
socket.on('user:created', (data) => {
  const u = data && data.user;
  if (!u) return;
  // If there is a total employees element, increment it
  const totalEl = document.getElementById('total-employees');
  if (totalEl) { totalEl.textContent = parseInt(totalEl.textContent || '0', 10) + 1; }
  // Show a small notification if available
  if (typeof showNotification === 'function') {
    showNotification && showNotification(`New user registered: ${u.name}`, 'info');
  }
});

window.initFaceDetection = initFaceDetection;
window.stopFaceDetection = stopFaceDetection;