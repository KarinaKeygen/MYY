// ==================== MYY EXTENSION - ИСПРАВЛЕННАЯ ВЕРСИЯ ====================
// Исправлено: названия видео, скрытие просмотренных, заголовки колонок

console.log('[MYY] Расширение загружено!');

let myyActive = true;
let hideWatchedEnabled = false;
let hqeActive = true;
let originalContent = null;
let hqeInterval = null;

// Кэш для HQE
let lastSetQuality = null;
let lastQualityCheck = 0;

// Premium-качества для игнорирования
const PREMIUM_QUALITIES = ['1080p Premium', '1080p premium', '1080p (Premium)', 'Premium', '2160p Premium', '4K Premium'];

// ========== ЗАГРУЗКА И СОХРАНЕНИЕ НАСТРОЕК ==========

function loadSettings() {
    if (chrome?.storage?.local) {
        chrome.storage.local.get(['myyActive', 'hideWatchedEnabled', 'hqeActive'], (result) => {
            if (result.myyActive !== undefined) myyActive = result.myyActive;
            if (result.hideWatchedEnabled !== undefined) hideWatchedEnabled = result.hideWatchedEnabled;
            if (result.hqeActive !== undefined) hqeActive = result.hqeActive;
            
            console.log('[MYY] 📦 Настройки загружены:', { myyActive, hideWatchedEnabled, hqeActive });
            
            updateAllButtonsUI();
            if (hqeActive) startHQE();
            if (myyActive && window.location.pathname === '/feed/subscriptions') {
                setTimeout(() => activateMYY(), 1000);
            }
        });
    } else {
        console.warn('[MYY] chrome.storage.local не доступен');
        if (hqeActive) startHQE();
    }
}

function saveSettings() {
    if (chrome?.storage?.local) {
        chrome.storage.local.set({ myyActive, hideWatchedEnabled, hqeActive });
        console.log('[MYY] 💾 Настройки сохранены:', { myyActive, hideWatchedEnabled, hqeActive });
    }
}

function updateAllButtonsUI() {
    const myyBtn = document.querySelector('#myy-main-button');
    const hideBtn = document.querySelector('#myy-hide-button');
    const hqeBtn = document.querySelector('#myy-hqe-button');
    if (myyBtn) updateMainButton(myyBtn);
    if (hideBtn) updateHideButton(hideBtn);
    if (hqeBtn) updateHQEButton(hqeBtn);
}

// ========== ИНИЦИАЛИЗАЦИЯ ==========

function init() {
    loadSettings();
    addMYYButtons();
    
    let lastUrl = location.href;
    const observer = new MutationObserver(() => {
        if (location.href !== lastUrl) {
            lastUrl = location.href;
            setTimeout(() => addMYYButtons(), 1000);
            if (myyActive && !location.href.includes('/feed/subscriptions')) {
                resetToNormal();
            }
        }
    });
    observer.observe(document.body, { childList: true, subtree: true });
}

// ========== HQE - УМНЫЙ ВЫБОР КАЧЕСТВА ==========

function startHQE() {
    console.log('[HQE] 🎬 Запуск системы контроля качества');
    
    if (hqeInterval) clearInterval(hqeInterval);
    
    hqeInterval = setInterval(() => {
        if (!hqeActive) return;
        
        const video = document.querySelector('video');
        if (!video) return;
        if (window.location.href.includes('/shorts/')) return;
        
        const freeQualities = getAvailableFreeQualities();
        if (!freeQualities || freeQualities.length === 0) return;
        
        const bestFreeQuality = freeQualities[0];
        const currentQuality = getCurrentQuality();
        
        const isPremiumQuality = PREMIUM_QUALITIES.some(pq => currentQuality?.includes(pq));
        const normalizedCurrent = normalizeQuality(currentQuality);
        const normalizedBest = normalizeQuality(bestFreeQuality);
        const isGoodEnough = isQualityGoodEnough(currentQuality, freeQualities);
        
        if (!isPremiumQuality && isGoodEnough) {
            if (Date.now() - lastQualityCheck > 10000) {
                console.log(`[HQE] ✅ Качество уже хорошее: ${currentQuality}`);
                lastQualityCheck = Date.now();
            }
            return;
        }
        
        if (isPremiumQuality || normalizedCurrent !== normalizedBest) {
            if (lastSetQuality === normalizedBest && Date.now() - lastQualityCheck < 5000) return;
            
            console.log(`[HQE] 🎯 Меняем качество: ${currentQuality} → ${bestFreeQuality}`);
            lastSetQuality = normalizedBest;
            lastQualityCheck = Date.now();
            setFreeQuality(bestFreeQuality);
        }
    }, 1500);
}

function normalizeQuality(quality) {
    if (!quality) return 'unknown';
    const match = quality.match(/(\d+)/);
    if (match) {
        const num = parseInt(match[1]);
        if (num >= 2000) return '2160p';
        if (num >= 1440) return '1440p';
        if (num >= 1000) return '1080p';
        if (num >= 700) return '720p';
        if (num >= 400) return '480p';
        return num + 'p';
    }
    return quality;
}

function isQualityGoodEnough(currentQuality, availableFreeQualities) {
    if (!currentQuality || currentQuality === 'unknown') return false;
    const currentNum = parseInt(currentQuality) || 0;
    const bestNum = parseInt(availableFreeQualities[0]) || 0;
    if (currentNum >= bestNum) return true;
    if (currentNum >= 720) return true;
    return false;
}

function getAvailableFreeQualities() {
    try {
        const videoPlayer = document.querySelector('.html5-video-player');
        let availableLevels = [];
        
        if (videoPlayer && videoPlayer.getAvailableQualityLevels) {
            availableLevels = videoPlayer.getAvailableQualityLevels();
        }
        
        if (availableLevels.length === 0) {
            const qualityButtons = document.querySelectorAll('.ytp-quality-menu .ytp-menuitem');
            for (const btn of qualityButtons) {
                const text = btn.innerText;
                if (PREMIUM_QUALITIES.some(pq => text.includes(pq))) continue;
                const match = text.match(/(\d+)p/);
                if (match) availableLevels.push(match[1] + 'p');
            }
        }
        
        if (availableLevels.length === 0) {
            return ['1080p', '720p', '480p', '360p'];
        }
        
        const freeLevels = availableLevels
            .filter(level => !PREMIUM_QUALITIES.some(pq => level.includes(pq)))
            .sort((a, b) => {
                const aVal = parseInt(a) || 0;
                const bVal = parseInt(b) || 0;
                return bVal - aVal;
            });
        
        return freeLevels;
    } catch(e) {
        return ['1080p', '720p', '480p', '360p'];
    }
}

function getCurrentQuality() {
    try {
        const videoPlayer = document.querySelector('.html5-video-player');
        if (videoPlayer && videoPlayer.getPlaybackQuality) {
            return videoPlayer.getPlaybackQuality();
        }
        
        const qualitySpan = document.querySelector('.ytp-quality-menu .ytp-menuitem[aria-checked="true"]');
        if (qualitySpan) {
            const match = qualitySpan.innerText.match(/(\d+)p/);
            if (match) return match[1] + 'p';
        }
        
        const video = document.querySelector('video');
        if (video && video.videoHeight) {
            const h = video.videoHeight;
            if (h >= 2000) return '2160p';
            if (h >= 1400) return '1440p';
            if (h >= 1000) return '1080p';
            if (h >= 700) return '720p';
            return h + 'p';
        }
        return 'unknown';
    } catch(e) {
        return 'unknown';
    }
}

function setFreeQuality(quality) {
    try {
        const videoPlayer = document.querySelector('.html5-video-player');
        if (videoPlayer && videoPlayer.setPlaybackQuality) {
            videoPlayer.setPlaybackQuality(quality);
            console.log(`[HQE] ✅ Качество установлено: ${quality}`);
            return true;
        }
        openQualityMenuAndSelectFree(quality);
    } catch(e) {
        console.warn('[HQE] Ошибка:', e);
    }
}

function openQualityMenuAndSelectFree(targetQuality) {
    const settingsBtn = document.querySelector('.ytp-settings-button, button[aria-label="Settings"], button[aria-label="Настройки"]');
    if (!settingsBtn) return;
    
    settingsBtn.click();
    
    setTimeout(() => {
        const menuItems = document.querySelectorAll('.ytp-menuitem');
        let qualityMenuItem = null;
        
        for (const item of menuItems) {
            const text = item.innerText.toLowerCase();
            if (text.includes('quality') || text.includes('качество')) {
                qualityMenuItem = item;
                break;
            }
        }
        
        if (qualityMenuItem) {
            qualityMenuItem.click();
            
            setTimeout(() => {
                const qualityOptions = document.querySelectorAll('.ytp-quality-menu .ytp-menuitem');
                let targetOption = null;
                
                for (const opt of qualityOptions) {
                    const text = opt.innerText;
                    if (PREMIUM_QUALITIES.some(pq => text.includes(pq))) continue;
                    if (text.includes(targetQuality) || 
                        (targetQuality === '1080p' && text.includes('1080'))) {
                        targetOption = opt;
                        break;
                    }
                }
                
                if (!targetOption && qualityOptions.length > 0) {
                    for (const opt of qualityOptions) {
                        if (!PREMIUM_QUALITIES.some(pq => opt.innerText.includes(pq))) {
                            targetOption = opt;
                            break;
                        }
                    }
                }
                
                if (targetOption && !targetOption.innerText.includes('Auto')) {
                    targetOption.click();
                    console.log(`[HQE] ✅ Качество установлено: ${targetOption.innerText}`);
                }
                
                setTimeout(() => document.body.click(), 100);
            }, 150);
        } else {
            setTimeout(() => document.body.click(), 100);
        }
    }, 100);
}

// ========== КНОПКИ ==========

function addMYYButtons() {
    if (document.getElementById('myy-buttons-container')) return;
    
    const findContainer = () => {
        const selectors = [
            'ytd-guide-renderer #sections',
            'ytd-guide-renderer #items',
            '#guide #sections',
            '#guide #items',
            'ytd-guide-section-renderer',
            'ytd-guide-renderer'
        ];
        for (const sel of selectors) {
            const el = document.querySelector(sel);
            if (el && el.children && el.children.length > 0) return el;
        }
        return null;
    };
    
    let container = findContainer();
    if (!container) {
        setTimeout(addMYYButtons, 1000);
        return;
    }
    
    const wrapper = document.createElement('div');
    wrapper.id = 'myy-buttons-container';
    wrapper.style.cssText = `
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 8px;
        padding: 4px;
        flex-wrap: wrap;
    `;
    
    wrapper.appendChild(createMainButton());
    wrapper.appendChild(createHideButton());
    wrapper.appendChild(createHQEButton());
    
    container.insertBefore(wrapper, container.firstChild);
    console.log('[MYY] ✅ Кнопки добавлены');
}

function createMainButton() {
    const button = document.createElement('div');
    button.id = 'myy-main-button';
    button.style.cssText = `
        display: flex;
        align-items: center;
        padding: 8px 20px;
        background: ${myyActive ? 'linear-gradient(135deg, #cc0000, #8b0000)' : 'linear-gradient(135deg, #444, #333)'};
        border-radius: 30px;
        cursor: pointer;
        transition: all 0.2s;
        color: white;
        font-weight: bold;
        gap: 10px;
    `;
    button.innerHTML = `
        <span style="background: white; color: #cc0000; width: 24px; height: 24px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center;">M</span>
        <span>MYY</span>
        <span class="myy-status-badge" style="font-size: 10px; background: rgba(0,0,0,0.3); padding: 2px 6px; border-radius: 12px;">${myyActive ? 'ON' : 'OFF'}</span>
    `;
    button.onclick = (e) => {
        e.stopPropagation();
        myyActive = !myyActive;
        updateMainButton(button);
        saveSettings();
        if (myyActive) { showToast('MYY фильтр ВКЛЮЧЕН'); activateMYY(); }
        else { showToast('MYY фильтр ВЫКЛЮЧЕН'); resetToNormal(); }
    };
    return button;
}

function createHideButton() {
    const button = document.createElement('div');
    button.id = 'myy-hide-button';
    button.style.cssText = `
        display: flex;
        align-items: center;
        padding: 8px 16px;
        background: ${hideWatchedEnabled ? 'linear-gradient(135deg, #cc0000, #8b0000)' : 'linear-gradient(135deg, #444, #333)'};
        border-radius: 30px;
        cursor: pointer;
        transition: all 0.2s;
        color: white;
        gap: 8px;
    `;
    button.innerHTML = `
        <span>👁️</span>
        <span>Скрыть просмотр.</span>
        <span class="hide-status-badge" style="font-size: 9px; background: rgba(0,0,0,0.3); padding: 2px 5px; border-radius: 10px;">${hideWatchedEnabled ? 'ON' : 'OFF'}</span>
    `;
    button.onclick = (e) => {
        e.stopPropagation();
        hideWatchedEnabled = !hideWatchedEnabled;
        updateHideButton(button);
        saveSettings();
        showToast(`Скрытие просмотренных ${hideWatchedEnabled ? 'ВКЛЮЧЕНО' : 'ВЫКЛЮЧЕНО'}`);
        if (myyActive && window.location.pathname === '/feed/subscriptions') activateMYY();
    };
    return button;
}

function createHQEButton() {
    const button = document.createElement('div');
    button.id = 'myy-hqe-button';
    button.style.cssText = `
        display: flex;
        align-items: center;
        padding: 8px 16px;
        background: ${hqeActive ? 'linear-gradient(135deg, #cc0000, #8b0000)' : 'linear-gradient(135deg, #444, #333)'};
        border-radius: 30px;
        cursor: pointer;
        transition: all 0.2s;
        color: white;
        gap: 8px;
    `;
    button.innerHTML = `
        <span>🎬</span>
        <span>HQE</span>
        <span class="hqe-status-badge" style="font-size: 9px; background: rgba(0,0,0,0.3); padding: 2px 5px; border-radius: 10px;">${hqeActive ? 'ON' : 'OFF'}</span>
    `;
    button.onclick = (e) => {
        e.stopPropagation();
        hqeActive = !hqeActive;
        updateHQEButton(button);
        saveSettings();
        showToast(`HQE ${hqeActive ? 'ВКЛЮЧЕН' : 'ВЫКЛЮЧЕН'}`);
        if (hqeActive && !hqeInterval) startHQE();
        else if (!hqeActive && hqeInterval) { clearInterval(hqeInterval); hqeInterval = null; }
    };
    return button;
}

function updateMainButton(btn) {
    const badge = btn.querySelector('.myy-status-badge');
    if (myyActive) {
        btn.style.background = 'linear-gradient(135deg, #cc0000, #8b0000)';
        if (badge) badge.textContent = 'ON';
    } else {
        btn.style.background = 'linear-gradient(135deg, #444, #333)';
        if (badge) badge.textContent = 'OFF';
    }
}

function updateHideButton(btn) {
    const badge = btn.querySelector('.hide-status-badge');
    if (hideWatchedEnabled) {
        btn.style.background = 'linear-gradient(135deg, #cc0000, #8b0000)';
        if (badge) badge.textContent = 'ON';
    } else {
        btn.style.background = 'linear-gradient(135deg, #444, #333)';
        if (badge) badge.textContent = 'OFF';
    }
}

function updateHQEButton(btn) {
    const badge = btn.querySelector('.hqe-status-badge');
    if (hqeActive) {
        btn.style.background = 'linear-gradient(135deg, #cc0000, #8b0000)';
        if (badge) badge.textContent = 'ON';
    } else {
        btn.style.background = 'linear-gradient(135deg, #444, #333)';
        if (badge) badge.textContent = 'OFF';
    }
}

// ========== MYY ФУНКЦИИ ==========

async function activateMYY() {
    if (!myyActive) return;
    if (window.location.pathname === '/feed/subscriptions') {
        await processSubscriptionsPage();
    } else {
        showToast('MYY: Переход на страницу подписок...');
        window.location.href = 'https://www.youtube.com/feed/subscriptions';
    }
}

async function processSubscriptionsPage() {
    if (!myyActive) return;
    showToast('MYY: Сбор видео...');
    await waitForContent();
    await scrollPage();
    
    const allVideos = collectAllVideos();
    console.log(`[MYY] Найдено видео: ${allVideos.length}`);
    console.log(`[MYY] Из них просмотренных: ${allVideos.filter(v => v.isWatched).length}`);
    
    if (allVideos.length === 0) {
        showToast('MYY: Видео не найдены', true);
        return;
    }
    
    const sorted = sortVideosByDate(allVideos);
    
    // Применяем фильтр просмотренных ТОЛЬКО если включён
    let filtered = sorted;
    if (hideWatchedEnabled) {
        filtered = sorted.filter(v => !v.isWatched);
        console.log(`[MYY] 🗑️ Скрыто просмотренных: ${sorted.length - filtered.length}`);
    }
    
    const regular = filtered.filter(v => !v.isShort);
    const shorts = filtered.filter(v => v.isShort);
    
    console.log(`[MYY] 📹 Обычных: ${regular.length}`);
    console.log(`[MYY] 📱 Шортсов: ${shorts.length}`);
    
    displayCustomGrid(regular, shorts);
    showToast(`MYY: ${regular.length} видео + ${shorts.length} шортсов`);
}

function waitForContent() {
    return new Promise((resolve) => {
        let attempts = 0;
        const check = setInterval(() => {
            if (document.querySelector('ytd-rich-item-renderer')) {
                clearInterval(check);
                resolve();
            }
            if (++attempts > 40) { clearInterval(check); resolve(); }
        }, 500);
    });
}

async function scrollPage() {
    return new Promise((resolve) => {
        let scrolls = 0;
        const interval = setInterval(() => {
            window.scrollTo(0, document.documentElement.scrollHeight);
            if (++scrolls >= 4) {
                clearInterval(interval);
                setTimeout(resolve, 1500);
            }
        }, 2000);
    });
}

// ========== ИСПРАВЛЕННЫЙ СБОР ВИДЕО (ТОЧНОЕ ОПРЕДЕЛЕНИЕ ПРОСМОТРА) ==========

function collectAllVideos() {
    const videos = [];
    const seen = new Set();
    
    // Поиск обычных видео
    const videoItems = document.querySelectorAll('ytd-rich-item-renderer, ytd-video-renderer, ytd-grid-video-renderer');
    
    for (const el of videoItems) {
        // Ищем ID видео
        const link = el.querySelector('a[href*="/watch?v="], a#thumbnail, a#video-title');
        if (!link) continue;
        
        const href = link.getAttribute('href');
        if (!href) continue;
        
        const match = href.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
        if (!match || seen.has(match[1])) continue;
        seen.add(match[1]);
        
        // НАЗВАНИЕ ВИДЕО
        let title = '';
        const titleSelectors = [
            '#video-title',
            '#title',
            'h3',
            'h3 a',
            '#video-title-link',
            'a#video-title',
            '[title]',
            '.title',
            '.ytd-rich-grid-media #video-title'
        ];
        
        for (const sel of titleSelectors) {
            const titleEl = el.querySelector(sel);
            if (titleEl) {
                title = titleEl.getAttribute('title') || titleEl.innerText || '';
                if (title && title.trim().length > 0) break;
            }
        }
        
        if (!title || title.length === 0) {
            const allLinks = el.querySelectorAll('a');
            for (const a of allLinks) {
                if (a.innerText && a.innerText.trim().length > 0 && a.innerText.length < 200) {
                    title = a.innerText.trim();
                    if (title.length > 0) break;
                }
            }
        }
        
        // КАНАЛ
        let channel = '';
        const channelSelectors = ['#channel-name a', 'ytd-channel-name a', '#text a', '#owner-text a', '.ytd-channel-name a'];
        for (const sel of channelSelectors) {
            const chEl = el.querySelector(sel);
            if (chEl) {
                channel = chEl.innerText || '';
                if (channel && channel.trim().length > 0) break;
            }
        }
        
        // ДАТА
        let dateText = '';
        const dateEl = el.querySelector('#metadata-line span:last-child, .inline-metadata-item:last-child, .ytd-video-meta-block');
        if (dateEl) dateText = dateEl.innerText || '';
        
        // ========== ТОЧНОЕ ОПРЕДЕЛЕНИЕ ПРОСМОТРА ==========
        let watchedPercent = 0;
        let isWatched = false;
        
        // Ищем красную полоску прогресса
        const progressBar = el.querySelector('#progress, .ytd-thumbnail-overlay-resume-playback-renderer');
        
        if (progressBar) {
            // Пытаемся получить ширину из стиля
            let widthPercent = 0;
            const style = progressBar.getAttribute('style') || progressBar.style?.width || '';
            const widthMatch = style.match(/(\d+(?:\.\d+)?)%/);
            
            if (widthMatch) {
                widthPercent = parseFloat(widthMatch[1]);
                // ТОЛЬКО если больше 80% считаем просмотренным
                isWatched = widthPercent > 80;
                watchedPercent = widthPercent;
            }
            
            // Альтернативный способ: через aria-valuenow
            if (!isWatched && progressBar.hasAttribute('aria-valuenow')) {
                const val = parseFloat(progressBar.getAttribute('aria-valuenow'));
                if (!isNaN(val)) {
                    isWatched = val > 80;
                    watchedPercent = val;
                }
            }
            
            // ДОПОЛНИТЕЛЬНАЯ ПРОВЕРКА: если полоска почти полная (>95%)
            if (!isWatched && widthPercent > 95) {
                isWatched = true;
            }
            
            // Логируем для отладки (только если есть прогресс)
            if (widthPercent > 0) {
                console.log(`[MYY] 📊 Видео "${title.substring(0, 30)}" - прогресс: ${widthPercent}% → просмотрено: ${isWatched}`);
            }
        }
        
        // Проверка: если видео НЕ открывалось, но есть красная полоска - игнорируем
        // Красная полоска может быть от автовоспроизведения при наведении
        // Дополнительно проверяем наличие индикатора "Просмотрено" в aria-label
        const watchedLabel = el.querySelector('[aria-label*="Просмотрено"], [aria-label*="Watched"]');
        if (watchedLabel && !isWatched) {
            // Если есть явный индикатор просмотра, доверяем ему
            isWatched = true;
            watchedPercent = 100;
        }
        
        // Шортс
        const isShort = el.closest('ytd-reel-shelf-renderer') !== null ||
                       el.querySelector('[aria-label*="Short"], [aria-label*="Шортс"]') !== null ||
                       (href && href.includes('shorts'));
        
        videos.push({
            id: match[1],
            title: title.trim() || 'Без названия',
            channel: channel.trim(),
            dateText: dateText.trim(),
            isShort: isShort,
            isWatched: isWatched,
            watchedPercent: watchedPercent
        });
    }
    
    // ШОРТСЫ
    const shortLinks = document.querySelectorAll('a[href*="/shorts/"]');
    for (const link of shortLinks) {
        const match = link.href.match(/\/shorts\/([a-zA-Z0-9_-]{11})/);
        if (match && !seen.has(match[1])) {
            seen.add(match[1]);
            let title = link.getAttribute('title') || link.querySelector('img')?.getAttribute('alt') || 'Short';
            videos.push({
                id: match[1],
                title: title,
                channel: '',
                dateText: '',
                isShort: true,
                isWatched: false,
                watchedPercent: 0
            });
        }
    }
    
    // Выводим статистику
    const watchedCount = videos.filter(v => v.isWatched).length;
    console.log(`[MYY] 📊 Статистика: всего ${videos.length}, из них просмотрено (>80%): ${watchedCount}`);
    
    return videos;
}


function sortVideosByDate(videos) {
    return videos.sort((a, b) => {
        const dateA = parseDate(a.dateText);
        const dateB = parseDate(b.dateText);
        return dateB - dateA;
    });
}

function parseDate(text) {
    if (!text) return 0;
    const now = Date.now();
    const t = text.toLowerCase();
    
    const patterns = [
        { regex: /(\d+)\s*минут/, mult: 60 * 1000 },
        { regex: /(\d+)\s*час/, mult: 60 * 60 * 1000 },
        { regex: /(\d+)\s*день/, mult: 24 * 60 * 60 * 1000 },
        { regex: /(\d+)\s*недел/, mult: 7 * 24 * 60 * 60 * 1000 },
        { regex: /(\d+)\s*месяц/, mult: 30 * 24 * 60 * 60 * 1000 }
    ];
    
    for (const p of patterns) {
        const m = t.match(p.regex);
        if (m) return now - parseInt(m[1]) * p.mult;
    }
    
    if (t.includes('вчера')) return now - 86400000;
    if (t.includes('сегодня')) return now;
    return now;
}

// ИСПРАВЛЕННОЕ ОТОБРАЖЕНИЕ СЕТКИ (заголовки только для первой колонки)
function displayCustomGrid(regular, shorts) {
    const primary = document.querySelector('#primary');
    if (!primary) return;
    
    const original = primary.querySelector('#contents, ytd-rich-grid-renderer');
    if (original) original.style.display = 'none';
    window.originalContent = original;
    
    const old = document.querySelector('#myy-container');
    if (old) old.remove();
    
    const container = document.createElement('div');
    container.id = 'myy-container';
    container.style.cssText = 'display: flex; gap: 24px; padding: 24px; flex-wrap: wrap;';
    
    const perCol = Math.ceil(regular.length / 3);
    
    // Первая колонка - с заголовком
    const col1 = createColumn(regular.slice(0, perCol), '📹 Свежие', false);
    // Вторая и третья колонки - без заголовка
    const col2 = createColumn(regular.slice(perCol, perCol * 2), '', false);
    const col3 = createColumn(regular.slice(perCol * 2), '', false);
    // Шортсы - с заголовком
    const col4 = createColumn(shorts, '📱 Шортсы', true);
    
    container.appendChild(col1);
    container.appendChild(col2);
    container.appendChild(col3);
    container.appendChild(col4);
    primary.appendChild(container);
    
    addBackButton();
    setTimeout(() => window.scrollTo({ top: 0, behavior: 'smooth' }), 100);
}

function createColumn(videos, title, isShorts) {
    const col = document.createElement('div');
    col.style.cssText = `flex:1; min-width:280px; display:flex; flex-direction:column; gap:16px; ${isShorts ? 'background:rgba(255,255,255,0.03); border-radius:16px; padding:0 12px;' : ''}`;
    
    // Заголовок только если title не пустой
    if (title && title.length > 0) {
        const header = document.createElement('div');
        header.textContent = `${title} ${videos.length > 0 ? `(${videos.length})` : ''}`;
        header.style.cssText = `
            color: white;
            font-size: 18px;
            font-weight: bold;
            margin: 0 0 16px 0;
            padding-bottom: 12px;
            border-bottom: 2px solid #cc0000;
            ${isShorts ? 'position: sticky; top: 0; background: #0f0f0f; z-index: 10;' : ''}
        `;
        col.appendChild(header);
    }
    
    if (videos.length === 0) {
        const emptyMsg = document.createElement('div');
        emptyMsg.textContent = isShorts ? '😢 Нет шортсов' : '😢 Нет видео';
        emptyMsg.style.cssText = 'color: #666; text-align: center; padding: 40px;';
        col.appendChild(emptyMsg);
    } else {
        for (const video of videos) {
            col.appendChild(createCard(video, isShorts));
        }
    }
    
    return col;
}

function createCard(video, isShort) {
    const card = document.createElement('div');
    
    // Скрываем карточку если видео просмотрено И фильтр включён
    const shouldHide = video.isWatched && hideWatchedEnabled;
    const shouldDim = video.isWatched && !hideWatchedEnabled;
    
    card.style.cssText = `
        background: #1f1f1f;
        border-radius: 12px;
        overflow: hidden;
        transition: transform 0.2s, box-shadow 0.2s;
        cursor: pointer;
        ${shouldHide ? 'display: none;' : ''}
        ${shouldDim ? 'opacity: 0.6;' : ''}
    `;
    card.onmouseenter = () => {
        if (!shouldHide) card.style.transform = 'translateY(-4px)';
        card.style.boxShadow = '0 8px 20px rgba(0,0,0,0.4)';
    };
    card.onmouseleave = () => {
        card.style.transform = 'none';
        card.style.boxShadow = 'none';
    };
    
    const thumb = `https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`;
    const displayTitle = video.title || 'Без названия';
    
    card.innerHTML = `
        <a href="https://www.youtube.com/watch?v=${video.id}" target="_blank" style="text-decoration:none; color:inherit;">
            <div style="position:relative; aspect-ratio:${isShort ? '9/16' : '16/9'}; overflow:hidden; background:#0a0a0a;">
                <img src="${thumb}" style="width:100%; height:100%; object-fit:cover;" loading="lazy" onerror="this.style.display='none'">
                ${isShort ? '<div style="position:absolute; top:8px; left:8px; background:#cc0000; color:white; font-size:11px; font-weight:bold; padding:3px 8px; border-radius:4px;">#Shorts</div>' : ''}
                ${video.isWatched && !hideWatchedEnabled ? `<div style="position:absolute; bottom:8px; right:8px; background:rgba(0,0,0,0.7); color:#ff6666; font-size:10px; padding:2px 6px; border-radius:4px;">🔴 ${Math.round(video.watchedPercent)}%</div>` : ''}
                ${video.watchedPercent > 0 && !isShort && !hideWatchedEnabled ? `<div style="position:absolute; bottom:0; left:0; height:3px; background:#cc0000; width:${video.watchedPercent}%;"></div>` : ''}
            </div>
            <div style="padding:12px;">
                <div style="font-size:14px; font-weight:500; color:white; margin-bottom:6px; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; line-height:1.4;">
                    ${escapeHtml(displayTitle)}
                </div>
                ${video.channel ? `<div style="font-size:12px; color:#aaa; margin-bottom:4px;">${escapeHtml(video.channel)}</div>` : ''}
                ${video.dateText ? `<div style="font-size:11px; color:#666;">${escapeHtml(video.dateText)}</div>` : ''}
            </div>
        </a>
    `;
    
    return card;
}

function addBackButton() {
    if (document.querySelector('#myy-back-btn')) return;
    const btn = document.createElement('button');
    btn.id = 'myy-back-btn';
    btn.textContent = '← Вернуться к YouTube';
    btn.style.cssText = 'position:fixed; bottom:20px; left:20px; background:#cc0000; color:white; border:none; padding:12px 24px; border-radius:30px; cursor:pointer; z-index:10000; font-weight:bold;';
    btn.onclick = resetToNormal;
    document.body.appendChild(btn);
}

function resetToNormal() {
    document.querySelector('#myy-container')?.remove();
    document.querySelector('#myy-back-btn')?.remove();
    if (window.originalContent) window.originalContent.style.display = '';
}

function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>]/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[m] || m));
}

function showToast(msg, isErr = false) {
    const toast = document.createElement('div');
    toast.textContent = msg;
    toast.style.cssText = `position:fixed; top:70px; right:20px; background:${isErr ? '#cc0000' : '#2ba640'}; color:white; padding:12px 20px; border-radius:8px; z-index:100000; font-size:14px; font-weight:bold; animation:slideIn 0.3s;`;
    
    if (!document.querySelector('#myy-toast-style')) {
        const style = document.createElement('style');
        style.id = 'myy-toast-style';
        style.textContent = `@keyframes slideIn { from { transform: translateX(100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }`;
        document.head.appendChild(style);
    }
    
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}

// ЗАПУСК
init();