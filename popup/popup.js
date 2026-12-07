/**
 * AI 翻译助手 - Popup 逻辑
 */

// ======================== DOM 元素引用 ========================
const $ = (id) => document.getElementById(id);
const els = {
  toggleSettings: $('toggleSettings'),
  settingsPanel: $('settingsPanel'),
  apiKey: $('apiKey'),
  baseUrl: $('baseUrl'),
  model: $('model'),
  targetLang: $('targetLang'),
  sourceLang: $('sourceLang'),
  btnSave: $('btnSave'),
  btnTest: $('btnTest'),
  btnTranslatePage: $('btnTranslatePage'),
  btnSummarizePage: $('btnSummarizePage'),
  statusDot: $('statusDot'),
  statusText: $('statusText'),
  toggleApiKey: $('toggleApiKey'),
  btnDashboard: $('btnDashboard'),
  sourceLang: $('sourceLang'),
  targetLang: $('targetLang'),
  sourceFlag: $('sourceFlag'),
  targetFlag: $('targetFlag'),
  swapLang: $('swapLang'),
};

// 语言旗帜映射
const LANG_FLAGS = {
  auto: '🔍', zh: '🇨🇳', 'zh-TW': '🇹🇼', en: '🇬🇧', ja: '🇯🇵', ko: '🇰🇷',
  fr: '🇫🇷', de: '🇩🇪', es: '🇪🇸', pt: '🇵🇹', ru: '🇷🇺', it: '🇮🇹',
  ar: '🇸🇦', hi: '🇮🇳', th: '🇹🇭', vi: '🇻🇳', id: '🇮🇩', tr: '🇹🇷',
  nl: '🇳🇱', pl: '🇵🇱'
};

function updateFlags() {
  els.sourceFlag.textContent = LANG_FLAGS[els.sourceLang.value] || '🔍';
  els.targetFlag.textContent = LANG_FLAGS[els.targetLang.value] || '🌐';
}

// ======================== Toast 提示 ========================
function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = 'toast ' + type;
  toast.textContent = message;
  document.body.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('show'));
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 2500);
}

// ======================== 消息通信 ========================
function sendMessage(message) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(message, (response) => {
      resolve(response);
    });
  });
}

// ======================== 加载配置 ========================
async function loadConfig() {
  const resp = await sendMessage({ type: 'GET_CONFIG' });
  if (resp && resp.success && resp.config) {
    const c = resp.config;
    els.apiKey.value = c.apiKey || '';
    els.baseUrl.value = c.baseUrl || '';
    els.model.value = c.model || '';
    els.targetLang.value = c.targetLang || 'zh';
    els.sourceLang.value = c.sourceLang || 'auto';
    updateFlags();
    updateStatus();
  }
}

// ======================== 更新状态 ========================
function updateStatus() {
  const apiKey = els.apiKey.value.trim();
  const baseUrl = els.baseUrl.value.trim();
  const model = els.model.value.trim();

  if (apiKey && baseUrl && model) {
    els.statusDot.className = 'status-dot ok';
    els.statusText.textContent = '已配置 (' + model + ')';
  } else {
    els.statusDot.className = 'status-dot warning';
    els.statusText.textContent = '未完成配置';
  }
}

// ======================== 收集配置 ========================
function collectConfig() {
  return {
    apiKey: els.apiKey.value.trim(),
    baseUrl: els.baseUrl.value.trim(),
    model: els.model.value.trim(),
    targetLang: els.targetLang.value,
    sourceLang: els.sourceLang.value,
  };
}

// ======================== 保存配置 ========================
els.btnSave.addEventListener('click', async () => {
  const config = collectConfig();
  if (!config.apiKey) {
    showToast('请填写 API Key', 'error');
    return;
  }
  if (!config.baseUrl) {
    showToast('请填写 Base URL', 'error');
    return;
  }
  if (!config.model) {
    showToast('请填写模型名称', 'error');
    return;
  }

  els.btnSave.disabled = true;
  els.btnSave.textContent = '保存中...';
  const resp = await sendMessage({ type: 'SAVE_CONFIG', config });
  els.btnSave.disabled = false;
  els.btnSave.textContent = '保存设置';

  if (resp && resp.success) {
    showToast('设置已保存', 'success');
    updateStatus();
  } else {
    showToast('保存失败', 'error');
  }
});

// ======================== 测试连接 ========================
els.btnTest.addEventListener('click', async () => {
  const config = collectConfig();
  if (!config.apiKey || !config.baseUrl || !config.model) {
    showToast('请先填写完整配置', 'error');
    return;
  }

  els.btnTest.disabled = true;
  els.btnTest.textContent = '测试中...';
  els.statusDot.className = 'status-dot warning';
  els.statusText.textContent = '测试连接中...';

  const resp = await sendMessage({ type: 'TEST_CONNECTION', config });

  els.btnTest.disabled = false;
  els.btnTest.textContent = '测试连接';

  if (resp && resp.success) {
    els.statusDot.className = 'status-dot ok';
    els.statusText.textContent = '连接成功';
    showToast('连接成功！模型可用', 'success');
  } else {
    els.statusDot.className = 'status-dot error';
    els.statusText.textContent = '连接失败';
    showToast(resp?.error || '连接失败', 'error');
  }
});

// ======================== 快捷操作 ========================
async function sendToActiveTab(message) {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) {
      showToast('无法获取当前标签页', 'error');
      return;
    }
    // 确保内容脚本已注入
    try {
      await chrome.tabs.sendMessage(tab.id, message);
    } catch (e) {
      // 内容脚本可能未加载（如 chrome:// 页面），尝试注入
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['content/content.js']
        });
        await chrome.tabs.sendMessage(tab.id, message);
      } catch (e2) {
        showToast('当前页面不支持此操作', 'error');
      }
    }
  } catch (e) {
    showToast('操作失败: ' + e.message, 'error');
  }
}

els.btnDashboard.addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
  window.close();
});

els.btnTranslatePage.addEventListener('click', () => {
  sendToActiveTab({ type: 'TRANSLATE_PAGE' });
  window.close();
});

els.btnSummarizePage.addEventListener('click', () => {
  sendToActiveTab({ type: 'SUMMARIZE_PAGE' });
  window.close();
});

// ======================== 设置面板切换 ========================
els.toggleSettings.addEventListener('click', () => {
  els.settingsPanel.classList.toggle('show');
  els.toggleSettings.classList.toggle('active');
});

// ======================== 显示/隐藏 API Key ========================
els.toggleApiKey.addEventListener('click', () => {
  const input = els.apiKey;
  if (input.type === 'password') {
    input.type = 'text';
  } else {
    input.type = 'password';
  }
});

// ======================== 语言选择事件 ========================
els.sourceLang.addEventListener('change', updateFlags);
els.targetLang.addEventListener('change', updateFlags);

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
  updateFlags();
});

// ======================== 输入时更新状态 ========================
['apiKey', 'baseUrl', 'model'].forEach(id => {
  els[id].addEventListener('input', updateStatus);
});

// ======================== 初始化 ========================
loadConfig();
