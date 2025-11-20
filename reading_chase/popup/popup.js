// Popup JavaScript functionality for Reading Time Extension

document.addEventListener('DOMContentLoaded', async function() {
    console.log('Reading Time Popup loaded');

    // Initialize popup
    await initializePopup();

    // Set up event listeners
    setupEventListeners();
});

async function initializePopup() {
    try {
        // Load current page stats
        await loadCurrentPageStats();

        // Load stored reading data
        await loadReadingStats();

        // Update charts
        updateWeeklyChart();

        // Update progress bars
        updateDailyProgress();

    } catch (error) {
        console.error('Error initializing popup:', error);
        showErrorState();
    }
}

async function loadCurrentPageStats() {
    try {
        // Get current active tab
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

        if (!tab) {
            updateCurrentPageStats(null);
            return;
        }

        // Check if it's a supported page
        const supportedDomains = [
            'developer.chrome.com',
            'developer.mozilla.org',
            'docs.microsoft.com',
            'stackoverflow.com'
        ];

        const url = new URL(tab.url);
        const isSupported = supportedDomains.some(domain => url.hostname.includes(domain));

        if (!isSupported) {
            updateCurrentPageStats({
                words: 0,
                readingTime: 0,
                progress: 0,
                supported: false
            });
            return;
        }

        // Execute content script to get page stats
        try {
            const results = await chrome.scripting.executeScript({
                target: { tabId: tab.id },
                function: getPageReadingStats
            });

            const stats = results[0]?.result;
            updateCurrentPageStats(stats);
        } catch (scriptError) {
            console.error('Error executing content script:', scriptError);
            updateCurrentPageStats({
                words: 0,
                readingTime: 0,
                progress: 0,
                supported: true,
                error: true
            });
        }

    } catch (error) {
        console.error('Error loading current page stats:', error);
        updateCurrentPageStats(null);
    }
}

// Function to be injected into the page
function getPageReadingStats() {
    try {
        // Get article content
        const article = document.querySelector('article') ||
                       document.querySelector('main') ||
                       document.querySelector('.content') ||
                       document.body;

        if (!article) {
            return { words: 0, readingTime: 0, progress: 0 };
        }

        // Calculate word count
        const text = article.textContent || article.innerText || '';
        const wordMatchRegExp = /[^\s]+/g;
        const words = text.match(wordMatchRegExp) || [];
        const wordCount = words.length;

        // Calculate reading time (200 words per minute)
        const readingTime = Math.max(1, Math.round(wordCount / 200));

        // Calculate reading progress (simple scroll-based)
        const scrollPercent = Math.round(
            (window.scrollY / (document.documentElement.scrollHeight - window.innerHeight)) * 100
        ) || 0;

        return {
            words: wordCount,
            readingTime: readingTime,
            progress: Math.min(100, Math.max(0, scrollPercent)),
            supported: true
        };
    } catch (error) {
        console.error('Error getting page stats:', error);
        return { words: 0, readingTime: 0, progress: 0, error: true };
    }
}

function updateCurrentPageStats(stats) {
    const wordsElement = document.getElementById('current-words');
    const timeElement = document.getElementById('current-reading-time');
    const progressElement = document.getElementById('current-progress');

    if (!stats || stats.error) {
        wordsElement.textContent = '--';
        timeElement.textContent = '--';
        progressElement.textContent = '--%';
        return;
    }

    if (!stats.supported) {
        wordsElement.textContent = 'N/A';
        timeElement.textContent = 'N/A';
        progressElement.textContent = 'N/A';
        return;
    }

    wordsElement.textContent = stats.words.toLocaleString();
    timeElement.textContent = `${stats.readingTime}分钟`;
    progressElement.textContent = `${stats.progress}%`;
}

async function loadReadingStats() {
    try {
        const data = await chrome.storage.local.get([
            'todayReadingTime',
            'todayArticles',
            'todayWords',
            'weeklyData',
            'dailyGoal'
        ]);

        // Update today's stats
        document.getElementById('today-reading-time').textContent = data.todayReadingTime || 0;
        document.getElementById('today-articles').textContent = data.todayArticles || 0;
        document.getElementById('today-words').textContent = (data.todayWords || 0).toLocaleString();

        // Store weekly data for chart
        window.weeklyData = data.weeklyData || getEmptyWeekData();

        // Update weekly total
        const weekTotal = Object.values(window.weeklyData).reduce((sum, value) => sum + value, 0);
        document.getElementById('week-total').textContent = weekTotal;

    } catch (error) {
        console.error('Error loading reading stats:', error);
        // Use default values
        document.getElementById('today-reading-time').textContent = 0;
        document.getElementById('today-articles').textContent = 0;
        document.getElementById('today-words').textContent = 0;
        document.getElementById('week-total').textContent = 0;
        window.weeklyData = getEmptyWeekData();
    }
}

function getEmptyWeekData() {
    const days = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
    const data = {};
    days.forEach(day => data[day] = 0);
    return data;
}

function updateWeeklyChart() {
    const chartBars = document.querySelectorAll('.chart-bar');
    const maxValue = Math.max(...Object.values(window.weeklyData), 1);

    chartBars.forEach(bar => {
        const day = bar.dataset.day;
        const value = window.weeklyData[day] || 0;
        const percentage = (value / maxValue) * 100;

        const fill = bar.querySelector('.bar-fill');
        fill.style.height = `${percentage}%`;
        fill.dataset.value = value;
    });
}

function updateDailyProgress() {
    const todayReadingTime = parseInt(document.getElementById('today-reading-time').textContent) || 0;
    const dailyGoal = 30; // 30 minutes default goal

    const percentage = Math.min((todayReadingTime / dailyGoal) * 100, 100);

    document.getElementById('daily-progress').style.width = `${percentage}%`;
    document.getElementById('daily-progress-text').textContent = `${todayReadingTime}/${dailyGoal}`;
}

function setupEventListeners() {
    // Start timer button
    document.getElementById('start-timer').addEventListener('click', function() {
        startReadingTimer();
    });

    // View history button
    document.getElementById('view-history').addEventListener('click', function() {
        openHistoryPage();
    });
}

async function startReadingTimer() {
    try {
        const button = document.getElementById('start-timer');

        button.textContent = '计时中...';
        button.disabled = true;

        // Store timer start time
        await chrome.storage.local.set({
            timerStartTime: Date.now(),
            timerActive: true
        });

        // Update button after 2 seconds
        setTimeout(() => {
            button.textContent = '停止计时';
            button.disabled = false;

            // Change click handler to stop timer
            button.onclick = stopReadingTimer;
        }, 2000);

    } catch (error) {
        console.error('Error starting timer:', error);
    }
}

async function stopReadingTimer() {
    try {
        const data = await chrome.storage.local.get(['timerStartTime', 'timerActive']);

        if (!data.timerActive || !data.timerStartTime) {
            return;
        }

        const readingTime = Math.round((Date.now() - data.timerStartTime) / 60000); // minutes

        if (readingTime > 0) {
            // Update today's reading time
            const currentTime = parseInt(document.getElementById('today-reading-time').textContent) || 0;
            const newTime = currentTime + readingTime;

            document.getElementById('today-reading-time').textContent = newTime;

            // Save to storage
            await chrome.storage.local.set({
                todayReadingTime: newTime,
                timerActive: false,
                timerStartTime: null
            });

            // Update progress
            updateDailyProgress();
        }

        // Reset button
        const button = document.getElementById('start-timer');
        button.textContent = '开始计时';
        button.onclick = startReadingTimer;

    } catch (error) {
        console.error('Error stopping timer:', error);
    }
}

function openHistoryPage() {
    chrome.tabs.create({
        url: chrome.runtime.getURL('history.html')
    });
}

function showErrorState() {
    const container = document.querySelector('.popup-container');
    container.innerHTML = `
        <div class="header">
            <div class="header-icon">⚠️</div>
            <h1 class="header-title">加载错误</h1>
        </div>
        <div class="section">
            <p style="text-align: center; color: #666; padding: 20px;">
                无法加载阅读数据，请刷新页面后重试。
            </p>
        </div>
    `;
}

// Auto-refresh data every 30 seconds when popup is open
setInterval(async () => {
    await loadCurrentPageStats();
}, 30000);