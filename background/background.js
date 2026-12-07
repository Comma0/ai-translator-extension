/**
 * AI 翻译助手 - Background Service Worker
 * 负责处理 API 调用（避免 CORS）、右键菜单、消息通信
 */

// ======================== 配置与存储 ========================

const DEFAULT_CONFIG = {
  apiKey: '',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  targetLang: 'zh',
  sourceLang: 'auto'
};

// 支持的语言映射（用于生成 AI 提示词）
const LANG_NAMES = {
  auto: '自动检测',
  zh: '简体中文',
  'zh-TW': '繁体中文',
  en: '英语',
  ja: '日语',
  ko: '韩语',
  fr: '法语',
  de: '德语',
  es: '西班牙语',
  pt: '葡萄牙语',
  ru: '俄语',
  it: '意大利语',
  ar: '阿拉伯语',
  hi: '印地语',
  th: '泰语',
  vi: '越南语',
  id: '印尼语',
  tr: '土耳其语',
  nl: '荷兰语',
  pl: '波兰语'
};

function langName(code) {
  return LANG_NAMES[code] || code || '自动检测';
}

async function getConfig() {
  const stored = await chrome.storage.sync.get('aiTranslatorConfig');
  return { ...DEFAULT_CONFIG, ...(stored.aiTranslatorConfig || {}) };
}

async function saveConfig(config) {
  await chrome.storage.sync.set({ aiTranslatorConfig: config });
}

// ======================== 历史记录与统计存储 ========================

const MAX_HISTORY = 200;

const DEFAULT_STATS = {
  totalTokens: 0,
  promptTokens: 0,
  completionTokens: 0,
  translations: 0,
  summaries: 0,
  byDay: {}
};

async function getHistory() {
  const stored = await chrome.storage.local.get('aiTranslatorHistory');
  return stored.aiTranslatorHistory || [];
}

async function addHistory(entry) {
  const history = await getHistory();
  history.unshift({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    timestamp: Date.now(),
    ...entry
  });
  await chrome.storage.local.set({ aiTranslatorHistory: history.slice(0, MAX_HISTORY) });
}

async function deleteHistory(id) {
  const history = await getHistory();
  await chrome.storage.local.set({
    aiTranslatorHistory: history.filter(item => item.id !== id)
  });
}

async function clearHistory() {
  await chrome.storage.local.set({ aiTranslatorHistory: [] });
}

async function getStats() {
  const stored = await chrome.storage.local.get('aiTranslatorStats');
  return { ...DEFAULT_STATS, ...(stored.aiTranslatorStats || {}) };
}

function todayKey() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

async function recordUsage(usage) {
  if (!usage) return;
  const stats = await getStats();
  const prompt = usage.prompt_tokens || 0;
  const completion = usage.completion_tokens || 0;
  const total = usage.total_tokens != null ? usage.total_tokens : (prompt + completion);

  stats.promptTokens += prompt;
  stats.completionTokens += completion;
  stats.totalTokens += total;

  const key = todayKey();
  stats.byDay[key] = (stats.byDay[key] || 0) + total;

  await chrome.storage.local.set({ aiTranslatorStats: stats });
}

async function incrementCounter(field) {
  const stats = await getStats();
  if (field in stats) stats[field] += 1;
  await chrome.storage.local.set({ aiTranslatorStats: stats });
}

async function resetStats() {
  await chrome.storage.local.set({ aiTranslatorStats: { ...DEFAULT_STATS, byDay: {} } });
}

// ======================== OpenAI 兼容 API 客户端 ========================

/**
 * 调用 OpenAI 兼容的 chat/completions 接口
 */
async function chatCompletion(config, messages, options = {}) {
  const url = config.baseUrl.replace(/\/+$/, '') + '/chat/completions';
  const body = {
    model: config.model,
    messages: messages,
    temperature: options.temperature ?? 0.3,
    stream: false
  };
  if (options.maxTokens) {
    body.max_tokens = options.maxTokens;
  }

  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + config.apiKey
    },
    body: JSON.stringify(body)
  });

  if (!resp.ok) {
    let errMsg = 'HTTP ' + resp.status;
    try {
      const errData = await resp.json();
      errMsg = errData.error?.message || errMsg;
    } catch (e) {
      // 忽略 JSON 解析错误
    }
    throw new Error(errMsg);
  }

  const data = await resp.json();
  // 记录 Token 消耗（测试连接不记录，避免污染统计）
  if (options.recordUsage !== false && data.usage) {
    await recordUsage(data.usage);
  }
  return data.choices?.[0]?.message?.content?.trim() || '';
}

/**
 * 翻译文本
 */
async function translateText(text, config, options = {}) {
  const targetLangName = langName(config.targetLang);
  const sourceLangName = langName(config.sourceLang);

  const systemPrompt = `你是一个专业翻译引擎。请将用户提供的文本翻译为${targetLangName}。要求：
1. 仅输出翻译结果，不要包含任何解释、注释或额外说明。
2. 保持原文的格式、换行和标点风格。
3. 如果原文已经是目标语言，直接输出原文。`;

  const userPrompt = `请将以下${sourceLangName}文本翻译为${targetLangName}：\n\n${text}`;

  const result = await chatCompletion(config, [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt }
  ], { temperature: 0.2 });

  if (options.recordHistory !== false) {
    await addHistory({
      type: 'translate',
      source: text,
      result,
      sourceLang: config.sourceLang,
      targetLang: config.targetLang
    });
    await incrementCounter('translations');
  }

  return result;
}

/**
 * 批量翻译文本（合并为一次请求以提高效率）
 */
async function translateBatch(texts, config) {
  if (!texts || texts.length === 0) return [];

  const targetLangName = langName(config.targetLang);

  // 使用 JSON 数组格式进行批量翻译，便于解析
  const systemPrompt = `你是一个专业翻译引擎。请将用户提供的 JSON 数组中的每一段文本翻译为${targetLangName}。
要求：
1. 仅输出一个 JSON 数组，包含与输入相同数量的翻译结果。
2. 数组中每个元素对应输入数组中相同位置的翻译。
3. 不要输出任何 JSON 数组以外的内容。
4. 保持原文的格式风格。`;

  const userPrompt = '请翻译以下 JSON 数组中的每段文本为' + targetLangName + '，并以 JSON 数组格式输出翻译结果：\n\n' + JSON.stringify(texts);

  const result = await chatCompletion(config, [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt }
  ], { temperature: 0.2, maxTokens: 4000 });

  let results = null;
  try {
    // 尝试从结果中提取 JSON 数组
    let jsonStr = result.trim();
    // 去除可能的 markdown 代码块标记
    jsonStr = jsonStr.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
    const translated = JSON.parse(jsonStr);
    if (Array.isArray(translated)) {
      results = translated.length === texts.length
        ? translated.map(t => String(t))
        : texts.map((_, i) => String(translated[i] ?? texts[i]));
    }
  } catch (e) {
    // JSON 解析失败，回退到逐条翻译
  }

  if (!results) {
    results = [];
    for (const text of texts) {
      try {
        results.push(await translateText(text, config, { recordHistory: false }));
      } catch (e) {
        results.push(text); // 翻译失败保留原文
      }
    }
  }

  // 整页翻译记录为一条汇总历史（避免每翻译一段就产生一条记录）
  await addHistory({
    type: 'translate',
    source: texts.join('\n'),
    result: results.join('\n'),
    sourceLang: config.sourceLang,
    targetLang: config.targetLang,
    batch: true
  });
  await incrementCounter('translations');

  return results;
}

/**
 * 总结网页内容
 */
async function summarizePage(title, content, config) {
  const targetLangName = langName(config.targetLang);

  const systemPrompt = `你是一个专业的内容总结助手。请对用户提供的网页内容进行总结。要求：
1. 用${targetLangName}输出。
2. 提供一段简洁的总体摘要（2-3句话）。
3. 列出3-5个要点（用项目符号）。
4. 格式清晰易读。`;

  const userPrompt = `请总结以下网页内容：\n\n标题：${title}\n\n正文内容：\n${content}`;

  const result = await chatCompletion(config, [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt }
  ], { temperature: 0.4, maxTokens: 2000 });

  await addHistory({
    type: 'summary',
    source: title,
    result,
    sourceLang: config.sourceLang,
    targetLang: config.targetLang
  });
  await incrementCounter('summaries');

  return result;
}

// ======================== 右键菜单 ========================

chrome.runtime.onInstalled.addListener(() => {
  // 划词翻译
  chrome.contextMenus.create({
    id: 'translate-selection',
    title: '翻译选中文字',
    contexts: ['selection']
  });
  // 全页面翻译
  chrome.contextMenus.create({
    id: 'translate-page',
    title: '翻译整个页面',
    contexts: ['page']
  });
  // 网页总结
  chrome.contextMenus.create({
    id: 'summarize-page',
    title: '总结网页内容',
    contexts: ['page']
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab || !tab.id) return;
  const config = await getConfig();

  if (info.menuItemId === 'translate-selection') {
    chrome.tabs.sendMessage(tab.id, { type: 'TRANSLATE_SELECTION', text: info.selectionText });
  } else if (info.menuItemId === 'translate-page') {
    chrome.tabs.sendMessage(tab.id, { type: 'TRANSLATE_PAGE' });
  } else if (info.menuItemId === 'summarize-page') {
    chrome.tabs.sendMessage(tab.id, { type: 'SUMMARIZE_PAGE' });
  }
});

// ======================== 消息处理 ========================

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  (async () => {
    try {
      const config = await getConfig();

      if (request.type === 'GET_CONFIG') {
        sendResponse({ success: true, config });
        return;
      }

      if (request.type === 'SAVE_CONFIG') {
        await saveConfig(request.config);
        sendResponse({ success: true });
        return;
      }

      if (request.type === 'TEST_CONNECTION') {
        const testConfig = request.config || config;
        const result = await chatCompletion(testConfig, [
          { role: 'user', content: '请回复"连接成功"四个字。' }
        ], { temperature: 0, maxTokens: 20, recordUsage: false });
        sendResponse({ success: true, message: result });
        return;
      }

      if (request.type === 'API_TRANSLATE') {
        const result = await translateText(request.text, config);
        sendResponse({ success: true, translation: result });
        return;
      }

      if (request.type === 'API_TRANSLATE_BATCH') {
        const results = await translateBatch(request.texts, config);
        sendResponse({ success: true, translations: results });
        return;
      }

      if (request.type === 'API_SUMMARIZE') {
        const result = await summarizePage(request.title, request.content, config);
        sendResponse({ success: true, summary: result });
        return;
      }

      // ===== 管理面板相关 =====
      if (request.type === 'GET_HISTORY') {
        const history = await getHistory();
        sendResponse({ success: true, history });
        return;
      }

      if (request.type === 'DELETE_HISTORY') {
        await deleteHistory(request.id);
        sendResponse({ success: true });
        return;
      }

      if (request.type === 'CLEAR_HISTORY') {
        await clearHistory();
        sendResponse({ success: true });
        return;
      }

      if (request.type === 'GET_STATS') {
        const stats = await getStats();
        sendResponse({ success: true, stats });
        return;
      }

      if (request.type === 'RESET_STATS') {
        await resetStats();
        sendResponse({ success: true });
        return;
      }

      sendResponse({ success: false, error: '未知消息类型: ' + request.type });
    } catch (err) {
      console.error('[AI翻译助手] 后台错误:', err);
      sendResponse({ success: false, error: err.message || String(err) });
    }
  })();
  return true; // 保持消息通道开放用于异步响应
});
