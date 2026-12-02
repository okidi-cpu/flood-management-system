/**
 * dashboard.js - Clean implementation
 * Handles all dashboard functionality including Leaflet map with real database data
 * NO HARDCODED DATA - Everything comes from MySQL database
 */

(function() {
    'use strict';

    // ===== STATE =====
    const state = {
        currentUser: null,
        token: null,
        permissions: [],
        map: null,
        mapInitialized: false,
        charts: {},
        data: {
            riskZones: [],
            incidents: [],
            alerts: [],
            waterLevels: [],
            evacuationCenters: [],
            rescueTeams: [],
            weatherData: [],
            feedback: [],
            users: []
        }
    };

    // ===== API HELPER =====
    async function api(endpoint, method = 'GET', body = null) {
        const token = localStorage.getItem('token');
        if (!token) {
            window.location.href = '/login.html';
            throw new Error('Not authenticated');
        }

        const options = {
            method,
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        };

        if (body && (method === 'POST' || method === 'PUT' || method === 'PATCH')) {
            options.body = JSON.stringify(body);
        }

        const response = await fetch(`/api${endpoint}`, options);

        if (!response.ok) {
            const error = await response.json().catch(() => ({ message: 'API error' }));
            throw new Error(error.message || `HTTP ${response.status}`);
        }

        if (response.status === 204) return { success: true };
        
        return await response.json();
    }

    // ===== TOAST NOTIFICATION =====
    function showToast(message, type = 'success') {
        const toast = document.createElement('div');
        toast.style.cssText = `
            position: fixed; top: 20px; right: 20px; padding: 16px 24px;
            border-radius: 8px; z-index: 10000; max-width: 400px;
            background: ${type === 'success' ? 'linear-gradient(135deg, #4caf50, #388e3c)' :
                         type === 'error' ? 'linear-gradient(135deg, #ff6b6b, #ee5a6f)' :
                         'linear-gradient(135deg, #00d4ff, #0099ff)'};
            color: white; font-size: 14px; font-weight: 600;
            box-shadow: 0 8px 32px rgba(0,0,0,0.3); animation: slideIn 0.3s ease-out;
        `;
        toast.textContent = message;
        document.body.appendChild(toast);
        setTimeout(() => toast.remove(), 3000);
    }

    // ===== LOAD ALL DATA FROM DATABASE =====
    async function loadAllData() {
        console.log('📊 Loading all data from MySQL database...');

        try {
            const dashboardData = await api('/dashboard/main');
            if (dashboardData.success && dashboardData.data) {
                state.data.riskZones = dashboardData.data.riskZones || [];
                state.data.incidents = dashboardData.data.incidents || [];
                state.data.alerts = dashboardData.data.alerts || [];
                state.data.waterLevels = dashboardData.data.waterLevels || [];
                state.data.evacuationCenters = dashboardData.data.evacuationCenters || [];
                state.data.rescueTeams = dashboardData.data.rescueTeams || [];

                console.log('✅ Dashboard data loaded:', {
                    riskZones: state.data.riskZones.length,
                    incidents: state.data.incidents.length,
                    alerts: state.data.alerts.length,
                    waterLevels: state.data.waterLevels.length,
                    evacuationCenters: state.data.evacuationCenters.length
                });

                updateDashboardStats(dashboardData.data.stats);
                updateIncidentsTable();
                updateAlertsList();
                updateMapStats();
                updateFooterTimestamp(dashboardData.data.lastUpdated);
                updateMonitoringPage(dashboardData.data.waterLevels);
                updateEvacuationPage(state.data.evacuationCenters);
                updateRescuePage(dashboardData.data.rescueTeams);
                
                await loadIncidentsByRegion();
            }

            try {
                const usersData = await api('/users');
                if (usersData.users) {
                    state.data.users = usersData.users;
                    console.log('✅ Users loaded:', state.data.users.length);
                    updateUsersPage();
                }
            } catch (err) {
                console.warn('Could not load users:', err.message);
            }

            try {
                const weatherData = await api('/weather');
                if (weatherData.success && weatherData.data) {
                    state.data.weatherData = weatherData.data;
                    console.log('✅ Weather loaded:', state.data.weatherData.length);
                    updateWeatherPage();
                }
            } catch (err) {
                console.warn('Could not load weather:', err.message);
            }

            try {
                const feedbackData = await api('/feedback');
                if (feedbackData.success && feedbackData.data) {
                    state.data.feedback = feedbackData.data;
                    console.log('✅ Feedback loaded:', state.data.feedback.length);
                    updateFeedbackPage();
                }
            } catch (err) {
                console.warn('Could not load feedback:', err.message);
            }

            updateSettingsPage();

            console.log('✅ All data loaded successfully');
        } catch (error) {
            console.error('❌ Error loading data:', error);
            showToast('Error loading dashboard data', 'error');
        }
    }

    // ===== UPDATE DASHBOARD STATS =====
    function updateDashboardStats(stats) {
        if (!stats) return;
        
        const els = {
            'totalIncidents': stats.total_incidents || 0,
            'activeAlerts': stats.active_alerts || 0,
            'evacCenters': stats.evacuation_centers || 0,
            'rescueTeams': stats.active_rescue_teams || 0
        };

        Object.entries(els).forEach(([id, value]) => {
            const el = document.getElementById(id);
            if (el) el.textContent = value;
        });
    }

    // ===== UPDATE FOOTER TIMESTAMP =====
    function updateFooterTimestamp(lastUpdated) {
        const footer = document.querySelector('#dashboard .footer p');
        if (!footer) return;

        if (lastUpdated) {
            const date = new Date(lastUpdated);
            footer.textContent = `Last updated: ${date.toLocaleString()}`;
        } else {
            footer.textContent = `Last updated: ${new Date().toLocaleString()}`;
        }
    }

    // ===== UPDATE MONITORING PAGE =====
    function updateMonitoringPage(waterLevels) {
        const statsContainer = document.getElementById('monitoringStats');
        if (statsContainer && waterLevels) {
            const critical = waterLevels.filter(w => w.status === 'Critical').length;
            const warning = waterLevels.filter(w => w.status === 'Warning').length;
            const normal = waterLevels.filter(w => w.status === 'Normal').length;

            statsContainer.innerHTML = `
                <div class="card">
                    <div class="card-icon" style="background:rgba(255,107,107,0.1)">🔴</div>
                    <p class="card-label">Critical Levels</p>
                    <p class="card-value" style="color:#ff6b6b">${critical}</p>
                </div>
                <div class="card">
                    <div class="card-icon" style="background:rgba(255,193,7,0.1)">⚠️</div>
                    <p class="card-label">Warning Levels</p>
                    <p class="card-value" style="color:#ffc107">${warning}</p>
                </div>
                <div class="card">
                    <div class="card-icon" style="background:rgba(76,175,80,0.1)">✅</div>
                    <p class="card-label">Normal Levels</p>
                    <p class="card-value" style="color:#4caf50">${normal}</p>
                </div>
            `;
        }

        const tbody = document.getElementById('monitoringTableBody');
        if (!tbody) return;

        tbody.innerHTML = '';

        if (!waterLevels || waterLevels.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:32px;">No water level data found</td></tr>';
            return;
        }

        waterLevels.forEach(wl => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>${wl.location_name || wl.zone}</td>
                <td style="font-weight:700;color:${getStatusColor(wl.status)}">${wl.current_level}m</td>
                <td>${wl.threshold_level}m</td>
                <td><span class="status-badge status-${wl.status?.toLowerCase()}">${wl.status}</span></td>
                <td>${wl.trend === 'Rising' ? '📈' : wl.trend === 'Falling' ? '📉' : '➡️'} ${wl.trend}</td>
                <td>${new Date(wl.measured_at).toLocaleString()}</td>
            `;
            tbody.appendChild(row);
        });
    }

    function getStatusColor(status) {
        const colors = {
            'Critical': '#ff6b6b',
            'Warning': '#ffc107',
            'Normal': '#4caf50',
            'Alert': '#ff9800'
        };
        return colors[status] || '#00d4ff';
    }

    // ===== UPDATE EVACUATION PAGE =====
    function updateEvacuationPage(evacCenters) {
        const statsContainer = document.getElementById('evacuationStats');
        if (statsContainer && evacCenters) {
            const total = evacCenters.length;
            const active = evacCenters.filter(e => e.status === 'Active').length;
            const totalOccupancy = evacCenters.reduce((sum, e) => sum + (e.current_occupancy || 0), 0);
            const totalCapacity = evacCenters.reduce((sum, e) => sum + (e.max_capacity || 0), 0);
            const avgOccupancy = totalCapacity > 0 ? Math.round((totalOccupancy / totalCapacity) * 100) : 0;

            statsContainer.innerHTML = `
                <div class="card">
                    <div class="card-icon">🛡️</div>
                    <p class="card-label">Total Centers</p>
                    <p class="card-value">${total}</p>
                </div>
                <div class="card">
                    <div class="card-icon" style="background:rgba(76,175,80,0.1)">✅</div>
                    <p class="card-label">Active Centers</p>
                    <p class="card-value" style="color:#4caf50">${active}</p>
                </div>
                <div class="card">
                    <div class="card-icon" style="background:rgba(0,212,255,0.1)">👥</div>
                    <p class="card-label">Total Occupancy</p>
                    <p class="card-value">${totalOccupancy.toLocaleString()}</p>
                </div>
                <div class="card">
                    <div class="card-icon" style="background:rgba(255,193,7,0.1)">📊</div>
                    <p class="card-label">Avg Occupancy</p>
                    <p class="card-value" style="color:${avgOccupancy > 80 ? '#ff6b6b' : avgOccupancy > 50 ? '#ffc107' : '#4caf50'}">${avgOccupancy}%</p>
                </div>
            `;
        }

        const tbody = document.getElementById('evacuationTableBody');
        if (!tbody) return;

        tbody.innerHTML = '';

        if (!evacCenters || evacCenters.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:32px;">No evacuation centers found</td></tr>';
            return;
        }

        evacCenters.forEach(center => {
            const row = document.createElement('tr');
            const occupancyPct = center.max_capacity ? Math.round((center.current_occupancy / center.max_capacity) * 100) : 0;
            const pctColor = occupancyPct > 80 ? '#ff6b6b' : occupancyPct > 50 ? '#ffc107' : '#4caf50';

            row.innerHTML = `
                <td style="font-weight:600">${center.name}</td>
                <td>${center.zone}</td>
                <td>${center.max_capacity?.toLocaleString() || 'N/A'}</td>
                <td>${center.current_occupancy?.toLocaleString() || 0}</td>
                <td><span style="color:${pctColor};font-weight:700">${occupancyPct}%</span></td>
                <td><span class="status-badge status-${center.status?.toLowerCase()}">${center.status}</span></td>
                <td>${center.contact_person || 'N/A'}</td>
            `;
            tbody.appendChild(row);
        });
    }

    // ===== UPDATE RESCUE TEAMS PAGE =====
    function updateRescuePage(rescueTeams) {
        const statsContainer = document.getElementById('rescueStats');
        if (statsContainer && rescueTeams) {
            const total = rescueTeams.length;
            const active = rescueTeams.filter(t => t.status === 'Active').length;
            const deployed = rescueTeams.filter(t => t.status === 'Deployed').length;
            const totalMembers = rescueTeams.reduce((sum, t) => sum + (t.members_count || 0), 0);

            statsContainer.innerHTML = `
                <div class="card">
                    <div class="card-icon">👥</div>
                    <p class="card-label">Total Teams</p>
                    <p class="card-value">${total}</p>
                </div>
                <div class="card">
                    <div class="card-icon" style="background:rgba(76,175,80,0.1)">✅</div>
                    <p class="card-label">Active Teams</p>
                    <p class="card-value" style="color:#4caf50">${active}</p>
                </div>
                <div class="card">
                    <div class="card-icon" style="background:rgba(255,152,0,0.1)">🚨</div>
                    <p class="card-label">Deployed</p>
                    <p class="card-value" style="color:#ff9800">${deployed}</p>
                </div>
                <div class="card">
                    <div class="card-icon" style="background:rgba(0,212,255,0.1)">👤</div>
                    <p class="card-label">Total Members</p>
                    <p class="card-value">${totalMembers}</p>
                </div>
            `;
        }

        const tbody = document.getElementById('rescueTableBody');
        if (!tbody) return;

        tbody.innerHTML = '';

        if (!rescueTeams || rescueTeams.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:32px;">No rescue teams found</td></tr>';
            return;
        }

        rescueTeams.forEach(team => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td style="font-weight:600">${team.team_name}</td>
                <td>${team.zone}</td>
                <td>${team.members_count || 0}</td>
                <td><span class="status-badge status-${team.status?.toLowerCase()}">${team.status}</span></td>
                <td>${team.current_deployment || 'Not deployed'}</td>
            `;
            tbody.appendChild(row);
        });
    }

    // ===== UPDATE WEATHER PAGE =====
    function updateWeatherPage() {
        const container = document.getElementById('weatherCards');
        if (!container) return;

        container.innerHTML = '';

        if (!state.data.weatherData || state.data.weatherData.length === 0) {
            container.innerHTML = '<div style="text-align:center;padding:32px;grid-column:1/-1;">No weather data found</div>';
            return;
        }

        state.data.weatherData.forEach(weather => {
            const card = document.createElement('div');
            card.className = 'card';

            const weatherIcon = getWeatherIcon(weather.weather_condition);
            const tempColor = weather.temperature > 30 ? '#ff6b6b' : weather.temperature < 20 ? '#00d4ff' : '#4caf50';

            card.innerHTML = `
                <div style="text-align:center;margin-bottom:16px;">
                    <div style="font-size:48px;margin-bottom:8px;">${weatherIcon}</div>
                    <h3 style="margin:0 0 4px 0;color:#e0e0e0;">${weather.zone}</h3>
                    <p style="margin:0;color:#7080a0;font-size:12px;">${weather.weather_condition}</p>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
                    <div style="text-align:center;padding:12px;background:rgba(0,212,255,0.05);border-radius:8px;">
                        <p style="margin:0;font-size:11px;color:#7080a0;">Temperature</p>
                        <p style="margin:8px 0 0 0;font-size:24px;font-weight:700;color:${tempColor}">${weather.temperature}°C</p>
                    </div>
                    <div style="text-align:center;padding:12px;background:rgba(0,212,255,0.05);border-radius:8px;">
                        <p style="margin:0;font-size:11px;color:#7080a0;">Humidity</p>
                        <p style="margin:8px 0 0 0;font-size:24px;font-weight:700;color:#00d4ff">${weather.humidity}%</p>
                    </div>
                    <div style="text-align:center;padding:12px;background:rgba(0,212,255,0.05);border-radius:8px;">
                        <p style="margin:0;font-size:11px;color:#7080a0;">Rainfall</p>
                        <p style="margin:8px 0 0 0;font-size:24px;font-weight:700;color:#4caf50">${weather.rainfall}mm</p>
                    </div>
                    <div style="text-align:center;padding:12px;background:rgba(0,212,255,0.05);border-radius:8px;">
                        <p style="margin:0;font-size:11px;color:#7080a0;">Updated</p>
                        <p style="margin:8px 0 0 0;font-size:11px;color:#9ca3b8;">${new Date(weather.measured_at).toLocaleTimeString()}</p>
                    </div>
                </div>
            `;
            container.appendChild(card);
        });
    }

    function getWeatherIcon(condition) {
        const icons = {
            'Sunny': '☀️',
            'Partly Cloudy': '⛅',
            'Cloudy': '☁️',
            'Rainy': '🌧️',
            'Heavy Rain': '⛈️',
            'Storm': '⛈️',
            'Clear': '🌙',
            'Foggy': '🌫️'
        };
        return icons[condition] || '🌤️';
    }

    // ===== UPDATE FEEDBACK PAGE =====
    function updateFeedbackPage() {
        const tbody = document.getElementById('feedbackTableBody');
        if (!tbody) return;

        tbody.innerHTML = '';

        if (!state.data.feedback || state.data.feedback.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;padding:32px;">No feedback found</td></tr>';
            return;
        }

        state.data.feedback.forEach(fb => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td style="font-weight:600">${fb.user_name}</td>
                <td>${fb.zone}</td>
                <td>${fb.message}</td>
                <td>${new Date(fb.created_at).toLocaleString()}</td>
            `;
            tbody.appendChild(row);
        });
    }

    // ===== UPDATE USERS PAGE =====
    function updateUsersPage() {
        loadUsers();
    }

    // ===== UPDATE SETTINGS PAGE =====
    function updateSettingsPage() {
        const container = document.getElementById('settingsContent');
        if (!container) return;

        const user = state.currentUser;
        const token = localStorage.getItem('token');

        container.innerHTML = `
            <div style="margin-bottom:24px;">
                <h3 style="color:#00d4ff;margin-bottom:12px;">👤 User Information</h3>
                <div style="display:grid;gap:12px;">
                    <div style="display:flex;justify-content:space-between;padding:12px;background:rgba(0,212,255,0.05);border-radius:8px;">
                        <span style="color:#7080a0;">Username:</span>
                        <span style="font-weight:600;">${user?.username}</span>
                    </div>
                    <div style="display:flex;justify-content:space-between;padding:12px;background:rgba(0,212,255,0.05);border-radius:8px;">
                        <span style="color:#7080a0;">Full Name:</span>
                        <span style="font-weight:600;">${user?.full_name || 'N/A'}</span>
                    </div>
                    <div style="display:flex;justify-content:space-between;padding:12px;background:rgba(0,212,255,0.05);border-radius:8px;">
                        <span style="color:#7080a0;">Email:</span>
                        <span style="font-weight:600;">${user?.email || 'N/A'}</span>
                    </div>
                    <div style="display:flex;justify-content:space-between;padding:12px;background:rgba(0,212,255,0.05);border-radius:8px;">
                        <span style="color:#7080a0;">Role:</span>
                        <span style="font-weight:600;color:#00d4ff;">${user?.role}</span>
                    </div>
                </div>
            </div>

            <div style="margin-bottom:24px;">
                <h3 style="color:#00d4ff;margin-bottom:12px;">🔐 Session Information</h3>
                <div style="display:grid;gap:12px;">
                    <div style="display:flex;justify-content:space-between;padding:12px;background:rgba(0,212,255,0.05);border-radius:8px;">
                        <span style="color:#7080a0;">Token Status:</span>
                        <span style="font-weight:600;color:#4caf50;">${token ? 'Active' : 'Inactive'}</span>
                    </div>
                    <div style="display:flex;justify-content:space-between;padding:12px;background:rgba(0,212,255,0.05);border-radius:8px;">
                        <span style="color:#7080a0;">Login Time:</span>
                        <span style="font-weight:600;">${new Date().toLocaleString()}</span>
                    </div>
                </div>
            </div>

            <div style="margin-bottom:24px;">
                <h3 style="color:#00d4ff;margin-bottom:12px;">ℹ️ System Information</h3>
                <div style="display:grid;gap:12px;">
                    <div style="display:flex;justify-content:space-between;padding:12px;background:rgba(0,212,255,0.05);border-radius:8px;">
                        <span style="color:#7080a0;">System:</span>
                        <span style="font-weight:600;">Flood Management System</span>
                    </div>
                    <div style="display:flex;justify-content:space-between;padding:12px;background:rgba(0,212,255,0.05);border-radius:8px;">
                        <span style="color:#7080a0;">Version:</span>
                        <span style="font-weight:600;">1.0.0</span>
                    </div>
                    <div style="display:flex;justify-content:space-between;padding:12px;background:rgba(0,212,255,0.05);border-radius:8px;">
                        <span style="color:#7080a0;">Database:</span>
                        <span style="font-weight:600;color:#4caf50;">Connected</span>
                    </div>
                    <div style="display:flex;justify-content:space-between;padding:12px;background:rgba(0,212,255,0.05);border-radius:8px;">
                        <span style="color:#7080a0;">Server:</span>
                        <span style="font-weight:600;">http://localhost:3000</span>
                    </div>
                </div>
            </div>

            <div style="margin-top:32px;padding-top:24px;border-top:1px solid rgba(0,212,255,0.1);">
                <button onclick="localStorage.removeItem('token');localStorage.removeItem('user');window.location.href='/login.html';" 
                    style="width:100%;padding:12px;background:linear-gradient(135deg,#ff6b6b,#ee5a6f);color:white;border:none;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer;">
                    🚪 Logout
                </button>
            </div>
        `;
    }

    // ===== UPDATE INCIDENTS TABLE =====
    function updateIncidentsTable() {
        const tbody = document.getElementById('incidentsTableBody');
        if (!tbody) return;

        tbody.innerHTML = '';

        if (state.data.incidents.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:32px;">No incidents found</td></tr>';
            return;
        }

        state.data.incidents.slice(0, 10).forEach(incident => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>${incident.incident_id || incident.id}</td>
                <td>${incident.location}</td>
                <td>${incident.type}</td>
                <td><span class="status-badge" style="background:${getPriorityColor(incident.priority)}20;color:${getPriorityColor(incident.priority)}">${incident.priority}</span></td>
                <td><span class="status-badge status-${incident.status?.toLowerCase().replace(' ', '-')}">${incident.status}</span></td>
                <td>${incident.zone}</td>
            `;
            tbody.appendChild(row);
        });
    }

    function getPriorityColor(priority) {
        const colors = {
            'Critical': '#ff6b6b',
            'High': '#ff9800',
            'Medium': '#ffc107',
            'Low': '#4caf50'
        };
        return colors[priority] || '#00d4ff';
    }

    // ===== UPDATE ALERTS TABLE =====
    function updateAlertsList() {
        const tbody = document.getElementById('alertsTableBody');
        if (!tbody) return;

        tbody.innerHTML = '';

        if (state.data.alerts.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:32px;">No alerts found</td></tr>';
            return;
        }

        state.data.alerts.slice(0, 10).forEach(alert => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>${alert.title}</td>
                <td><span class="status-badge" style="background:${getAlertColor(alert.type)}20;color:${getAlertColor(alert.type)}">${alert.type}</span></td>
                <td>${alert.zone}</td>
                <td><span class="status-badge status-${alert.status?.toLowerCase().replace(' ', '-')}">${alert.status}</span></td>
                <td>${formatDate(alert.created_at)}</td>
                <td>
                    <button class="btn btn-sm btn-primary view-alert-btn" data-alert-id="${alert.alert_id || alert.id}">View</button>
                </td>
            `;
            tbody.appendChild(row);
        });
    }

    function getAlertColor(type) {
        const colors = {
            'Critical': '#ff6b6b',
            'High': '#ff9800',
            'Moderate': '#ffc107',
            'Info': '#00d4ff'
        };
        return colors[type] || '#00d4ff';
    }

    // ===== UPDATE MAP STATS =====
    function updateMapStats() {
        const container = document.getElementById('riskStatsCards');
        if (!container) return;

        container.innerHTML = '';

        if (state.data.riskZones.length === 0) {
            container.innerHTML = '<div style="text-align:center;padding:32px;">No risk zones found in database</div>';
            return;
        }

        const counts = {
            'Critical': state.data.riskZones.filter(z => z.risk_level === 'Critical').length,
            'High': state.data.riskZones.filter(z => z.risk_level === 'High').length,
            'Moderate': state.data.riskZones.filter(z => z.risk_level === 'Moderate').length,
            'Low': state.data.riskZones.filter(z => z.risk_level === 'Low').length
        };

        const colors = {
            'Critical': '#ff0000',
            'High': '#ff6b6b',
            'Moderate': '#ffc107',
            'Low': '#4caf50'
        };

        Object.entries(counts).forEach(([level, count]) => {
            const card = document.createElement('div');
            card.className = 'card';
            card.innerHTML = `
                <div class="card-icon" style="background:${colors[level]}20">⚠️</div>
                <p class="card-label">${level} Risk</p>
                <p style="font-size:32px;font-weight:700;color:${colors[level]}">${count}</p>
            `;
            container.appendChild(card);
        });

        setTimeout(() => {
            if (!state.mapInitialized && typeof L !== 'undefined') {
                initRiskMap();
            }
        }, 100);
    }

    // ===== LOAD AND RENDER INCIDENTS BY REGION CHART =====
    async function loadIncidentsByRegion() {
        try {
            const chartData = await api('/dashboard/incidents-by-region');
            if (chartData.success && chartData.data && chartData.data.length > 0) {
                renderBarChart(chartData.data);
            } else {
                console.warn('⚠️ No chart data available');
            }
        } catch (error) {
            console.error('❌ Error loading chart data:', error);
        }
    }

    // ===== RENDER BAR CHART =====
    function renderBarChart(data) {
        const canvas = document.getElementById('barChart');
        if (!canvas) return;

        if (state.charts.bar) {
            state.charts.bar.destroy();
        }

        const labels = data.map(item => item.zone);
        const values = data.map(item => item.incident_count);
        const colors = [
            'rgba(255, 107, 107, 0.8)',
            'rgba(255, 152, 0, 0.8)',
            'rgba(255, 193, 7, 0.8)',
            'rgba(76, 175, 80, 0.8)',
            'rgba(0, 212, 255, 0.8)',
            'rgba(156, 39, 176, 0.8)'
        ];

        const ctx = canvas.getContext('2d');
        state.charts.bar = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Incidents',
                    data: values,
                    backgroundColor: colors.slice(0, labels.length),
                    borderColor: colors.slice(0, labels.length).map(c => c.replace('0.8', '1')),
                    borderWidth: 2,
                    borderRadius: 6
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: 'rgba(26, 31, 58, 0.95)',
                        titleColor: '#00d4ff',
                        bodyColor: '#e0e0e0',
                        borderColor: 'rgba(0, 212, 255, 0.3)',
                        borderWidth: 1,
                        padding: 12
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: { color: 'rgba(0, 212, 255, 0.05)' },
                        ticks: { color: '#9ca3b8', font: { size: 11 } }
                    },
                    x: {
                        grid: { color: 'rgba(0, 212, 255, 0.05)' },
                        ticks: { color: '#9ca3b8', font: { size: 11 } }
                    }
                }
            }
        });

        console.log('✅ Chart rendered successfully');
    }

    // ===== INITIALIZE RISK MAP =====
    function initRiskMap() {
        console.log('🗺️ initRiskMap() called');
        console.log('   mapInitialized:', state.mapInitialized);
        console.log('   typeof L:', typeof L);
        console.log('   riskZones count:', state.data.riskZones.length);

        const mapContainer = document.getElementById('riskMap');
        const mapPage = document.getElementById('map');

        if (!mapContainer) {
            console.error('❌ Map container element not found in DOM!');
            return;
        }

        console.log('✅ Map container found, dimensions:', mapContainer.offsetWidth, 'x', mapContainer.offsetHeight);

        if (typeof L === 'undefined') {
            console.error('❌ Leaflet library (L) is not defined!');
            return;
        }

        const isMapPageVisible = mapPage && mapPage.classList.contains('active');
        
        if (!isMapPageVisible) {
            console.log('⚠️ Map page is not visible, deferring initialization');
            return;
        }

        if (state.mapInitialized) {
            console.log('ℹ️ Map already initialized, calling invalidateSize()');
            if (state.map) {
                state.map.invalidateSize();
            }
            return;
        }

        if (state.data.riskZones.length === 0) {
            console.warn('⚠️ No risk zones data loaded yet');
            return;
        }

        console.log('🗺️ Creating Leaflet map...');

        try {
            mapContainer.style.display = 'block';
            mapContainer.style.visibility = 'visible';

            setTimeout(() => {
                console.log('📐 Container dimensions after timeout:', mapContainer.offsetWidth, 'x', mapContainer.offsetHeight);

                if (mapContainer.offsetWidth === 0 || mapContainer.offsetHeight === 0) {
                    console.error('❌ Map container still has 0 dimensions, waiting...');
                    setTimeout(() => initRiskMap(), 500);
                    return;
                }

                state.map = L.map('riskMap', {
                    center: [-1.2921, 36.8219],
                    zoom: 11,
                    zoomControl: true,
                    scrollWheelZoom: true
                });

                console.log('✅ Map object created');

                L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                    attribution: '&copy; OpenStreetMap',
                    maxZoom: 18
                }).addTo(state.map);

                console.log('✅ Tile layer added');

                const zoneColors = {
                    'Critical': '#ff0000',
                    'High': '#ff6b6b',
                    'Moderate': '#ffc107',
                    'Low': '#4caf50'
                };

                const zoneRadius = {
                    'Critical': 600,
                    'High': 450,
                    'Moderate': 350,
                    'Low': 250
                };

                let markersAdded = 0;
                const validBounds = [];

                state.data.riskZones.forEach((zone) => {
                    const lat = parseFloat(zone.latitude);
                    const lng = parseFloat(zone.longitude);

                    if (!lat || !lng || lat === 0 || lng === 0) {
                        console.warn(`⚠️ Invalid coords for ${zone.zone}`);
                        return;
                    }

                    const color = zoneColors[zone.risk_level] || '#00d4ff';
                    const radius = zoneRadius[zone.risk_level] || 1000;

                    console.log(`✅ Adding ${zone.zone}: ${lat.toFixed(6)}, ${lng.toFixed(6)} - ${zone.risk_level}`);

                    L.circle([lat, lng], {
                        radius: radius,
                        color: color,
                        fillColor: color,
                        fillOpacity: 0.5,
                        weight: 3
                    }).addTo(state.map).bindPopup(`
                        <div style="min-width:250px;padding:12px;">
                            <h3 style="color:${color};margin:0 0 10px 0;">${zone.zone}</h3>
                            <p><strong>Risk:</strong> ${zone.risk_level}</p>
                            <p><strong>Population:</strong> ${(zone.population_at_risk || 0).toLocaleString()}</p>
                            <p><strong>Incidents:</strong> ${zone.incident_count || 0}</p>
                            <p><strong>Alerts:</strong> ${zone.alert_count || 0}</p>
                            ${zone.description ? `<p><em>${zone.description}</em></p>` : ''}
                        </div>
                    `);

                    validBounds.push([lat, lng]);
                    markersAdded++;
                });

                console.log(`📊 Added ${markersAdded} markers`);
                state.mapInitialized = true;

                if (validBounds.length > 0) {
                    const bounds = L.latLngBounds(validBounds);
                    state.map.fitBounds(bounds, { padding: [50, 50] });
                    console.log('✅ Map bounds set');
                }

                setTimeout(() => {
                    state.map.invalidateSize();
                    console.log('✅ Map render forced - DONE');
                }, 200);

                showToast(`Map loaded: ${markersAdded} zones from database`, 'success');

            }, 300);

        } catch (error) {
            console.error('❌ Map error:', error);
            showToast('Map error: ' + error.message, 'error');
        }
    }

    // ===== NAVIGATION =====
    function setupNavigation() {
        const navItems = document.querySelectorAll('.nav-item');
        const pages = document.querySelectorAll('.page');

        const pageTitles = {
            'dashboard': 'Flood Management System',
            'monitoring': 'Flood Monitoring',
            'incidents': 'Incident Reports',
            'alerts': 'Alerts & Notifications',
            'evacuation': 'Evacuation Centers',
            'rescue': 'Rescue Teams',
            'weather': 'Weather Data',
            'map': 'Risk Zones Map',
            'feedback': 'Community Feedback',
            'users': 'System Users',
            'reports': 'Reports & Analytics',
            'settings': 'Settings',
            'help': 'Help Center'
        };

        applyRoleBasedNavigation(navItems);

        navItems.forEach(item => {
            item.addEventListener('click', () => {
                const pageName = item.getAttribute('data-page');

                if (!canAccessPage(pageName)) {
                    console.warn(`⚠️ Access denied to page: ${pageName}`);
                    showToast('You do not have permission to access this page', 'error');
                    const dashboardNavItem = document.querySelector('.nav-item[data-page="dashboard"]');
                    if (dashboardNavItem) dashboardNavItem.click();
                    return;
                }

                pages.forEach(p => p.classList.remove('active'));
                const targetPage = document.getElementById(pageName);
                if (targetPage) targetPage.classList.add('active');

                navItems.forEach(n => n.classList.remove('active'));
                item.classList.add('active');

                const pageTitle = document.getElementById('pageTitle');
                if (pageTitle) pageTitle.textContent = pageTitles[pageName] || 'Flood Management System';

                if (pageName === 'map') {
                    console.log('🗺️ Navigated to map page');
                    setTimeout(() => {
                        if (!state.mapInitialized && typeof L !== 'undefined') {
                            initRiskMap();
                        } else if (state.map) {
                            state.map.invalidateSize();
                        }
                    }, 100);
                }
            });
        });

        const sidebarToggle = document.getElementById('sidebarToggle');
        if (sidebarToggle) {
            sidebarToggle.addEventListener('click', () => {
                const sidebar = document.getElementById('sidebar');
                if (sidebar) sidebar.classList.toggle('collapsed');
            });
        }

        const logoutBtn = document.querySelector('.sidebar-logout');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', () => {
                localStorage.removeItem('token');
                localStorage.removeItem('user');
                window.location.href = '/login.html';
            });
        }
    }

    // ===== ROLE-BASED PERMISSIONS =====
    function canAccessPage(pageName) {
        if (!state.currentUser || !state.currentUser.role) {
            return false;
        }
        const rolePermissions = getRolePagePermissions(state.currentUser.role);
        return rolePermissions.includes(pageName);
    }

    function getRolePagePermissions(role) {
        const permissionMatrix = {
            'Viewer': ['dashboard', 'monitoring', 'map', 'feedback'],
            'Emergency Responder': ['dashboard', 'monitoring', 'incidents', 'weather', 'map', 'feedback'],
            'System Operator': ['dashboard', 'monitoring', 'incidents', 'alerts', 'evacuation', 'rescue', 'weather', 'map', 'feedback', 'reports'],
            'Administrator': ['dashboard', 'monitoring', 'incidents', 'alerts', 'evacuation', 'rescue', 'weather', 'map', 'feedback', 'reports', 'users', 'settings']
        };
        return permissionMatrix[role] || [];
    }

    function applyRoleBasedNavigation(navItems) {
        if (!state.currentUser || !state.currentUser.role) {
            console.warn('⚠️ No user role found');
            return;
        }

        const allowedPages = getRolePagePermissions(state.currentUser.role);
        console.log(`🔐 Role: ${state.currentUser.role}`);
        console.log(`📋 Allowed pages:`, allowedPages);

        navItems.forEach(item => {
            const pageName = item.getAttribute('data-page');
            if (allowedPages.includes(pageName)) {
                item.classList.remove('hidden');
                console.log(`  ✅ Show: ${pageName}`);
            } else {
                item.classList.add('hidden');
                console.log(`  ❌ Hide: ${pageName}`);
            }
        });

        if (!allowedPages.includes('dashboard') && allowedPages.length > 0) {
            const firstAllowedPage = allowedPages[0];
            const firstNavItem = document.querySelector(`.nav-item[data-page="${firstAllowedPage}"]`);
            if (firstNavItem) {
                setTimeout(() => firstNavItem.click(), 100);
            }
        }
    }

    // ===== MODAL & FORM MANAGEMENT =====
    function openModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) modal.classList.add('active');
    }

    function closeModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) modal.classList.remove('active');
    }

    function formatDate(dateString) {
        if (!dateString) return 'N/A';
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', { 
            year: 'numeric', 
            month: 'short', 
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    function createBadge(text, type) {
        return `<span class="badge badge-${type.toLowerCase()}">${text}</span>`;
    }

    // ===== USER MANAGEMENT =====
    function initUserManagement() {
        const addUserBtn = document.getElementById('addUserBtn');
        if (addUserBtn) {
            addUserBtn.addEventListener('click', () => openAddUserModal());
        }

        const searchInput = document.getElementById('userSearchInput');
        if (searchInput) {
            let searchTimeout;
            searchInput.addEventListener('input', (e) => {
                clearTimeout(searchTimeout);
                searchTimeout = setTimeout(() => {
                    loadUsers(e.target.value);
                }, 500);
            });
        }

        const usersTableBody = document.getElementById('usersTableBody');
        if (usersTableBody) {
            usersTableBody.addEventListener('click', (e) => {
                const viewBtn = e.target.closest('.view-user-btn');
                if (viewBtn) {
                    const userId = viewBtn.dataset.userId;
                    if (userId) viewUser(parseInt(userId));
                    return;
                }

                const editBtn = e.target.closest('.edit-user-btn');
                if (editBtn) {
                    const userId = editBtn.dataset.userId;
                    if (userId) editUser(parseInt(userId));
                    return;
                }

                const deleteBtn = e.target.closest('.delete-user-btn');
                if (deleteBtn) {
                    const userId = deleteBtn.dataset.userId;
                    const username = deleteBtn.dataset.username;
                    if (userId && username) deleteUser(parseInt(userId), username);
                    return;
                }
            });
        }

        setupUserModalListeners();
    }

    function setupUserModalListeners() {
        const closeBtn = document.getElementById('addUserModalClose');
        const cancelBtn = document.getElementById('userFormCancel');
        const submitBtn = document.getElementById('userFormSubmit');

        if (closeBtn) closeBtn.addEventListener('click', () => closeModal('addUserModal'));
        if (cancelBtn) cancelBtn.addEventListener('click', () => closeModal('addUserModal'));
        if (submitBtn) submitBtn.addEventListener('click', handleUserFormSubmit);

        const viewCloseBtn = document.getElementById('userModalClose');
        const viewCancelBtn = document.getElementById('userModalCancel');
        const editBtn = document.getElementById('userModalEditBtn');

        if (viewCloseBtn) viewCloseBtn.addEventListener('click', () => closeModal('userModal'));
        if (viewCancelBtn) viewCancelBtn.addEventListener('click', () => closeModal('userModal'));
        if (editBtn) editBtn.addEventListener('click', () => {
            closeModal('userModal');
            const userId = editBtn.dataset.userId;
            if (userId) openEditUserModal(userId);
        });
    }

    function openAddUserModal() {
        document.getElementById('addUserModalTitle').textContent = 'Add New User';
        document.getElementById('userFormSubmit').textContent = 'Create User';
        document.getElementById('userId').value = '';
        document.getElementById('userUsername').value = '';
        document.getElementById('userFullName').value = '';
        document.getElementById('userEmail').value = '';
        document.getElementById('userPassword').value = '';
        document.getElementById('userRole').value = '';
        document.getElementById('userStatus').value = 'Active';
        document.getElementById('passwordRequired').style.display = 'inline';
        clearFormErrors();
        openModal('addUserModal');
    }

    async function openEditUserModal(userId) {
        try {
            const user = await api(`/users/${userId}`);
            document.getElementById('addUserModalTitle').textContent = 'Edit User';
            document.getElementById('userFormSubmit').textContent = 'Update User';
            document.getElementById('userId').value = user.id;
            document.getElementById('userUsername').value = user.username;
            document.getElementById('userFullName').value = user.full_name || '';
            document.getElementById('userEmail').value = user.email;
            document.getElementById('userPassword').value = '';
            document.getElementById('userRole').value = user.role;
            document.getElementById('userStatus').value = user.status;
            document.getElementById('passwordRequired').style.display = 'none';
            clearFormErrors();
            openModal('addUserModal');
        } catch (error) {
            showToast('Failed to load user: ' + error.message, 'error');
        }
    }

    async function handleUserFormSubmit() {
        clearFormErrors();

        const userId = document.getElementById('userId').value;
        const username = document.getElementById('userUsername').value.trim();
        const fullName = document.getElementById('userFullName').value.trim();
        const email = document.getElementById('userEmail').value.trim();
        const password = document.getElementById('userPassword').value;
        const role = document.getElementById('userRole').value;
        const status = document.getElementById('userStatus').value;

        let hasError = false;
        if (!username) { showFormError('userUsername', 'userUsernameError', 'Username is required'); hasError = true; }
        if (!fullName) { showFormError('userFullName', 'userFullNameError', 'Full name is required'); hasError = true; }
        if (!email) { showFormError('userEmail', 'userEmailError', 'Email is required'); hasError = true; }
        if (!userId && !password) { showFormError('userPassword', 'userPasswordError', 'Password is required'); hasError = true; }
        if (password && password.length < 6) { showFormError('userPassword', 'userPasswordError', 'Password must be at least 6 characters'); hasError = true; }
        if (!role) { showFormError('userRole', 'userRoleError', 'Role is required'); hasError = true; }

        if (hasError) return;

        const submitBtn = document.getElementById('userFormSubmit');
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner"></span> Saving...';

        try {
            const normalizedStatus = status ? status.toLowerCase() : 'active';
            const userData = { username, full_name: fullName, email, role, status: normalizedStatus };
            if (password) userData.password = password;

            if (userId) {
                await api(`/users/${userId}`, 'PATCH', userData);
                showToast('User updated successfully', 'success');
            } else {
                await api('/users', 'POST', userData);
                showToast('User created successfully', 'success');
            }

            closeModal('addUserModal');
            await loadUsers();
        } catch (error) {
            showToast('Failed to save user: ' + error.message, 'error');
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = userId ? 'Update User' : 'Create User';
        }
    }

    function showFormError(inputId, errorId, message) {
        const errorEl = document.getElementById(errorId);
        if (errorEl) {
            errorEl.textContent = message;
            errorEl.classList.add('show');
        }
    }

    function clearFormErrors() {
        document.querySelectorAll('.form-error').forEach(el => {
            el.textContent = '';
            el.classList.remove('show');
        });
    }

    async function loadUsers(searchQuery = '') {
        const tbody = document.getElementById('usersTableBody');
        if (!tbody) return;

        try {
            let users;
            if (searchQuery) {
                const result = await api(`/users/search?query=${encodeURIComponent(searchQuery)}`);
                users = result.users || [];
            } else {
                const result = await api('/users');
                users = result.users || [];
            }

            if (users.length === 0) {
                tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:32px;">No users found</td></tr>';
                return;
            }

            tbody.innerHTML = users.map(user => `
                <tr>
                    <td><strong>${user.username}</strong></td>
                    <td>${user.full_name || 'N/A'}</td>
                    <td>${user.email}</td>
                    <td>${createBadge(user.role, user.role.replace(' ', '-').toLowerCase())}</td>
                    <td>${createBadge(user.status, user.status.toLowerCase())}</td>
                    <td>
                        <div class="table-actions">
                            <button class="btn btn-primary btn-xs view-user-btn" data-user-id="${user.id}">👁️ View</button>
                            <button class="btn btn-warning btn-xs edit-user-btn" data-user-id="${user.id}">✏️ Edit</button>
                            <button class="btn btn-danger btn-xs delete-user-btn" data-user-id="${user.id}" data-username="${user.username}">🗑️ Delete</button>
                        </div>
                    </td>
                </tr>
            `).join('');
        } catch (error) {
            console.error('Failed to load users:', error);
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:32px;color:#ff6b6b;">Failed to load users</td></tr>';
        }
    }

    async function viewUser(userId) {
        try {
            const user = await api(`/users/${userId}`);
            const modalBody = document.getElementById('userModalBody');
            modalBody.innerHTML = `
                <div style="display: grid; gap: 16px;">
                    <div><strong>Username:</strong> ${user.username}</div>
                    <div><strong>Full Name:</strong> ${user.full_name || 'N/A'}</div>
                    <div><strong>Email:</strong> ${user.email}</div>
                    <div><strong>Role:</strong> ${createBadge(user.role, user.role.replace(' ', '-').toLowerCase())}</div>
                    <div><strong>Status:</strong> ${createBadge(user.status, user.status.toLowerCase())}</div>
                    <div><strong>Created:</strong> ${formatDate(user.created_at)}</div>
                    <div><strong>Last Updated:</strong> ${formatDate(user.updated_at)}</div>
                </div>
            `;
            document.getElementById('userModalTitle').textContent = 'User Details';
            document.getElementById('userModalEditBtn').dataset.userId = user.id;
            openModal('userModal');
        } catch (error) {
            showToast('Failed to load user details: ' + error.message, 'error');
        }
    }

    function editUser(userId) {
        openEditUserModal(userId);
    }

    async function deleteUser(userId, username) {
        if (!confirm(`Are you sure you want to permanently delete user "${username}"? This action cannot be undone.`)) {
            return;
        }

        try {
            await api(`/users/${userId}`, 'DELETE');
            showToast(`User "${username}" has been deleted`, 'success');
            await loadUsers();
        } catch (error) {
            showToast('Failed to delete user: ' + error.message, 'error');
        }
    }

    // ===== INCIDENT MANAGEMENT =====
    function initIncidentManagement() {
        const addBtn = document.getElementById('addIncidentBtn');
        if (addBtn) {
            addBtn.addEventListener('click', () => openAddIncidentModal());
        }

        const closeBtn = document.getElementById('incidentModalClose');
        const cancelBtn = document.getElementById('incidentFormCancel');
        const submitBtn = document.getElementById('incidentFormSubmit');

        if (closeBtn) closeBtn.addEventListener('click', () => closeModal('incidentModal'));
        if (cancelBtn) cancelBtn.addEventListener('click', () => closeModal('incidentModal'));
        if (submitBtn) submitBtn.addEventListener('click', handleIncidentFormSubmit);
    }

    function openAddIncidentModal() {
        document.getElementById('incidentModalTitle').textContent = 'Report New Incident';
        document.getElementById('incidentFormSubmit').textContent = 'Report Incident';
        document.getElementById('incidentId').value = '';
        document.getElementById('incidentLocation').value = '';
        document.getElementById('incidentZone').value = '';
        document.getElementById('incidentType').value = '';
        document.getElementById('incidentPriority').value = '';
        document.getElementById('incidentStatus').value = 'Active';
        document.getElementById('incidentWaterLevel').value = '';
        document.getElementById('incidentDescription').value = '';
        openModal('incidentModal');
    }

    async function handleIncidentFormSubmit() {
        const location = document.getElementById('incidentLocation').value.trim();
        const zone = document.getElementById('incidentZone').value;
        const type = document.getElementById('incidentType').value;
        const priority = document.getElementById('incidentPriority').value;
        const status = document.getElementById('incidentStatus').value;
        const waterLevel = document.getElementById('incidentWaterLevel').value;
        const description = document.getElementById('incidentDescription').value.trim();

        if (!location || !zone || !type || !priority || !description) {
            showToast('Please fill in all required fields', 'error');
            return;
        }

        const submitBtn = document.getElementById('incidentFormSubmit');
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner"></span> Saving...';

        try {
            const incidentData = { location, zone, type, priority, status, description };
            if (waterLevel) incidentData.water_level = parseFloat(waterLevel);

            await api('/incidents', 'POST', incidentData);
            showToast('Incident reported successfully', 'success');
            closeModal('incidentModal');
            await loadAllData();
        } catch (error) {
            showToast('Failed to report incident: ' + error.message, 'error');
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Report Incident';
        }
    }

    // ===== WEATHER MANAGEMENT =====
    function initWeatherManagement() {
        const addBtn = document.getElementById('addWeatherBtn');
        if (addBtn) {
            addBtn.addEventListener('click', () => openAddWeatherModal());
        }

        const closeBtn = document.getElementById('weatherModalClose');
        const cancelBtn = document.getElementById('weatherFormCancel');
        const submitBtn = document.getElementById('weatherFormSubmit');

        if (closeBtn) closeBtn.addEventListener('click', () => closeModal('weatherModal'));
        if (cancelBtn) cancelBtn.addEventListener('click', () => closeModal('weatherModal'));
        if (submitBtn) submitBtn.addEventListener('click', handleWeatherFormSubmit);
    }

    function openAddWeatherModal() {
        document.getElementById('weatherModalTitle').textContent = 'Add Weather Observation';
        document.getElementById('weatherFormSubmit').textContent = 'Save Weather Data';
        document.getElementById('weatherId').value = '';
        document.getElementById('weatherZone').value = '';
        document.getElementById('weatherCondition').value = '';
        document.getElementById('weatherTemperature').value = '';
        document.getElementById('weatherHumidity').value = '';
        document.getElementById('weatherRainfall').value = '';
        document.getElementById('weatherWindSpeed').value = '';
        document.getElementById('weatherWindDirection').value = '';
        document.getElementById('weatherForecast').value = '';
        openModal('weatherModal');
    }

    async function handleWeatherFormSubmit() {
        const zone = document.getElementById('weatherZone').value;
        const condition = document.getElementById('weatherCondition').value;
        const temperature = document.getElementById('weatherTemperature').value;
        const humidity = document.getElementById('weatherHumidity').value;
        const rainfall = document.getElementById('weatherRainfall').value;
        const windSpeed = document.getElementById('weatherWindSpeed').value;
        const windDirection = document.getElementById('weatherWindDirection').value;
        const forecast = document.getElementById('weatherForecast').value;

        if (!zone || !condition) {
            showToast('Zone and condition are required', 'error');
            return;
        }

        const submitBtn = document.getElementById('weatherFormSubmit');
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner"></span> Saving...';

        try {
            const weatherData = { zone, weather_condition: condition };
            if (temperature) weatherData.temperature = parseFloat(temperature);
            if (humidity) weatherData.humidity = parseInt(humidity);
            if (rainfall) weatherData.rainfall = parseFloat(rainfall);
            if (windSpeed) weatherData.wind_speed = parseFloat(windSpeed);
            if (windDirection) weatherData.wind_direction = windDirection;
            if (forecast) weatherData.forecast_text = forecast;

            await api('/weather', 'POST', weatherData);
            showToast('Weather data saved successfully', 'success');
            closeModal('weatherModal');
            await loadAllData();
        } catch (error) {
            showToast('Failed to save weather data: ' + error.message, 'error');
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Save Weather Data';
        }
    }

    // ===== ALERT MANAGEMENT =====
    function initAlertManagement() {
        const addBtn = document.getElementById('addAlertBtn');
        if (addBtn) {
            addBtn.addEventListener('click', () => openAddAlertModal());
        }

        const alertsTableBody = document.getElementById('alertsTableBody');
        if (alertsTableBody) {
            alertsTableBody.addEventListener('click', (e) => {
                const viewBtn = e.target.closest('.view-alert-btn');
                if (viewBtn) {
                    const alertId = viewBtn.dataset.alertId;
                    if (alertId) viewAlert(alertId);
                    return;
                }
            });
        }

        const closeBtn = document.getElementById('alertModalClose');
        const cancelBtn = document.getElementById('alertFormCancel');
        const submitBtn = document.getElementById('alertFormSubmit');

        if (closeBtn) closeBtn.addEventListener('click', () => closeModal('alertModal'));
        if (cancelBtn) cancelBtn.addEventListener('click', () => closeModal('alertModal'));
        if (submitBtn) submitBtn.addEventListener('click', handleAlertFormSubmit);
    }

    function openAddAlertModal() {
        document.getElementById('alertModalTitle').textContent = 'Create New Alert';
        document.getElementById('alertFormSubmit').textContent = 'Create Alert';
        document.getElementById('alertId').value = '';
        document.getElementById('alertTitle').value = '';
        document.getElementById('alertType').value = '';
        document.getElementById('alertZone').value = '';
        document.getElementById('alertStatus').value = 'Active';
        document.getElementById('alertMessage').value = '';
        openModal('alertModal');
    }

    async function handleAlertFormSubmit() {
        const title = document.getElementById('alertTitle').value.trim();
        const type = document.getElementById('alertType').value;
        const zone = document.getElementById('alertZone').value;
        const status = document.getElementById('alertStatus').value;
        const message = document.getElementById('alertMessage').value.trim();

        if (!title || !type || !zone || !message) {
            showToast('Please fill in all required fields', 'error');
            return;
        }

        const submitBtn = document.getElementById('alertFormSubmit');
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner"></span> Creating...';

        try {
            await api('/alerts', 'POST', { title, type, zone, status, message });
            showToast('Alert created successfully', 'success');
            closeModal('alertModal');
            await loadAllData();
        } catch (error) {
            showToast('Failed to create alert: ' + error.message, 'error');
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Create Alert';
        }
    }

    function viewAlert(alertId) {
        const alert = state.data.alerts.find(a => (a.alert_id || a.id).toString() === alertId.toString());
        if (!alert) {
            showToast('Alert not found', 'error');
            return;
        }

        document.getElementById('alertModalTitle').textContent = 'Alert Details';
        document.getElementById('alertFormSubmit').style.display = 'none';
        document.getElementById('alertId').value = alert.alert_id || alert.id;
        document.getElementById('alertTitle').value = alert.title;
        document.getElementById('alertType').value = alert.type;
        document.getElementById('alertZone').value = alert.zone;
        document.getElementById('alertStatus').value = alert.status;
        document.getElementById('alertMessage').value = alert.message;

        const formFields = ['alertTitle', 'alertType', 'alertZone', 'alertStatus', 'alertMessage'];
        formFields.forEach(fieldId => {
            const field = document.getElementById(fieldId);
            field.disabled = true;
        });

        openModal('alertModal');

        const closeBtn = document.getElementById('alertModalClose');
        const cancelBtn = document.getElementById('alertFormCancel');
        
        const reenableFields = () => {
            formFields.forEach(fieldId => {
                const field = document.getElementById(fieldId);
                field.disabled = false;
            });
            document.getElementById('alertFormSubmit').style.display = '';
        };

        if (closeBtn) closeBtn.addEventListener('click', reenableFields, { once: true });
        if (cancelBtn) cancelBtn.addEventListener('click', reenableFields, { once: true });
    }

    // ===== EVACUATION CENTER MANAGEMENT =====
    function initEvacuationManagement() {
        const addBtn = document.getElementById('addEvacuationBtn');
        if (addBtn) {
            addBtn.addEventListener('click', () => openAddEvacuationModal());
        }

        const closeBtn = document.getElementById('evacuationModalClose');
        const cancelBtn = document.getElementById('evacuationFormCancel');
        const submitBtn = document.getElementById('evacuationFormSubmit');

        if (closeBtn) closeBtn.addEventListener('click', () => closeModal('evacuationModal'));
        if (cancelBtn) cancelBtn.addEventListener('click', () => closeModal('evacuationModal'));
        if (submitBtn) submitBtn.addEventListener('click', handleEvacuationFormSubmit);
    }

    function openAddEvacuationModal() {
        document.getElementById('evacuationModalTitle').textContent = 'Add Evacuation Center';
        document.getElementById('evacuationFormSubmit').textContent = 'Save Center';
        document.getElementById('evacuationId').value = '';
        document.getElementById('evacuationName').value = '';
        document.getElementById('evacuationZone').value = '';
        document.getElementById('evacuationAddress').value = '';
        document.getElementById('evacuationCapacity').value = '';
        document.getElementById('evacuationOccupancy').value = '0';
        document.getElementById('evacuationStatus').value = 'Active';
        document.getElementById('evacuationContact').value = '';
        document.getElementById('evacuationPhone').value = '';
        openModal('evacuationModal');
    }

    async function handleEvacuationFormSubmit() {
        const name = document.getElementById('evacuationName').value.trim();
        const zone = document.getElementById('evacuationZone').value;
        const address = document.getElementById('evacuationAddress').value.trim();
        const capacity = document.getElementById('evacuationCapacity').value;
        const occupancy = document.getElementById('evacuationOccupancy').value;
        const status = document.getElementById('evacuationStatus').value;
        const contact = document.getElementById('evacuationContact').value.trim();
        const phone = document.getElementById('evacuationPhone').value.trim();

        if (!name || !zone || !capacity) {
            showToast('Name, zone, and capacity are required', 'error');
            return;
        }

        const submitBtn = document.getElementById('evacuationFormSubmit');
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner"></span> Saving...';

        try {
            await api('/evacuation-centers', 'POST', {
                name, zone, address,
                max_capacity: parseInt(capacity),
                current_occupancy: parseInt(occupancy) || 0,
                status, contact_person: contact, phone
            });
            showToast('Evacuation center added successfully', 'success');
            closeModal('evacuationModal');
            // Refresh all data to display the newly added center
            await loadAllData();
        } catch (error) {
            showToast('Failed to save evacuation center: ' + error.message, 'error');
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Save Center';
        }
    }

    // ===== RESCUE TEAM MANAGEMENT =====
    function initRescueManagement() {
        const addBtn = document.getElementById('addRescueBtn');
        if (addBtn) {
            addBtn.addEventListener('click', () => openAddRescueModal());
        }

        const closeBtn = document.getElementById('rescueModalClose');
        const cancelBtn = document.getElementById('rescueFormCancel');
        const submitBtn = document.getElementById('rescueFormSubmit');

        if (closeBtn) closeBtn.addEventListener('click', () => closeModal('rescueModal'));
        if (cancelBtn) cancelBtn.addEventListener('click', () => closeModal('rescueModal'));
        if (submitBtn) submitBtn.addEventListener('click', handleRescueFormSubmit);
    }

    function openAddRescueModal() {
        document.getElementById('rescueModalTitle').textContent = 'Add Rescue Team';
        document.getElementById('rescueFormSubmit').textContent = 'Save Team';
        document.getElementById('rescueId').value = '';
        document.getElementById('rescueTeamName').value = '';
        document.getElementById('rescueTeamZone').value = '';
        document.getElementById('rescueTeamMembers').value = '';
        document.getElementById('rescueTeamStatus').value = 'Available';
        document.getElementById('rescueTeamDeployment').value = '';
        document.getElementById('rescueTeamEquipment').value = '';
        openModal('rescueModal');
    }

    async function handleRescueFormSubmit() {
        const name = document.getElementById('rescueTeamName').value.trim();
        const zone = document.getElementById('rescueTeamZone').value;
        const members = document.getElementById('rescueTeamMembers').value;
        const status = document.getElementById('rescueTeamStatus').value;
        const deployment = document.getElementById('rescueTeamDeployment').value.trim();
        const equipment = document.getElementById('rescueTeamEquipment').value.trim();

        if (!name || !zone || !members) {
            showToast('Name, zone, and member count are required', 'error');
            return;
        }

        const submitBtn = document.getElementById('rescueFormSubmit');
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner"></span> Saving...';

        try {
            await api('/rescue-teams', 'POST', {
                team_name: name,
                zone,
                members_count: parseInt(members),
                status,
                current_deployment: deployment || 'N/A',
                equipment: equipment || null
            });
            showToast('Rescue team added successfully', 'success');
            closeModal('rescueModal');
            await loadAllData();
        } catch (error) {
            showToast('Failed to save rescue team: ' + error.message, 'error');
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Save Team';
        }
    }

    // ===== REPORT DOWNLOAD FUNCTIONS =====
    function initReportYearDropdown() {
        const yearSelect = document.getElementById('reportYear');
        if (!yearSelect) return;

        yearSelect.innerHTML = '';
        
        const currentYear = new Date().getFullYear();
        for (let year = currentYear; year >= currentYear - 4; year--) {
            const option = document.createElement('option');
            option.value = year;
            option.textContent = year;
            yearSelect.appendChild(option);
        }
        
        const monthSelect = document.getElementById('reportMonth');
        if (monthSelect) {
            monthSelect.value = new Date().getMonth() + 1;
        }
    }

    function downloadReport(endpoint, params = {}) {
        const token = localStorage.getItem('token');
        if (!token) {
            window.location.href = '/login.html';
            return;
        }

        let url = `/api${endpoint}`;
        if (Object.keys(params).length > 0) {
            const queryString = new URLSearchParams(params).toString();
            url += `?${queryString}`;
        }

        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('target', '_blank');
        
        fetch(url, {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/pdf'
            }
        })
        .then(response => {
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }
            return response.blob();
        })
        .then(blob => {
            const blobUrl = window.URL.createObjectURL(blob);
            link.href = blobUrl;
            document.body.appendChild(link);
            link.click();
            
            setTimeout(() => {
                document.body.removeChild(link);
                window.URL.revokeObjectURL(blobUrl);
            }, 100);
            
            showToast('Report downloaded successfully!', 'success');
        })
        .catch(error => {
            console.error('Error downloading report:', error);
            showToast('Error downloading report: ' + error.message, 'error');
        });
    }

    window.downloadMonthlyReport = function() {
        const month = document.getElementById('reportMonth')?.value || new Date().getMonth() + 1;
        const year = document.getElementById('reportYear')?.value || new Date().getFullYear();
        
        showToast(`Generating Monthly Report for ${getMonthName(month)} ${year}...`, 'info');
        downloadReport('/reports/monthly', { month, year });
    };

    window.downloadCriticalReport = function() {
        showToast('Generating Critical Incidents Report...', 'info');
        downloadReport('/reports/critical');
    };

    window.downloadHighReport = function() {
        showToast('Generating High Priority Report...', 'info');
        downloadReport('/reports/high');
    };

    window.downloadLowReport = function() {
        showToast('Generating Low Priority Report...', 'info');
        downloadReport('/reports/low');
    };

    function getMonthName(monthNum) {
        const months = ['', 'January', 'February', 'March', 'April', 'May', 'June',
                       'July', 'August', 'September', 'October', 'November', 'December'];
        return months[monthNum];
    }

    // ===== DISPLAY USER INFO =====
    function displayUserInfo() {
        if (!state.currentUser) return;

        const user = state.currentUser;
        const usernameEl = document.getElementById('usernameDisplay');
        const roleEl = document.getElementById('roleDisplay');

        if (usernameEl) usernameEl.textContent = user.username;
        if (roleEl) roleEl.textContent = user.role;
    }

    // ===== INITIALIZE =====
    async function init() {
        const token = localStorage.getItem('token');
        const userData = localStorage.getItem('user');

        if (!token || !userData) {
            window.location.href = '/login.html';
            return;
        }

        state.token = token;
        state.currentUser = JSON.parse(userData);

        console.log('=================================');
        console.log('🚀 Dashboard Initialization');
        console.log('=================================');
        console.log('👤 User:', state.currentUser.username);
        console.log('🏷️ Role:', state.currentUser.role);
        console.log('=================================');

        displayUserInfo();
        setupNavigation();
        initReportYearDropdown();

        initUserManagement();
        initIncidentManagement();
        initWeatherManagement();
        initAlertManagement();
        initEvacuationManagement();
        initRescueManagement();

        await loadAllData();

        console.log('✅ Dashboard fully initialized');
    }

    // ===== START =====
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();