/**
 * AI 翻译助手 - 管理面板逻辑
 */

// ===== DOM 引用 =====
const $ = (id) => document.getElementById(id);
const els = {
  apiKey: $('apiKey'),
  baseUrl: $('baseUrl'),
  model: $('model'),
  sourceLang: $('sourceLang'),
  targetLang: $('targetLang'),
  btnSave: $('btnSave'),
  btnTest: $('btnTest'),
  btnClearHistory: $('btnClearHistory'),
  btnResetStats: $('btnResetStats'),
  toggleApiKey: $('toggleApiKey'),
  swapLang: $('swapLang'),
  historySearch: $('historySearch'),
  historyFilter: $('historyFilter'),
  historyList: $('historyList'),
  toast: $('toast'),
  badgeText: $('badgeText'),
  connectionBadge: $('connectionBadge'),
  confirmModal: $('confirmModal'),
  confirmTitle: $('confirmTitle'),
  confirmMessage: $('confirmMessage'),
  confirmCancel: $('confirmCancel'),
  confirmOk: $('confirmOk'),
  sourceTrigger: $('sourceTrigger'),
  targetTrigger: $('targetTrigger'),
  sourceDropdown: $('sourceDropdown'),
  targetDropdown: $('targetDropdown'),
  sourceMenu: $('sourceMenu'),
  targetMenu: $('targetMenu'),
  sourceOptions: $('sourceOptions'),
  targetOptions: $('targetOptions'),
  sourceFlag: $('sourceFlag'),
  targetFlag: $('targetFlag'),
  sourceName: $('sourceName'),
  targetName: $('targetName'),
};

let allHistory = [];

// 语言数据
const LANGUAGES = [
  { code: 'auto', name: '自动检测', flag: '🔍' },
  { code: 'zh', name: '简体中文', flag: '🇨🇳' },
  { code: 'zh-TW', name: '繁体中文', flag: '🇹🇼' },
  { code: 'en', name: '英语', flag: '🇬🇧' },
  { code: 'ja', name: '日语', flag: '🇯🇵' },
  { code: 'ko', name: '韩语', flag: '🇰🇷' },
  { code: 'fr', name: '法语', flag: '🇫🇷' },
  { code: 'de', name: '德语', flag: '🇩🇪' },
  { code: 'es', name: '西班牙语', flag: '🇪🇸' },
  { code: 'pt', name: '葡萄牙语', flag: '🇵🇹' },
  { code: 'ru', name: '俄语', flag: '🇷🇺' },
  { code: 'it', name: '意大利语', flag: '🇮🇹' },
  { code: 'ar', name: '阿拉伯语', flag: '🇸🇦' },
  { code: 'hi', name: '印地语', flag: '🇮🇳' },
  { code: 'th', name: '泰语', flag: '🇹🇭' },
  { code: 'vi', name: '越南语', flag: '🇻🇳' },
  { code: 'id', name: '印尼语', flag: '🇮🇩' },
  { code: 'tr', name: '土耳其语', flag: '🇹🇷' },
  { code: 'nl', name: '荷兰语', flag: '🇳🇱' },
  { code: 'pl', name: '波兰语', flag: '🇵🇱' }
];

function getLang(code) {
  return LANGUAGES.find(l => l.code === code) || LANGUAGES[0];
}

// ===== 工具函数 =====
function sendMessage(message) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(message, (response) => resolve(response));
  });
}

function showToast(message, type = 'info') {
  els.toast.className = 'toast ' + type;
  els.toast.textContent = message;
  requestAnimationFrame(() => els.toast.classList.add('show'));
  setTimeout(() => els.toast.classList.remove('show'), 2500);
}

function showConfirm(title, message, onConfirm) {
  els.confirmTitle.textContent = title;
  els.confirmMessage.textContent = message;
  els.confirmModal.classList.add('show');
  els.confirmOk.onclick = () => {
    els.confirmModal.classList.remove('show');
    onConfirm();
  };
  els.confirmCancel.onclick = () => els.confirmModal.classList.remove('show');
}

function formatNumber(n) {
  return (n || 0).toLocaleString();
}

function formatDate(ts) {
  const d = new Date(ts);
  const now = new Date();
  const time = d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === now.toDateString()) return '今天 ' + time;
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return '昨天 ' + time;
  return d.toLocaleDateString('zh-CN') + ' ' + time;
}

// ===== 标签页切换 =====
document.querySelectorAll('.nav-item').forEach(item => {
  item.addEventListener('click', () => {
    document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    item.classList.add('active');
    $('panel-' + item.dataset.tab).classList.add('active');

    if (item.dataset.tab === 'history') loadHistory();
    if (item.dataset.tab === 'stats') loadStats();
  });
});

// ===== 设置页 =====
async function loadConfig() {
  const resp = await sendMessage({ type: 'GET_CONFIG' });
  if (resp && resp.success && resp.config) {
    const c = resp.config;
    els.apiKey.value = c.apiKey || '';
    els.baseUrl.value = c.baseUrl || '';
    els.model.value = c.model || '';
    els.sourceLang.value = c.sourceLang || 'auto';
    els.targetLang.value = c.targetLang || 'zh';
    updateLangTriggers();
  }
}

// 更新语言选择器显示
function updateLangTriggers() {
  const src = getLang(els.sourceLang.value);
  const tgt = getLang(els.targetLang.value);
  els.sourceFlag.textContent = src.flag;
  els.sourceName.textContent = src.name;
  els.targetFlag.textContent = tgt.flag;
  els.targetName.textContent = tgt.name;
}

// 渲染语言选项列表
function renderLangOptions(type, filter = '') {
  const container = type === 'source' ? els.sourceOptions : els.targetOptions;
  const currentValue = type === 'source' ? els.sourceLang.value : els.targetLang.value;
  const keyword = filter.trim().toLowerCase();

  const langs = LANGUAGES.filter(l => {
    if (type === 'target' && l.code === 'auto') return false; // 目标语言不能自动检测
    if (!keyword) return true;
    return l.name.toLowerCase().includes(keyword) || l.code.toLowerCase().includes(keyword);
  });

  container.innerHTML = langs.map(l => `
    <div class="lang-option ${l.code === currentValue ? 'selected' : ''}" data-code="${l.code}">
      <span class="option-flag">${l.flag}</span>
      <span class="option-name">${l.name}</span>
      <span class="option-code">${l.code}</span>
    </div>`).join('');

  container.querySelectorAll('.lang-option').forEach(opt => {
    opt.addEventListener('click', () => {
      const select = type === 'source' ? els.sourceLang : els.targetLang;
      select.value = opt.dataset.code;
      updateLangTriggers();
      closeAllLangMenus();
    });
  });
}

function closeAllLangMenus() {
  els.sourceDropdown.classList.remove('open');
  els.targetDropdown.classList.remove('open');
}

// 初始化语言下拉菜单
function initLangDropdowns() {
  renderLangOptions('source');
  renderLangOptions('target');

  els.sourceTrigger.addEventListener('click', (e) => {
    e.stopPropagation();
    const wasOpen = els.sourceDropdown.classList.contains('open');
    closeAllLangMenus();
    if (!wasOpen) {
      els.sourceDropdown.classList.add('open');
      renderLangOptions('source');
      els.sourceMenu.querySelector('.lang-search').focus();
    }
  });

  els.targetTrigger.addEventListener('click', (e) => {
    e.stopPropagation();
    const wasOpen = els.targetDropdown.classList.contains('open');
    closeAllLangMenus();
    if (!wasOpen) {
      els.targetDropdown.classList.add('open');
      renderLangOptions('target');
      els.targetMenu.querySelector('.lang-search').focus();
    }
  });

  document.querySelectorAll('.lang-search').forEach(input => {
    input.addEventListener('input', () => {
      renderLangOptions(input.dataset.menu, input.value);
    });
    input.addEventListener('click', e => e.stopPropagation());
  });

  document.addEventListener('click', (e) => {
    if (!els.sourceDropdown.contains(e.target) && !els.targetDropdown.contains(e.target)) {
      closeAllLangMenus();
    }
  });
}

function collectConfig() {
  return {
    apiKey: els.apiKey.value.trim(),
    baseUrl: els.baseUrl.value.trim(),
    model: els.model.value.trim(),
    sourceLang: els.sourceLang.value,
    targetLang: els.targetLang.value,
  };
}

els.btnSave.addEventListener('click', async () => {
  const config = collectConfig();
  if (!config.apiKey || !config.baseUrl || !config.model) {
    showToast('请填写完整的 API 配置', 'error');
    return;
  }
  els.btnSave.disabled = true;
  const resp = await sendMessage({ type: 'SAVE_CONFIG', config });
  els.btnSave.disabled = false;
  if (resp && resp.success) {
    showToast('设置已保存', 'success');
    setBadge('ok', '已配置');
  } else {
    showToast('保存失败', 'error');
  }
});

els.btnTest.addEventListener('click', async () => {
  const config = collectConfig();
  if (!config.apiKey || !config.baseUrl || !config.model) {
    showToast('请先填写完整的 API 配置', 'error');
    return;
  }
  els.btnTest.disabled = true;
  els.btnTest.textContent = '测试中...';
  setBadge('warning', '测试中...');
  const resp = await sendMessage({ type: 'TEST_CONNECTION', config });
  els.btnTest.disabled = false;
  els.btnTest.textContent = '测试连接';
  if (resp && resp.success) {
    setBadge('ok', '连接成功');
    showToast('API 连接成功', 'success');
  } else {
    setBadge('error', '连接失败');
    showToast(resp?.error || '连接失败', 'error');
  }
});

els.toggleApiKey.addEventListener('click', () => {
  els.apiKey.type = els.apiKey.type === 'password' ? 'text' : 'password';
});

els.swapLang.addEventListener('click', () => {
  const source = els.sourceLang.value;
  const target = els.targetLang.value;
  if (source === 'auto') {
    els.sourceLang.value = target;
    els.targetLang.value = 'zh';
  } else {
    els.sourceLang.value = target;
    els.targetLang.value = source;
  }
  updateLangTriggers();
});

function setBadge(type, text) {
  els.connectionBadge.querySelector('.badge-dot').className = 'badge-dot ' + type;
  els.badgeText.textContent = text;
}

// ===== 历史页 =====
async function loadHistory() {
  const resp = await sendMessage({ type: 'GET_HISTORY' });
  if (resp && resp.success) {
    allHistory = resp.history || [];
    renderHistory();
  }
}

function renderHistory() {
  const keyword = els.historySearch.value.trim().toLowerCase();
  const filter = els.historyFilter.value;
  const filtered = allHistory.filter(item => {
    if (filter !== 'all' && item.type !== filter) return false;
    if (!keyword) return true;
    return (item.source || '').toLowerCase().includes(keyword) ||
           (item.result || '').toLowerCase().includes(keyword);
  });

  if (filtered.length === 0) {
    els.historyList.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📚</div>
        <p>暂无翻译记录${keyword ? '，试试其他关键词' : ''}</p>
      </div>`;
    return;
  }

  els.historyList.innerHTML = filtered.map(item => {
    const isSummary = item.type === 'summary';
    const tag = isSummary ? '网页总结' : '翻译';
    const tagClass = isSummary ? 'summary' : 'translate';
    const sourceLabel = isSummary ? '网页标题' : '原文';
    const tokens = item.tokens ? `· ${formatNumber(item.tokens.total)} tokens` : '';
    const lang = isSummary ? '' : `${langName(item.sourceLang)} → ${langName(item.targetLang)}`;
    return `
      <div class="history-item" data-id="${item.id}">
        <div class="history-header">
          <span class="type-tag ${tagClass}">${tag}</span>
          <div class="history-meta">
            ${lang ? `<span>${lang}</span>` : ''}
            <span>${tokens}</span>
            <span>${formatDate(item.timestamp)}</span>
          </div>
        </div>
        <div class="history-content">
          <div class="history-text"><span class="text-label">${sourceLabel}</span>${escapeHtml(truncate(item.source, 300))}</div>
          <div class="history-text result"><span class="text-label">${isSummary ? '总结' : '译文'}</span>${escapeHtml(truncate(item.result, 300))}</div>
        </div>
        <div class="history-actions">
          <button class="mini-btn copy-btn">复制结果</button>
          <button class="mini-btn delete delete-btn">删除</button>
        </div>
      </div>`;
  }).join('');

  // 绑定按钮事件
  els.historyList.querySelectorAll('.history-item').forEach(el => {
    const id = el.dataset.id;
    el.querySelector('.copy-btn').addEventListener('click', () => {
      const item = allHistory.find(h => h.id === id);
      if (item) {
        navigator.clipboard.writeText(item.result).then(() => showToast('已复制到剪贴板', 'success'));
      }
    });
    el.querySelector('.delete-btn').addEventListener('click', () => {
      showConfirm('删除记录', '确定删除这条翻译记录吗？', async () => {
        await sendMessage({ type: 'DELETE_HISTORY', id });
        await loadHistory();
        showToast('记录已删除', 'success');
      });
    });
  });
}

function langName(code) {
  return getLang(code).name;
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
}

function truncate(str, len) {
  if (!str) return '';
  return str.length > len ? str.substring(0, len) + '...' : str;
}

els.historySearch.addEventListener('input', renderHistory);
els.historyFilter.addEventListener('change', renderHistory);

els.btnClearHistory.addEventListener('click', () => {
  showConfirm('清空历史', '确定清空所有翻译记录吗？此操作不可撤销。', async () => {
    await sendMessage({ type: 'CLEAR_HISTORY' });
    await loadHistory();
    showToast('历史已清空', 'success');
  });
});

// ===== 统计页 =====
async function loadStats() {
  const resp = await sendMessage({ type: 'GET_STATS' });
  if (resp && resp.success) {
    const s = resp.stats;
    $('statTotalTokens').textContent = formatNumber(s.totalTokens);
    $('statTranslations').textContent = formatNumber(s.translations);
    $('statSummaries').textContent = formatNumber(s.summaries);
    $('statPromptTokens').textContent = formatNumber(s.promptTokens);
    $('statCompletionTokens').textContent = formatNumber(s.completionTokens);

    const total = s.promptTokens + s.completionTokens;
    $('barPrompt').style.width = (total ? (s.promptTokens / total * 100) : 0) + '%';
    $('barCompletion').style.width = (total ? (s.completionTokens / total * 100) : 0) + '%';

    renderChart(s.byDay || {});
  }
}

function renderChart(byDay) {
  const days = [];
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    days.push({
      key,
      label: (d.getMonth() + 1) + '/' + d.getDate(),
      value: byDay[key] || 0
    });
  }

  const max = Math.max(...days.map(d => d.value), 1);
  $('usageChart').innerHTML = days.map(d => `
    <div class="chart-bar-wrapper">
      <div class="chart-bar" style="height: ${Math.max(4, (d.value / max) * 130)}px" data-tooltip="${d.value} tokens"></div>
      <span class="chart-label">${d.label}</span>
    </div>`).join('');
}

els.btnResetStats.addEventListener('click', () => {
  showConfirm('重置统计', '确定重置所有 Token 统计数据吗？历史记录不会受影响。', async () => {
    await sendMessage({ type: 'RESET_STATS' });
    await loadStats();
    showToast('统计已重置', 'success');
  });
});

// ===== 初始化 =====
initLangDropdowns();
updateLangTriggers();
loadConfig();
