// Real-time performance tracking system
class PerformanceTracker {
    constructor() {
        this.employee = {
            name: '',
            initials: ''
        };

        this.metrics = {
            activeTime: 0,
            focusScore: 0,
            breaks: 0,
            tasks: [],
            completedTasks: 0,
            lastActivity: Date.now(),
            sessionStart: Date.now(),
            focusEvents: [],
            activities: []
        };

        this.chartData = {
            today: {
                labels: [],
                focus: [],
                productivity: []
            },
            week: {
                labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
                focus: [0, 0, 0, 0, 0],
                productivity: [0, 0, 0, 0, 0]
            },
            month: {
                labels: ['Week 1', 'Week 2', 'Week 3', 'Week 4'],
                focus: [0, 0, 0, 0],
                productivity: [0, 0, 0, 0]
            }
        };

        this.isTracking = true;
        this.inactivityTimer = null;
        this.chart = null;

        this.loadUserData();
        this.loadStoredData();
        this.initializeTracking();
        this.startRealTimeUpdates();
    }

    async loadUserData() {
        try {
            const token = localStorage.getItem('token');
            if (!token) {
                window.location.href = '/index.html';
                return;
            }

            // Fetch user profile
            const profileRes = await fetch('/api/dashboard/profile', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (profileRes.ok) {
                const profileData = await profileRes.json();
                this.employee.name = profileData.user.name;
                this.employee.initials = this.employee.name.split(' ').map(n => n[0]).join('').toUpperCase();
                this.userId = profileData.user.id; // Store user ID for localStorage key
            }

            // Fetch user stats
            const statsRes = await fetch('/api/dashboard/stats', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (statsRes.ok) {
                const statsData = await statsRes.json();
                this.metrics.activeTime = statsData.activeTimeSeconds || 0;
                this.metrics.focusScore = parseInt(statsData.focusScore) || 0;
                this.metrics.breaks = statsData.breaks || 0;
                this.metrics.completedTasks = statsData.tasksCompleted || 0;

                // Update chart data
                this.chartData.today.labels = statsData.chartData.labels;
                this.chartData.today.focus = statsData.chartData.focusScores;
                this.chartData.today.productivity = statsData.chartData.productivity;
            }

            // Fetch user tasks
            const tasksRes = await fetch('/api/dashboard/tasks', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (tasksRes.ok) {
                const tasksData = await tasksRes.json();
                this.metrics.tasks = tasksData.map(task => ({
                    id: task._id,
                    description: task.description,
                    completed: task.completed,
                    createdAt: new Date(task.createdAt).toLocaleTimeString()
                }));
                this.metrics.completedTasks = this.metrics.tasks.filter(t => t.completed).length;
            }

            // Fetch user activity history
            const activityRes = await fetch('/api/dashboard/activity', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (activityRes.ok) {
                const activityData = await activityRes.json();
                // Convert server activities to frontend format and add to activities array
                const serverActivities = activityData.map(activity => ({
                    type: activity.type,
                    desc: activity.description,
                    time: new Date(activity.timestamp).toLocaleTimeString()
                }));
                // Merge with existing local activities, keeping local ones at the top
                this.metrics.activities = [...this.metrics.activities, ...serverActivities];
                // Keep only last 20 activities
                this.metrics.activities = this.metrics.activities.slice(0, 20);
            }

            this.updateUI();
        } catch (error) {
            console.error('Error loading user data:', error);
            window.location.href = '/index.html';
        }
    }
    
    loadStoredData() {
        if (this.userId) {
            const stored = localStorage.getItem(`performanceData_${this.userId}`);
            if (stored) {
                const data = JSON.parse(stored);
                const today = new Date().toDateString();

                // Only load today's data if it's the same day
                if (data.date === today) {
                    this.metrics = { ...this.metrics, ...data.metrics };
                    this.chartData = { ...this.chartData, ...data.chartData };
                } else {
                    // Reset for new day but keep historical data
                    this.metrics.activeTime = 0;
                    this.metrics.focusScore = 0;
                    this.metrics.breaks = 0;
                    this.metrics.tasks = [];
                    this.metrics.completedTasks = 0;
                    this.metrics.activities = [];
                    this.chartData.today = {
                        labels: [],
                        focus: [],
                        productivity: []
                    };
                }
            }
        }
    }
    
    saveData() {
        if (this.userId) {
            const data = {
                date: new Date().toDateString(),
                metrics: this.metrics,
                chartData: this.chartData
            };
            localStorage.setItem(`performanceData_${this.userId}`, JSON.stringify(data));
        }
    }
    
    initializeTracking() {
        // Track user activity
        document.addEventListener('mousemove', () => this.recordActivity());
        document.addEventListener('keypress', () => this.recordActivity());
        document.addEventListener('click', () => this.recordActivity());
        document.addEventListener('scroll', () => this.recordActivity());

        // Track page visibility
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                this.recordBreak();
    
            } else {
                this.recordActivity();
            }
        });

        // Update current app indicator
        this.updateCurrentAppIndicator();

        // Initialize activity
        this.addActivity('Session started', 'active');
        this.updateUI();
    }
    
    recordActivity() {
        const now = Date.now();
        const timeDiff = now - this.metrics.lastActivity;
        
        // If inactive for more than 5 minutes, record a break
        if (timeDiff > 5 * 60 * 1000) {
            this.recordBreak();
        }
        
        this.metrics.lastActivity = now;
        
        // Update focus score based on consistent activity
        this.updateFocusScore();
        
        // Clear inactivity timer
        clearTimeout(this.inactivityTimer);
        this.inactivityTimer = setTimeout(() => {
            this.showInactivityWarning();
        }, 5 * 60 * 1000);
    }
    
    recordBreak() {
        if (this.metrics.lastActivity) {
            const breakDuration = (Date.now() - this.metrics.lastActivity) / 1000 / 60; // in minutes
            if (breakDuration >= 1) {
                this.metrics.breaks++;
                this.addActivity(`Break taken (${Math.round(breakDuration)} min)`, 'idle');
                this.updateUI();
                this.saveData();
            }
        }
    }
    
    updateFocusScore() {
        const now = Date.now();
        this.metrics.focusEvents.push(now);
        
        // Keep only last 30 minutes of events
        const thirtyMinutesAgo = now - 30 * 60 * 1000;
        this.metrics.focusEvents = this.metrics.focusEvents.filter(event => event > thirtyMinutesAgo);
        
        // Calculate focus score based on activity frequency
        const eventsPerMinute = this.metrics.focusEvents.length / 30;
        this.metrics.focusScore = Math.min(100, Math.round(eventsPerMinute * 20));
    }
    
    startRealTimeUpdates() {
        // Update active time every second
        setInterval(() => {
            if (this.isTracking && !document.hidden) {
                this.metrics.activeTime++;
                this.updateActiveTime();
                
                // Update chart data every 5 minutes
                if (this.metrics.activeTime % 300 === 0) {
                    this.updateChartData();
                }
                
                // Save data every minute
                if (this.metrics.activeTime % 60 === 0) {
                    this.saveData();
                }
            }
        }, 1000);
        
        // Update focus score every 60 seconds
        setInterval(() => {
            this.updateFocusScore();
            this.updateCurrentAppIndicator();
            this.updateUI();
        }, 60000);
    }
    
    async addTask(description) {
        try {
            const token = localStorage.getItem('token');
            const res = await fetch('/api/dashboard/tasks', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ description })
            });

            if (res.ok) {
                const newTask = await res.json();
                const task = {
                    id: newTask._id,
                    description: newTask.description,
                    completed: newTask.completed,
                    createdAt: new Date(newTask.createdAt).toLocaleTimeString()
                };
                this.metrics.tasks.push(task);
                this.addActivity(`Task added: ${description}`, 'active');
                this.updateUI();
            }
        } catch (error) {
            console.error('Error adding task:', error);
        }
    }
    
    async toggleTask(taskId) {
        const task = this.metrics.tasks.find(t => t.id === taskId);
        if (task) {
            const newCompleted = !task.completed;

            try {
                const token = localStorage.getItem('token');
                const res = await fetch(`/api/dashboard/tasks/${taskId}`, {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({ completed: newCompleted })
                });

                if (res.ok) {
                    task.completed = newCompleted;
                    if (task.completed) {
                        this.metrics.completedTasks++;
                        this.addActivity(`Task completed: ${task.description}`, 'active');
                    } else {
                        this.metrics.completedTasks--;
                        this.addActivity(`Task reopened: ${task.description}`, 'active');
                    }
                    this.updateUI();
                }
            } catch (error) {
                console.error('Error updating task:', error);
            }
        }
    }
    
    addActivity(description, type) {
        const activity = {
            type,
            desc: description,
            time: new Date().toLocaleTimeString()
        };
        this.metrics.activities.unshift(activity);
        
        // Keep only last 20 activities
        this.metrics.activities = this.metrics.activities.slice(0, 20);
    }
    
    updateChartData() {
        const now = new Date();
        const timeLabel = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        
        this.chartData.today.labels.push(timeLabel);
        this.chartData.today.focus.push(this.metrics.focusScore);
        this.chartData.today.productivity.push(Math.round((this.metrics.completedTasks / Math.max(1, this.metrics.tasks.length)) * 100));
        
        // Keep only last 20 data points
        if (this.chartData.today.labels.length > 20) {
            this.chartData.today.labels.shift();
            this.chartData.today.focus.shift();
            this.chartData.today.productivity.shift();
        }
        
        this.updateChart();
    }
    
    updateActiveTime() {
        const hours = Math.floor(this.metrics.activeTime / 3600);
        const minutes = Math.floor((this.metrics.activeTime % 3600) / 60);
        document.getElementById('active-time').textContent = `${hours}h ${minutes}m`;
    }
    
    updateUI() {
        // Update user info
        document.getElementById('user-avatar').textContent = this.employee.initials;
        document.getElementById('user-name').textContent = this.employee.name;
        document.getElementById('welcome-name').textContent = this.employee.name;
        
        // Update metrics
        this.updateActiveTime();
        document.getElementById('focus-score').textContent = `${this.metrics.focusScore}%`;
        document.getElementById('breaks').textContent = this.metrics.breaks;
        document.getElementById('tasks').textContent = `${this.metrics.completedTasks}/${this.metrics.tasks.length}`;
        
        // Update task list
        this.updateTaskList();
        
        // Update activity list
        this.updateActivityList();
        
        // Update change messages
        this.updateChangeMessages();
    }
    
    updateTaskList() {
        const taskList = document.getElementById('task-list');
        taskList.innerHTML = '';
        
        this.metrics.tasks.forEach(task => {
            const taskItem = document.createElement('div');
            taskItem.className = `task-item ${task.completed ? 'completed' : ''}`;
            taskItem.innerHTML = `
                <input type="checkbox" class="task-checkbox" ${task.completed ? 'checked' : ''} 
                       onchange="tracker.toggleTask(${task.id})">
                <span class="task-text">${task.description}</span>
                <span class="task-time">${task.createdAt}</span>
            `;
            taskList.appendChild(taskItem);
        });
    }
    
    updateActivityList() {
        const activityList = document.getElementById('activity-list');
        activityList.innerHTML = '';
        
        this.metrics.activities.forEach(activity => {
            const activityItem = document.createElement('div');
            activityItem.className = 'activity-item';
            activityItem.innerHTML = `
                <div class="activity-icon ${activity.type}">
                    <i class="fas fa-${this.getActivityIcon(activity.type)}"></i>
                </div>
                <div class="activity-content">
                    <div class="activity-desc">${activity.desc}</div>
                    <div class="activity-time">${activity.time}</div>
                </div>
            `;
            activityList.appendChild(activityItem);
        });
    }
    
    updateChangeMessages() {
        const focusChange = this.metrics.focusScore > 70 ? 'Excellent focus' : 
                           this.metrics.focusScore > 50 ? 'Good focus' : 'Needs improvement';
        document.getElementById('focus-score-change').textContent = focusChange;
        
        const breakMessage = this.metrics.breaks === 0 ? 'No breaks yet' :
                            this.metrics.breaks === 1 ? '1 break taken' :
                            `${this.metrics.breaks} breaks taken`;
        document.getElementById('breaks-change').textContent = breakMessage;
        
        const taskMessage = this.metrics.tasks.length === 0 ? 'Add tasks below' :
                           this.metrics.completedTasks === this.metrics.tasks.length ? 'All tasks completed!' :
                           `${this.metrics.tasks.length - this.metrics.completedTasks} remaining`;
        document.getElementById('tasks-change').textContent = taskMessage;
    }
    
    getActivityIcon(type) {
        switch(type) {
            case 'active': return 'check-circle';
            case 'idle': return 'coffee';
            case 'inactive': return 'pause-circle';
            case 'app': return 'globe';
            default: return 'circle';
        }
    }
    
    showInactivityWarning() {
        const warning = document.getElementById('inactivity-warning');
        warning.classList.add('show');
        
        const statusDot = document.getElementById('status-dot');
        const statusText = document.getElementById('status-text');
        statusDot.className = 'status-dot inactive';
        statusText.textContent = 'Inactive';
        
        this.addActivity('Inactive period detected', 'inactive');
    }
    
    hideInactivityWarning() {
        const warning = document.getElementById('inactivity-warning');
        warning.classList.remove('show');
        
        const statusDot = document.getElementById('status-dot');
        const statusText = document.getElementById('status-text');
        statusDot.className = 'status-dot active';
        statusText.textContent = 'Active';
        
        this.recordActivity();
    }
    
    initChart() {
        const ctx = document.getElementById('performance-chart').getContext('2d');
        
        this.chart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: this.chartData.today.labels,
                datasets: [
                    {
                        label: 'Focus Score',
                        data: this.chartData.today.focus,
                        borderColor: '#3b82f6',
                        backgroundColor: 'rgba(59, 130, 246, 0.1)',
                        tension: 0.4,
                        fill: true
                    },
                    {
                        label: 'Productivity',
                        data: this.chartData.today.productivity,
                        borderColor: '#10b981',
                        backgroundColor: 'rgba(16, 185, 129, 0.1)',
                        tension: 0.4,
                        fill: true
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'top',
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        max: 100
                    }
                }
            }
        });
    }
    
    updateChart() {
        if (this.chart) {
            this.chart.data.labels = this.chartData.today.labels;
            this.chart.data.datasets[0].data = this.chartData.today.focus;
            this.chart.data.datasets[1].data = this.chartData.today.productivity;
            this.chart.update();
        }
    }
    
    switchChartPeriod(period) {
        if (this.chart) {
            const data = this.chartData[period];
            this.chart.data.labels = data.labels;
            this.chart.data.datasets[0].data = data.focus;
            this.chart.data.datasets[1].data = data.productivity;
            this.chart.update();
        }
    }

    updateCurrentAppIndicator() {
        const currentAppEl = document.getElementById('current-app');
        if (currentAppEl) {
            // Get current app info from tracking.js function
            const { appName } = getCurrentAppInfo();
            currentAppEl.textContent = appName;
        }
    }
}

// Initialize the tracker
let tracker;

document.addEventListener('DOMContentLoaded', () => {
    tracker = new PerformanceTracker();
    
    // Update current time
    function updateCurrentTime() {
        const now = new Date();
        const hours = now.getHours().toString().padStart(2, '0');
        const minutes = now.getMinutes().toString().padStart(2, '0');
        const seconds = now.getSeconds().toString().padStart(2, '0');
        document.getElementById('current-time').textContent = `${hours}:${minutes}:${seconds}`;
    }
    
    updateCurrentTime();
    setInterval(updateCurrentTime, 1000);
    
    // Initialize chart after a short delay to ensure data is loaded
    setTimeout(() => {
        tracker.initChart();
        tracker.updateChartData();
    }, 1000);
    
    // Task management
    const addTaskBtn = document.getElementById('add-task-btn');
    const taskInputGroup = document.getElementById('task-input-group');
    const taskInput = document.getElementById('task-input');
    const saveTaskBtn = document.getElementById('save-task-btn');
    const cancelTaskBtn = document.getElementById('cancel-task-btn');
    
    addTaskBtn.addEventListener('click', () => {
        taskInputGroup.style.display = 'flex';
        taskInput.focus();
    });
    
    saveTaskBtn.addEventListener('click', () => {
        const description = taskInput.value.trim();
        if (description) {
            tracker.addTask(description);
            taskInput.value = '';
            taskInputGroup.style.display = 'none';
        }
    });
    
    cancelTaskBtn.addEventListener('click', () => {
        taskInput.value = '';
        taskInputGroup.style.display = 'none';
    });
    
    taskInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            saveTaskBtn.click();
        }
    });
    
    // Inactivity warning buttons
    document.getElementById('continue-working').addEventListener('click', () => {
        tracker.hideInactivityWarning();
    });
    
    document.getElementById('take-break').addEventListener('click', () => {
        tracker.hideInactivityWarning();
        const statusDot = document.getElementById('status-dot');
        const statusText = document.getElementById('status-text');
        statusDot.className = 'status-dot idle';
        statusText.textContent = 'On Break';
        tracker.addActivity('Manual break started', 'idle');
    });
    
    // Chart period controls
    document.querySelectorAll('.chart-control').forEach(control => {
        control.addEventListener('click', () => {
            document.querySelectorAll('.chart-control').forEach(c => c.classList.remove('active'));
            control.classList.add('active');
            tracker.switchChartPeriod(control.getAttribute('data-period'));
        });
    });
    
    // Simulate face tracking
    initializeFaceTracking();

    // Logout functionality
    const logoutBtn = document.getElementById('logout-btn');
    logoutBtn.addEventListener('click', async () => {
        try {
            const token = localStorage.getItem('token');
            if (token) {
                // Call logout API to update server status
                await fetch('/api/auth/logout', {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`
                    }
                });
            }
        } catch (error) {
            console.error('Error during logout:', error);
        } finally {
            // Always remove token and redirect, even if API call fails
            localStorage.removeItem('token');
            window.location.href = '/index.html';
        }
    });
});

function initializeFaceTracking() {
    const video = document.getElementById('face-video');
    const faceText = document.getElementById('face-text');
    
    // Simulate face tracking
    setTimeout(() => {
        faceText.textContent = 'Face detected';
    }, 2000);
    
    // Simulate face tracking status changes
    setInterval(() => {
        if (Math.random() > 0.9) {
            faceText.textContent = 'No face detected';
            setTimeout(() => {
                faceText.textContent = 'Face detected';
            }, 3000);
        }
    }, 10000);
}