// 智能灯光控制系统 - JavaScript逻辑
// 针对树莓派5优化，减少DOM操作和复杂计算

// 全局状态管理
const AppState = {
    // 灯光数据
    lights: [
        { id: 1, name: '客厅主灯', location: '客厅', isOn: true, brightness: 80, color: '#ffffff' },
        { id: 2, name: '卧室灯', location: '卧室', isOn: false, brightness: 60, color: '#fef3c7' },
        { id: 3, name: '厨房灯', location: '厨房', isOn: true, brightness: 100, color: '#ffffff' },
        { id: 4, name: '卫生间灯', location: '卫生间', isOn: false, brightness: 70, color: '#ffffff' },
        { id: 5, name: '阳台灯', location: '阳台', isOn: true, brightness: 50, color: '#dbeafe' }
    ],
    
    // 系统状态
    powerSaveMode: false,
    totalPower: 0,
    runtime: 0,
    errorStatus: '正常',
    
    // 认证状态
    isAuthenticated: false,
    authAttempts: 0,
    maxAttempts: 5,
    
    // 设备绑定
    boundDevices: [
        { id: 1, name: 'iPhone 15', type: 'bluetooth', connected: true, lastActive: '2024-01-15 14:30' },
        { id: 2, name: 'iPad Pro', type: 'wifi', connected: false, lastActive: '2024-01-14 20:15' }
    ],
    
    // 规则历史
    ruleHistory: [
        { id: 1, date: '2024-01-15', action: '更新', description: '根据用户习惯调整客厅灯光亮度', status: '生效' },
        { id: 2, date: '2024-01-14', action: '创建', description: '添加夜间模式规则', status: '生效' },
        { id: 3, date: '2024-01-13', action: '修改', description: '优化节能模式参数', status: '生效' }
    ],
    
    // 传感器数据
    sensorData: {
        temperature: [22, 23, 21, 24, 22, 23, 25],
        humidity: [45, 47, 43, 46, 44, 48, 45],
        light: [300, 280, 320, 290, 310, 295, 305],
        motion: [1, 0, 1, 1, 0, 1, 0]
    },
    
    // 能耗数据
    energyData: {
        daily: 2.5,
        weekly: 17.8,
        monthly: 75.2,
        yearly: 890.5
    }
};

// 工具函数
const Utils = {
    // 保存到本地存储
    saveToStorage(key, data) {
        try {
            localStorage.setItem(key, JSON.stringify(data));
        } catch (e) {
            console.warn('无法保存到本地存储:', e);
        }
    },
    
    // 从本地存储读取
    loadFromStorage(key, defaultValue = null) {
        try {
            const data = localStorage.getItem(key);
            return data ? JSON.parse(data) : defaultValue;
        } catch (e) {
            console.warn('无法从本地存储读取:', e);
            return defaultValue;
        }
    },
    
    // 格式化时间
    formatTime(timestamp) {
        return new Date(timestamp).toLocaleString('zh-CN');
    },
    
    // 计算功耗
    calculatePower(lights) {
        return lights.reduce((total, light) => {
            if (light.isOn) {
                return total + (light.brightness * 0.1); // 假设每10%亮度消耗0.1W
            }
            return total;
        }, 0);
    },
    
    // 语音播报
    speak(text) {
        if ('speechSynthesis' in window) {
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.lang = 'zh-CN';
            utterance.rate = 0.8;
            speechSynthesis.speak(utterance);
        }
    }
};

// 页面导航管理
const Navigation = {
    currentPage: 'light-status',
    
    init() {
        // 绑定导航按钮事件
        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const page = e.target.dataset.page;
                this.showPage(page);
            });
        });
        
        // 绑定标签页事件
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const tab = e.target.dataset.tab;
                this.showTab(tab);
            });
        });
    },
    
    showPage(pageId) {
        // 隐藏所有页面
        document.querySelectorAll('.page-content').forEach(page => {
            page.classList.remove('active');
        });
        
        // 移除所有导航按钮的active状态
        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        
        // 显示目标页面
        const targetPage = document.getElementById(pageId);
        if (targetPage) {
            targetPage.classList.add('active');
        }
        
        // 激活对应的导航按钮
        const targetBtn = document.querySelector(`[data-page="${pageId}"]`);
        if (targetBtn) {
            targetBtn.classList.add('active');
        }
        
        this.currentPage = pageId;
        
        // 页面特定的初始化
        this.initPage(pageId);
    },
    
    showTab(tabId) {
        // 隐藏所有标签页
        document.querySelectorAll('.tab-panel').forEach(panel => {
            panel.classList.remove('active');
        });
        
        // 移除所有标签按钮的active状态
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        
        // 显示目标标签页
        const targetPanel = document.getElementById(`${tabId}-tab`);
        if (targetPanel) {
            targetPanel.classList.add('active');
        }
        
        // 激活对应的标签按钮
        const targetBtn = document.querySelector(`[data-tab="${tabId}"]`);
        if (targetBtn) {
            targetBtn.classList.add('active');
        }
    },
    
    initPage(pageId) {
        switch (pageId) {
            case 'light-status':
                LightControl.renderLights();
                LightControl.updateStatus();
                break;
            case 'history-data':
                if (AppState.isAuthenticated) {
                    HistoryData.renderData();
                }
                break;
            case 'renew-rules':
                RulesManager.renderCurrentRule();
                break;
            case 'mobile-link':
                MobileLink.renderDevices();
                break;
            case 'settings':
                Settings.loadSettings();
                break;
        }
    }
};

// 灯光控制模块
const LightControl = {
    renderLights() {
        const container = document.getElementById('lights-grid');
        if (!container) return;
        
        container.innerHTML = AppState.lights.map(light => `
            <div class="light-card">
                <div class="light-header">
                    <span class="light-name">${light.name}</span>
                    <span class="light-status ${light.isOn ? 'on' : 'off'}">
                        ${light.isOn ? '开启' : '关闭'}
                    </span>
                </div>
                <div class="light-controls">
                    <div class="toggle-control">
                        <label>开关:</label>
                        <div class="toggle-switch ${light.isOn ? 'active' : ''}" 
                             onclick="LightControl.toggleLight(${light.id})"></div>
                    </div>
                    <div class="brightness-control">
                        <label>亮度:</label>
                        <input type="range" class="brightness-slider" 
                               min="0" max="100" value="${light.brightness}"
                               oninput="LightControl.setBrightness(${light.id}, this.value)">
                        <span class="brightness-value">${light.brightness}%</span>
                    </div>
                </div>
            </div>
        `).join('');
    },
    
    toggleLight(lightId) {
        const light = AppState.lights.find(l => l.id === lightId);
        if (light) {
            light.isOn = !light.isOn;
            this.renderLights();
            this.updateStatus();
            
            // 语音反馈
            const status = light.isOn ? '已开启' : '已关闭';
            Utils.speak(`${light.name}${status}`);
        }
    },
    
    setBrightness(lightId, brightness) {
        const light = AppState.lights.find(l => l.id === lightId);
        if (light) {
            light.brightness = parseInt(brightness);
            light.isOn = brightness > 0;
            this.renderLights();
            this.updateStatus();
        }
    },
    
    updateStatus() {
        // 更新总功耗
        const totalPower = Utils.calculatePower(AppState.lights);
        document.getElementById('total-power').textContent = `${totalPower.toFixed(1)}W`;
        
        // 更新运行时长（模拟）
        const runtime = Math.floor(Date.now() / 3600000) % 24;
        document.getElementById('runtime').textContent = `${runtime}小时`;
        
        // 更新异常状态
        const hasError = AppState.lights.some(light => light.brightness > 0 && !light.isOn);
        document.getElementById('error-status').textContent = hasError ? '异常' : '正常';
        document.getElementById('error-status').style.color = hasError ? 'var(--error-color)' : 'var(--success-color)';
        
        AppState.totalPower = totalPower;
    },
    
    // 全局控制函数
    togglePowerSave() {
        AppState.powerSaveMode = !AppState.powerSaveMode;
        
        if (AppState.powerSaveMode) {
            AppState.lights.forEach(light => {
                if (light.isOn) {
                    light.brightness = Math.max(10, Math.floor(light.brightness * 0.7));
                }
            });
            Utils.speak('已开启省电模式');
        } else {
            AppState.lights.forEach(light => {
                if (light.isOn) {
                    light.brightness = Math.min(100, Math.floor(light.brightness / 0.7));
                }
            });
            Utils.speak('已关闭省电模式');
        }
        
        this.renderLights();
        this.updateStatus();
        
        // 更新按钮状态
        const btn = document.querySelector('.power-save');
        btn.classList.toggle('active', AppState.powerSaveMode);
    },
    
    turnOffAllLights() {
        AppState.lights.forEach(light => {
            light.isOn = false;
            light.brightness = 0;
        });
        this.renderLights();
        this.updateStatus();
        Utils.speak('所有灯光已关闭');
    },
    
    turnOnAllLights() {
        AppState.lights.forEach(light => {
            light.isOn = true;
            light.brightness = light.brightness || 80;
        });
        this.renderLights();
        this.updateStatus();
        Utils.speak('所有灯光已开启');
    }
};

// 历史数据模块
const HistoryData = {
    authenticate() {
        const password = document.getElementById('password-input').value;
        const correctPassword = 'admin123'; // 默认密码
        
        if (password === correctPassword) {
            AppState.isAuthenticated = true;
            AppState.authAttempts = 0;
            
            document.getElementById('auth-section').classList.add('hidden');
            document.getElementById('data-section').classList.remove('hidden');
            
            this.renderData();
            Utils.speak('身份验证成功');
        } else {
            AppState.authAttempts++;
            const remaining = AppState.maxAttempts - AppState.authAttempts;
            
            if (remaining <= 0) {
                document.getElementById('auth-error').textContent = '尝试次数过多，请稍后再试';
                document.getElementById('password-input').disabled = true;
                setTimeout(() => {
                    AppState.authAttempts = 0;
                    document.getElementById('password-input').disabled = false;
                    document.getElementById('auth-error').textContent = '';
                }, 30000); // 30秒后重置
            } else {
                document.getElementById('auth-error').textContent = '密码错误';
                document.getElementById('attempts-left').textContent = `剩余尝试次数: ${remaining}`;
            }
        }
    },
    
    renderData() {
        this.renderRules();
        this.renderSensorChart();
        this.renderEnergyStats();
    },
    
    renderRules() {
        const container = document.getElementById('rules-timeline');
        if (!container) return;
        
        container.innerHTML = AppState.ruleHistory.map(rule => `
            <div class="rule-item">
                <h5>${rule.action} - ${rule.date}</h5>
                <p>${rule.description}</p>
                <p>状态: ${rule.status}</p>
            </div>
        `).join('');
    },
    
    renderSensorChart() {
        const canvas = document.getElementById('sensor-chart');
        if (!canvas) return;
        
        const ctx = canvas.getContext('2d');
        const data = AppState.sensorData.temperature;
        const width = canvas.width;
        const height = canvas.height;
        
        // 清空画布
        ctx.clearRect(0, 0, width, height);
        
        // 绘制简单的折线图
        ctx.strokeStyle = '#2563eb';
        ctx.lineWidth = 2;
        ctx.beginPath();
        
        const stepX = width / (data.length - 1);
        const maxValue = Math.max(...data);
        const minValue = Math.min(...data);
        const range = maxValue - minValue || 1;
        
        data.forEach((value, index) => {
            const x = index * stepX;
            const y = height - ((value - minValue) / range) * height;
            
            if (index === 0) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
        });
        
        ctx.stroke();
        
        // 添加标签
        ctx.fillStyle = '#64748b';
        ctx.font = '12px Arial';
        ctx.fillText('温度趋势 (°C)', 10, 20);
    },
    
    renderEnergyStats() {
        const container = document.getElementById('energy-stats');
        if (!container) return;
        
        container.innerHTML = `
            <div class="stat-card">
                <h5>日耗电量</h5>
                <div class="stat-value">${AppState.energyData.daily} kWh</div>
            </div>
            <div class="stat-card">
                <h5>周耗电量</h5>
                <div class="stat-value">${AppState.energyData.weekly} kWh</div>
            </div>
            <div class="stat-card">
                <h5>月耗电量</h5>
                <div class="stat-value">${AppState.energyData.monthly} kWh</div>
            </div>
            <div class="stat-card">
                <h5>年耗电量</h5>
                <div class="stat-value">${AppState.energyData.yearly} kWh</div>
            </div>
        `;
    },
    
    exportData(format) {
        let data, filename, mimeType;
        
        if (format === 'csv') {
            data = this.generateCSV();
            filename = 'lighting_data.csv';
            mimeType = 'text/csv';
        } else if (format === 'pdf') {
            // 简单的PDF导出（实际项目中应使用专业库）
            data = this.generatePDF();
            filename = 'lighting_data.pdf';
            mimeType = 'application/pdf';
        }
        
        const blob = new Blob([data], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
        
        Utils.speak(`数据已导出为${format.toUpperCase()}格式`);
    },
    
    generateCSV() {
        const headers = ['日期', '规则变更', '描述', '状态'];
        const rows = AppState.ruleHistory.map(rule => [
            rule.date,
            rule.action,
            rule.description,
            rule.status
        ]);
        
        return [headers, ...rows].map(row => row.join(',')).join('\n');
    },
    
    generatePDF() {
        // 简单的PDF内容（实际项目中应使用专业PDF库）
        return `PDF内容\n\n规则历史:\n${AppState.ruleHistory.map(rule => 
            `${rule.date} - ${rule.action}: ${rule.description}`
        ).join('\n')}`;
    }
};

// 规则管理模块
const RulesManager = {
    renderCurrentRule() {
        const container = document.getElementById('current-rule');
        if (!container) return;
        
        container.innerHTML = `
            <div class="rule-content">
                <p>默认规则：根据时间自动调节灯光亮度</p>
                <p>最后更新：${Utils.formatTime(Date.now())}</p>
                <div class="rule-status active">生效中</div>
            </div>
        `;
    },
    
    async startRuleRenewal() {
        const process = document.getElementById('thinking-process');
        const confirmation = document.getElementById('rule-confirmation');
        
        // 显示思考过程
        process.classList.remove('hidden');
        
        // 模拟AI思考过程
        for (let step = 1; step <= 5; step++) {
            const stepElement = document.querySelector(`[data-step="${step}"]`);
            stepElement.classList.add('active');
            
            // 等待一段时间模拟思考
            await new Promise(resolve => setTimeout(resolve, 1000));
        }
        
        // 隐藏思考过程，显示确认
        setTimeout(() => {
            process.classList.add('hidden');
            confirmation.classList.remove('hidden');
        }, 500);
        
        Utils.speak('规则更新完成，请确认是否应用新规则');
    },
    
    confirmRule(accept) {
        const confirmation = document.getElementById('rule-confirmation');
        confirmation.classList.add('hidden');
        
        if (accept) {
            // 更新规则
            AppState.ruleHistory.unshift({
                id: Date.now(),
                date: new Date().toISOString().split('T')[0],
                action: '更新',
                description: '根据环境光线和用户习惯智能调节',
                status: '生效'
            });
            
            this.renderCurrentRule();
            Utils.speak('新规则已应用');
        } else {
            Utils.speak('规则更新已取消');
        }
    }
};

// 移动连接模块
const MobileLink = {
    renderDevices() {
        const container = document.getElementById('devices-list');
        if (!container) return;
        
        container.innerHTML = AppState.boundDevices.map(device => `
            <div class="device-item">
                <div class="device-info">
                    <h5>${device.name}</h5>
                    <p>连接方式: ${device.type === 'bluetooth' ? '蓝牙' : 'Wi-Fi'}</p>
                    <p>最后活跃: ${device.lastActive}</p>
                </div>
                <div class="device-actions">
                    <span class="device-status ${device.connected ? 'connected' : 'disconnected'}">
                        ${device.connected ? '已连接' : '已断开'}
                    </span>
                    <button onclick="MobileLink.removeDevice(${device.id})" 
                            class="remove-btn" style="margin-left: 10px; padding: 0.25rem 0.5rem; background: var(--error-color); color: white; border: none; border-radius: 4px; cursor: pointer;">
                        移除
                    </button>
                </div>
            </div>
        `).join('');
    },
    
    showBindModal(type) {
        const modal = document.getElementById('bind-modal');
        const title = document.getElementById('modal-title');
        const body = document.getElementById('modal-body');
        
        modal.classList.remove('hidden');
        
        switch (type) {
            case 'bluetooth':
                title.textContent = '蓝牙配对';
                body.innerHTML = `
                    <p>请确保设备蓝牙已开启，然后点击配对按钮</p>
                    <button onclick="MobileLink.pairDevice('bluetooth')" 
                            style="background: var(--primary-color); color: white; border: none; padding: 0.75rem 1.5rem; border-radius: var(--border-radius); cursor: pointer;">
                        开始配对
                    </button>
                `;
                break;
            case 'qr':
                title.textContent = '二维码扫描';
                body.innerHTML = `
                    <p>请使用移动设备扫描下方二维码</p>
                    <div style="text-align: center; margin: 1rem 0;">
                        <div style="width: 200px; height: 200px; background: #f0f0f0; border: 2px dashed #ccc; display: inline-flex; align-items: center; justify-content: center;">
                            二维码
                        </div>
                    </div>
                `;
                break;
            case 'manual':
                title.textContent = '手动输入';
                body.innerHTML = `
                    <p>请输入设备码</p>
                    <input type="text" id="device-code" placeholder="设备码" 
                           style="width: 100%; padding: 0.75rem; border: 1px solid var(--border-color); border-radius: var(--border-radius); margin-bottom: 1rem;">
                    <button onclick="MobileLink.pairDevice('manual')" 
                            style="background: var(--primary-color); color: white; border: none; padding: 0.75rem 1.5rem; border-radius: var(--border-radius); cursor: pointer;">
                        连接设备
                    </button>
                `;
                break;
        }
    },
    
    closeBindModal() {
        document.getElementById('bind-modal').classList.add('hidden');
    },
    
    pairDevice(type) {
        if (AppState.boundDevices.length >= 2) {
            alert('最多只能绑定2台设备');
            return;
        }
        
        const newDevice = {
            id: Date.now(),
            name: `设备${AppState.boundDevices.length + 1}`,
            type: type,
            connected: true,
            lastActive: Utils.formatTime(Date.now())
        };
        
        AppState.boundDevices.push(newDevice);
        this.renderDevices();
        this.closeBindModal();
        
        Utils.speak('设备绑定成功');
    },
    
    removeDevice(deviceId) {
        AppState.boundDevices = AppState.boundDevices.filter(device => device.id !== deviceId);
        this.renderDevices();
        Utils.speak('设备已移除');
    }
};

// 设置模块
const Settings = {
    loadSettings() {
        const settings = Utils.loadFromStorage('appSettings', {
            voiceEnabled: true,
            voiceRules: true,
            voiceStatus: true,
            voiceAlerts: true,
            voiceVolume: 50,
            voiceSpeed: 'normal',
            username: '用户',
            password: '',
            twoFactor: false,
            theme: 'light',
            notifications: true,
            autoBackup: true
        });
        
        // 应用设置到界面
        document.getElementById('voice-enabled').checked = settings.voiceEnabled;
        document.getElementById('voice-rules').checked = settings.voiceRules;
        document.getElementById('voice-status').checked = settings.voiceStatus;
        document.getElementById('voice-alerts').checked = settings.voiceAlerts;
        document.getElementById('voice-volume').value = settings.voiceVolume;
        document.getElementById('voice-speed').value = settings.voiceSpeed;
        document.getElementById('username').value = settings.username;
        document.getElementById('two-factor').checked = settings.twoFactor;
        document.getElementById('theme').value = settings.theme;
        document.getElementById('notifications').checked = settings.notifications;
        document.getElementById('auto-backup').checked = settings.autoBackup;
        
        // 更新显示值
        document.getElementById('volume-value').textContent = settings.voiceVolume;
        document.getElementById('speed-value').textContent = this.getSpeedText(settings.voiceSpeed);
        
        // 应用主题
        this.applyTheme(settings.theme);
    },
    
    saveSettings() {
        const settings = {
            voiceEnabled: document.getElementById('voice-enabled').checked,
            voiceRules: document.getElementById('voice-rules').checked,
            voiceStatus: document.getElementById('voice-status').checked,
            voiceAlerts: document.getElementById('voice-alerts').checked,
            voiceVolume: parseInt(document.getElementById('voice-volume').value),
            voiceSpeed: document.getElementById('voice-speed').value,
            username: document.getElementById('username').value,
            password: document.getElementById('password').value,
            twoFactor: document.getElementById('two-factor').checked,
            theme: document.getElementById('theme').value,
            notifications: document.getElementById('notifications').checked,
            autoBackup: document.getElementById('auto-backup').checked
        };
        
        Utils.saveToStorage('appSettings', settings);
        this.applyTheme(settings.theme);
        
        Utils.speak('设置已保存');
        
        // 清空密码输入框
        document.getElementById('password').value = '';
    },
    
    resetSettings() {
        if (confirm('确定要恢复默认设置吗？')) {
            localStorage.removeItem('appSettings');
            this.loadSettings();
            Utils.speak('设置已恢复默认');
        }
    },
    
    updateVolume(value) {
        document.getElementById('volume-value').textContent = value;
    },
    
    updateSpeed(value) {
        document.getElementById('speed-value').textContent = this.getSpeedText(value);
    },
    
    getSpeedText(speed) {
        const speedMap = {
            'slow': '慢速',
            'normal': '正常',
            'fast': '快速'
        };
        return speedMap[speed] || '正常';
    },
    
    changeTheme(theme) {
        this.applyTheme(theme);
    },
    
    applyTheme(theme) {
        if (theme === 'auto') {
            theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        }
        
        document.documentElement.setAttribute('data-theme', theme);
    }
};

// 全局函数（供HTML调用）
window.showMainApp = function() {
    document.getElementById('welcome-page').classList.remove('active');
    document.getElementById('main-app').classList.add('active');
    Navigation.init();
};

window.togglePowerSave = LightControl.togglePowerSave;
window.turnOffAllLights = LightControl.turnOffAllLights;
window.turnOnAllLights = LightControl.turnOnAllLights;

window.authenticate = HistoryData.authenticate;
window.exportData = HistoryData.exportData;

window.startRuleRenewal = RulesManager.startRuleRenewal;
window.confirmRule = RulesManager.confirmRule;

window.showBindModal = MobileLink.showBindModal;
window.closeBindModal = MobileLink.closeBindModal;

window.updateVolume = Settings.updateVolume;
window.updateSpeed = Settings.updateSpeed;
window.changeTheme = Settings.changeTheme;
window.saveSettings = Settings.saveSettings;
window.resetSettings = Settings.resetSettings;

// 应用初始化
document.addEventListener('DOMContentLoaded', function() {
    // 加载保存的设置
    Settings.loadSettings();
    
    // 初始化导航
    Navigation.init();
    
    // 定期更新状态
    setInterval(() => {
        if (Navigation.currentPage === 'light-status') {
            LightControl.updateStatus();
        }
    }, 5000);
    
    console.log('智能灯光控制系统已启动');
});
