// admin.js: admin UI with real-time updates, chart rendering, and CSV export
const socket = io();
let usersMap = new Map(); // userId -> row
let selectedUserId = null;
let chart = null;

socket.on('connect', () => {
  const token = localStorage.getItem('token');
  socket.emit('authenticate', { token });
  socket.emit('joinAdmin');
});

socket.on('employee:status', (data) => {
  // data: { userId, name, status, isActive, isFaceDetected }
  upsertUserRow(data);
});

// show detailed activity pings in the recent activity stream
socket.on('employee:activity', (data) => {
  // data: { userId, name, ping }
  addRecentActivityItem(data);
});

// when a new user registers, add them to the table/list
socket.on('user:created', (data) => {
  const u = data && data.user;
  if (!u) return;
  // Upsert user row in admin table with extra info
  upsertUserRow({ userId: u.id, name: u.name, status: u.currentStatus || 'Offline', department: u.department, position: u.position });
  // update stats if present
  const totalEl = document.getElementById('total-employees');
  if (totalEl) { totalEl.textContent = parseInt(totalEl.textContent || '0', 10) + 1; }
});

function formatSeconds(s) {
  if (!s) return '0s';
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${s % 60}s`;
  return `${s}s`;
}

async function loadUsersSummary() {
  const token = localStorage.getItem('token');
  const res = await fetch('/api/admin/users/summary', { headers: { 'Authorization': 'Bearer ' + token } });
  if (res.status !== 200) return;
  const arr = await res.json();
  arr.forEach(u => {
    upsertUserRow({
      userId: u.userId,
      name: u.name,
      department: u.department,
      status: u.status,
      activeTime: formatSeconds(u.activeSeconds),
      focusScore: u.focus + '%',
      breaks: u.breaks || 0,
      tasks: '-',
      performance: '-'
    });
  });
}

// Periodically refresh aggregated metrics (throttled)
let _summaryTimer = null;
function startSummaryRefresher() {
  if (_summaryTimer) return;
  _summaryTimer = setInterval(() => { loadUsersSummary(); }, 60000); // refresh every 60s
}

// call refresher after initial load
startSummaryRefresher();

// Throttled refresh for socket events to avoid API hammering
let _socketRefreshTimer = null;
function triggerSocketRefresh() {
    if (_socketRefreshTimer) return;
    _socketRefreshTimer = setTimeout(() => {
        loadUsersSummary();
        _socketRefreshTimer = null;
    }, 5000); // Debounce for 5 seconds
}

// Also refresh on admin socket activity to keep numbers more live
socket.on('employee:status', () => { triggerSocketRefresh(); });
socket.on('employee:activity', () => { triggerSocketRefresh(); });

async function loadUsersOnce() {
  await loadUsers(1);
  // load aggregated metrics (today) and recent activity
  await loadUsersSummary();
  await loadRecentActivity();
  // notify page-level handler that initial users are loaded
  if (typeof window.onAdminUsersLoaded === 'function') window.onAdminUsersLoaded();
}

async function loadRecentActivity() {
  const token = localStorage.getItem('token');
  const res = await fetch('/api/admin/activity/recent?limit=100', { headers: { 'Authorization': 'Bearer ' + token } });
  if (res.status !== 200) return;
  const arr = await res.json();
  const list = document.getElementById('recent-activity-list');
  list.innerHTML = '';
  arr.forEach(item => addRecentActivityItem({ userId: item.userId, name: item.name, ping: item.ping }));
}

function addRecentActivityItem({ userId, name, ping }) {
  const list = document.getElementById('recent-activity-list');
  if (!list) return;
  const el = document.createElement('div');
  el.className = 'activity-item';
  const time = new Date(ping.timestamp).toLocaleTimeString();
  const status = ping.isActive ? 'Active' : (ping.isFaceDetected ? 'Idle' : 'Away');
  el.innerHTML = `<div class="activity-user">${name}</div><div class="activity-desc">${status} - session ${ping.sessionId}</div><div class="activity-time">${time}</div>`;
  list.prepend(el);
  // trim to 200 items
  while (list.children.length > 200) list.removeChild(list.lastChild);
}

function upsertUserRow(user) {
  const tbody = document.querySelector('#employees-table tbody');
  let row = usersMap.get(user.userId);
  if (!row) {
    row = document.createElement('tr');
    row.dataset.id = user.userId;
    row.innerHTML = `<td class="name"></td><td class="department"></td><td class="status"></td><td class="active-time"></td><td class="focus"></td><td class="tasks"></td><td class="performance"></td><td class="actions"></td>`;
    tbody.appendChild(row);
    usersMap.set(user.userId, row);
  }

  row.querySelector('.name').innerText = user.name || row.querySelector('.name').innerText || 'Unknown';
  row.querySelector('.department').innerText = user.department || row.querySelector('.department').innerText || '';
  row.querySelector('.status').innerText = user.status || row.querySelector('.status').innerText || 'Offline';
  
  if (user.status) {
      row.querySelector('.status').className = 'status ' + `status-${user.status.toLowerCase()}`;
  }
  
  if (user.activeTime) row.querySelector('.active-time').innerText = user.activeTime;
  if (user.focusScore) row.querySelector('.focus').innerText = user.focusScore;
  
  // persist email on the row dataset if available
  if (user.email) row.dataset.email = user.email;
  // ensure breaks cell exists and update
  const breaksCell = row.querySelector('.breaks') || (() => { const el = document.createElement('td'); el.className = 'breaks'; row.insertBefore(el, row.querySelector('.tasks')); return el; })();
  if (typeof user.breaks !== 'undefined') breaksCell.innerText = String(user.breaks);
  
  if (user.tasks) row.querySelector('.tasks').innerText = user.tasks;
  if (user.performance) row.querySelector('.performance').innerText = user.performance;

  const actions = row.querySelector('.actions');
  actions.innerHTML = `<button class="view-btn">View</button> <button class="export-btn">Export CSV</button>`;

  actions.querySelector('.view-btn').onclick = () => { showUserModal(user.userId, user.name); };
  actions.querySelector('.export-btn').onclick = () => { downloadCSV(user.userId); };

  // notify any page-level sync handler (used by admin page to mirror table rows into grid cards)
  if (typeof window.onAdminUserUpsert === 'function') {
    try { window.onAdminUserUpsert({ userId: user.userId, name: user.name, department: user.department, position: user.position, status: user.status }); } catch (e) { console.error('onAdminUserUpsert failed', e); }
  }
}

let currentPage = 1;
let perPage = parseInt(document.getElementById('per-page')?.value || '10', 10);
let totalPages = 1;

async function loadUsers(page = 1) {
  const token = localStorage.getItem('token');
  const res = await fetch(`/api/admin/users?page=${page}&limit=${perPage}`, { headers: { 'Authorization': 'Bearer ' + token } });
  if (res.status === 200) {
    const body = await res.json();
    let users = [];
    if (Array.isArray(body)) {
      users = body;
      totalPages = 1;
      currentPage = 1;
    } else {
      users = body.users || [];
      totalPages = body.totalPages || 1;
      currentPage = body.page || 1;
    }

    const tbody = document.querySelector('#employees-table tbody');
    tbody.innerHTML = '';
    users.forEach(u => upsertUserRow({ userId: u._id, name: u.name, status: u.currentStatus, department: u.department, position: u.position, email: u.email }));

    document.getElementById('page-info').innerText = `Page ${currentPage} / ${totalPages}`;
  }
}

document.getElementById('prev-page').addEventListener('click', () => { if (currentPage > 1) loadUsers(currentPage - 1); });
document.getElementById('next-page').addEventListener('click', () => { if (currentPage < totalPages) loadUsers(currentPage + 1); });

document.getElementById('per-page').addEventListener('change', (e) => { perPage = parseInt(e.target.value, 10); loadUsers(1); });


async function selectUser(userId, name) {
  selectedUserId = userId;
  document.getElementById('selected-user').innerText = name;
  document.getElementById('export-csv').disabled = false;
  renderUserChart(userId);
  await loadUserActivity(userId);
}

async function loadUserActivity(userId) {
  const token = localStorage.getItem('token');
  const res = await fetch(`/api/admin/activity/${userId}`, { headers: { 'Authorization': 'Bearer ' + token } });
  if (res.status !== 200) {
    document.getElementById('user-activity-list').innerHTML = '<p>Failed to load activity</p>';
    return;
  }
  const sessions = await res.json();
  const list = document.getElementById('user-activity-list');
  list.innerHTML = '';

  // Build chart data of last 7 days if sessions exist
  const labels = [];
  const dataPoints = [];

  sessions.forEach(session => {
    const start = new Date(session.startTime);
    const end = session.endTime ? new Date(session.endTime) : null;
    const pings = session.activityPings || [];
    const activePings = pings.filter(p => p.isActive && p.isFaceDetected).length;
    const activeSeconds = activePings * 5; // approx conversion

    const sessionEl = document.createElement('div');
    sessionEl.className = 'session-item';
    sessionEl.innerHTML = `<div class="session-header">Session ${session._id} — ${start.toLocaleString()} ${end ? ' to ' + end.toLocaleString() : '(ongoing)'} — Active seconds: ${activeSeconds}</div>
      <div class="session-body" style="display:none;"><table class="pings-table"><thead><tr><th>Time</th><th>Active</th><th>Face</th></tr></thead><tbody></tbody></table></div>`;

    const tbody = sessionEl.querySelector('tbody');
    pings.forEach(p => {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${new Date(p.timestamp).toLocaleString()}</td><td>${p.isActive}</td><td>${p.isFaceDetected}</td>`;
      tbody.appendChild(tr);
    });

    sessionEl.querySelector('.session-header').onclick = () => {
      const body = sessionEl.querySelector('.session-body');
      body.style.display = body.style.display === 'none' ? 'block' : 'none';
    };

    list.appendChild(sessionEl);

    // aggregate day labels by session start
    const day = start.toLocaleDateString();
    const idx = labels.indexOf(day);
    if (idx === -1) { labels.push(day); dataPoints.push(Math.round(activeSeconds / 60)); } else { dataPoints[idx] += Math.round(activeSeconds / 60); }
  });

  // render chart
  const ctx = document.getElementById('employee-chart');
  if (chart) chart.destroy();
  chart = new Chart(ctx, { type: 'bar', data: { labels, datasets: [{ label: 'Active Minutes', data: dataPoints, backgroundColor: '#10b981' }] } });
}

// wire refresh button
const refreshBtn = document.getElementById('refresh-activity');
if (refreshBtn) refreshBtn.addEventListener('click', () => { if (selectedUserId) loadUserActivity(selectedUserId); });

async function renderUserChart(userId) {
  const token = localStorage.getItem('token');
  const res = await fetch(`/api/admin/activity/${userId}/summary`, { headers: { 'Authorization': 'Bearer ' + token } });
  if (res.status !== 200) return;
  const data = await res.json();

  const ctx = document.getElementById('employee-chart');
  const labels = data.labels;
  const values = data.activeMinutes;

  if (chart) chart.destroy();
  chart = new Chart(ctx, {
    type: 'bar',
    data: { labels, datasets: [{ label: 'Active Minutes', data: values, backgroundColor: '#3b82f6' }] }
  });
}

let modalChart = null;
async function renderModalChart(userId) {
  const token = localStorage.getItem('token');
  const res = await fetch(`/api/admin/activity/${userId}/summary`, { headers: { 'Authorization': 'Bearer ' + token } });
  if (res.status !== 200) return;
  const data = await res.json();

  const ctx = document.getElementById('modal-chart');
  const labels = data.labels;
  const values = data.activeMinutes;

  if (modalChart) modalChart.destroy();
  modalChart = new Chart(ctx, {
    type: 'line',
    data: { labels, datasets: [{ label: 'Active Minutes', data: values, borderColor: '#10b981', backgroundColor: 'rgba(16,185,129,0.1)', tension: 0.3 }] },
    options: { responsive: true, maintainAspectRatio: false }
  });
}

async function showUserModal(userId, name) {
  // set selected and trigger existing load functions
  selectedUserId = userId;
  document.getElementById('selected-user').innerText = name;
  document.getElementById('export-csv').disabled = false;

  // open modal
  const modal = document.getElementById('employee-modal');
  modal.classList.add('active');

  // fetch user details
  try {
    const token = localStorage.getItem('token');
    const res = await fetch(`/api/admin/users/${userId}`, { headers: { 'Authorization': 'Bearer ' + token } });
    if (res.status === 200) {
      const body = await res.json();
      const u = body.user;
      document.getElementById('modal-employee-name').innerText = u.name || name || 'Employee Details';
      document.getElementById('modal-name').innerText = u.name || '-';
      document.getElementById('modal-department').innerText = u.department || '-';
      document.getElementById('modal-role').innerText = u.position || u.role || '-';
      document.getElementById('modal-email').innerText = u.email || '-';
    } else {
      document.getElementById('modal-employee-name').innerText = name || 'Employee Details';
    }
  } catch (e) {
    console.error('Failed to load user details', e);
    document.getElementById('modal-employee-name').innerText = name || 'Employee Details';
  }

  // load activity list and modal chart
  await loadUserActivity(userId);
  await renderModalChart(userId);

  // populate today's quick stats from users summary
  try {
    const token = localStorage.getItem('token');
    const sres = await fetch('/api/admin/users/summary', { headers: { 'Authorization': 'Bearer ' + token } });
    if (sres.status === 200) {
      const arr = await sres.json();
      const found = arr.find(x => String(x.userId) === String(userId));
      if (found) {
        document.getElementById('modal-active-time').innerText = formatSeconds(found.activeSeconds);
        document.getElementById('modal-focus-score').innerText = (found.focus || 0) + '%';
        document.getElementById('modal-tasks').innerText = '-';
        document.getElementById('modal-breaks').innerText = (found.breaks || 0);
      }
    }
  } catch (e) {
    console.warn('Failed to fetch users summary for modal', e);
  }
}

// close modal
const closeModalBtn = document.getElementById('close-modal');
if (closeModalBtn) closeModalBtn.addEventListener('click', () => {
  document.getElementById('employee-modal').classList.remove('active');
});

async function downloadCSV(userId) {
  const token = localStorage.getItem('token');
  const start = document.getElementById('export-start').value;
  const end = document.getElementById('export-end').value;
  const params = new URLSearchParams();
  if (start) params.append('start', start);
  if (end) params.append('end', end);
  const res = await fetch(`/api/admin/activity/${userId}/export?${params.toString()}`, { headers: { 'Authorization': 'Bearer ' + token } });
  if (res.status !== 200) return alert('Export failed');
  const text = await res.text();
  const blob = new Blob([text], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `activity_${userId}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// wire export button
document.getElementById('export-csv').addEventListener('click', () => {
  if (selectedUserId) downloadCSV(selectedUserId);
});

document.getElementById('export-csv').addEventListener('click', () => {
  if (selectedUserId) downloadCSV(selectedUserId);
});

// initial load
loadUsersOnce();