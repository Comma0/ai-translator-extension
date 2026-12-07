/**
 * AI 翻译助手 - Content Script
 * 负责网页交互：划词翻译、全页面翻译、网页总结
 */

(function () {
  'use strict';

  // 防止重复注入
  if (window.__aiTranslatorInjected) return;
  window.__aiTranslatorInjected = true;

  // ======================== 工具函数 ========================

  function sendMessage(message) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(message, (response) => {
        resolve(response);
      });
    });
  }

  // 创建唯一 ID
  let idCounter = 0;
  function uid() {
    return 'ait-' + (++idCounter);
  }

  // ======================== 全局状态 ========================

  let isTranslatingPage = false;
  let pageTranslated = false;

  // ======================== 划词翻译 ========================

  let selectionButton = null;
  let selectionPopup = null;
  let debounceTimer = null;

  /**
   * 获取选中的文本及位置
   */
  function getSelectionInfo() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    const text = sel.toString().trim();
    if (!text || text.length < 1) return null;
    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return null;
    return { text, rect };
  }

  /**
   * 显示翻译按钮
   */
  function showSelectionButton(selInfo) {
    hideSelectionButton();

    selectionButton = document.createElement('div');
    selectionButton.className = 'ait-selection-btn';
    selectionButton.textContent = '译';
    selectionButton.title = 'AI 翻译选中文字';

    // 定位在选区右上方
    const top = selInfo.rect.top + window.scrollY - 36;
    const left = selInfo.rect.right + window.scrollX - 20;

    selectionButton.style.top = Math.max(0, top) + 'px';
    selectionButton.style.left = left + 'px';

    selectionButton.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      doTranslateSelection(selInfo.text);
      hideSelectionButton();
    });

    document.body.appendChild(selectionButton);
  }

  function hideSelectionButton() {
    if (selectionButton) {
      selectionButton.remove();
      selectionButton = null;
    }
  }

  /**
   * 执行划词翻译
   */
  async function doTranslateSelection(text) {
    showResultPopup('翻译中...', null, true);

    const resp = await sendMessage({ type: 'API_TRANSLATE', text });

    if (resp && resp.success) {
      showResultPopup(resp.translation, text, false);
    } else {
      showResultPopup('翻译失败：' + (resp?.error || '未知错误'), text, false, true);
    }
  }

  /**
   * 显示翻译结果弹窗
   */
  function showResultPopup(content, original, isLoading, isError) {
    hideResultPopup();

    selectionPopup = document.createElement('div');
    selectionPopup.className = 'ait-result-popup';
    if (isError) selectionPopup.classList.add('ait-error');

    // 构建内容
    const header = document.createElement('div');
    header.className = 'ait-result-header';
    header.textContent = isLoading ? '⏳ 翻译中' : (isError ? '❌ 错误' : '✅ 翻译结果');
    selectionPopup.appendChild(header);

    const body = document.createElement('div');
    body.className = 'ait-result-body';
    body.textContent = content;
    selectionPopup.appendChild(body);

    // 原文（可折叠）
    if (original && !isLoading) {
      const origSection = document.createElement('div');
      origSection.className = 'ait-result-orig';
      const origLabel = document.createElement('div');
      origLabel.className = 'ait-orig-label';
      origLabel.textContent = '原文';
      origSection.appendChild(origLabel);
      const origText = document.createElement('div');
      origText.className = 'ait-orig-text';
      origText.textContent = original;
      origSection.appendChild(origText);
      selectionPopup.appendChild(origSection);
    }

    // 操作按钮
    if (!isLoading) {
      const actions = document.createElement('div');
      actions.className = 'ait-result-actions';

      const copyBtn = document.createElement('button');
      copyBtn.className = 'ait-action-btn';
      copyBtn.textContent = '复制';
      copyBtn.addEventListener('click', () => {
        navigator.clipboard.writeText(content).then(() => {
          copyBtn.textContent = '已复制 ✓';
          setTimeout(() => (copyBtn.textContent = '复制'), 1500);
        });
      });
      actions.appendChild(copyBtn);

      const closeBtn = document.createElement('button');
      closeBtn.className = 'ait-action-btn ait-close-btn';
      closeBtn.textContent = '关闭';
      closeBtn.addEventListener('click', hideResultPopup);
      actions.appendChild(closeBtn);

      selectionPopup.appendChild(actions);
    }

    // 定位
    const selInfo = getSelectionInfo();
    let top, left;
    if (selInfo) {
      top = selInfo.rect.bottom + window.scrollY + 8;
      left = selInfo.rect.left + window.scrollX;
    } else {
      top = window.scrollY + 80;
      left = window.innerWidth / 2 - 170 + window.scrollX;
    }

    // 防止溢出视口
    selectionPopup.style.top = top + 'px';
    selectionPopup.style.left = '0px';
    selectionPopup.style.opacity = '0';
    document.body.appendChild(selectionPopup);

    // 调整位置防止溢出
    requestAnimationFrame(() => {
      const popupRect = selectionPopup.getBoundingClientRect();
      const scrollX = window.scrollX;
      const scrollY = window.scrollY;
      let adjLeft = left;
      if (adjLeft + popupRect.width > window.innerWidth + scrollX - 8) {
        adjLeft = window.innerWidth + scrollX - popupRect.width - 8;
      }
      if (adjLeft < scrollX + 8) adjLeft = scrollX + 8;

      let adjTop = top;
      if (popupRect.height > window.innerHeight - 16) {
        adjTop = scrollY + 8;
      } else if (adjTop + popupRect.height > window.innerHeight + scrollY - 8) {
        adjTop = window.innerHeight + scrollY - popupRect.height - 8;
      }

      selectionPopup.style.top = adjTop + 'px';
      selectionPopup.style.left = adjLeft + 'px';
      selectionPopup.style.opacity = '1';
    });
  }

  function hideResultPopup() {
    if (selectionPopup) {
      selectionPopup.remove();
      selectionPopup = null;
    }
  }

  /**
   * 监听选中事件
   */
  document.addEventListener('mouseup', (e) => {
    clearTimeout(debounceTimer);
    const clickTarget = e.target;
    debounceTimer = setTimeout(() => {
      // 如果点击的是弹窗内部，不处理
      if (selectionPopup && selectionPopup.contains(clickTarget)) return;
      if (selectionButton && selectionButton.contains(clickTarget)) return;

      const selInfo = getSelectionInfo();
      if (selInfo && selInfo.text.length >= 1) {
        showSelectionButton(selInfo);
      } else {
        hideSelectionButton();
      }
    }, 200);
  });

  // 点击空白处隐藏弹窗
  document.addEventListener('mousedown', (e) => {
    if (selectionPopup && !selectionPopup.contains(e.target)) {
      hideResultPopup();
    }
    if (selectionButton && !selectionButton.contains(e.target)) {
      const selInfo = getSelectionInfo();
      if (!selInfo) hideSelectionButton();
    }
  });

  // 滚动时隐藏按钮
  window.addEventListener('scroll', () => {
    hideSelectionButton();
  }, { passive: true });

  // ======================== 全页面翻译 ========================

  /**
   * 判断元素是否可见
   */
  function isVisible(el) {
    if (!el || !el.getClientRects().length) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    if (parseFloat(style.opacity) === 0) return false;
    return true;
  }

  /**
   * 判断节点是否在视口附近
   */
  function isNearViewport(el) {
    const rect = el.getBoundingClientRect();
    const margin = window.innerHeight * 2;
    return rect.bottom > -margin && rect.top < window.innerHeight + margin;
  }

  /**
   * 收集页面中需要翻译的文本节点
   */
  function collectTextNodes(root) {
    const nodes = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const text = node.nodeValue.trim();
        if (text.length < 2) return NodeFilter.FILTER_REJECT;

        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;

        // 排除不需要翻译的标签
        const skipTags = new Set([
          'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'SELECT',
          'OPTION', 'CODE', 'PRE', 'KBD', 'SAMP', 'VAR', 'BUTTON'
        ]);
        if (skipTags.has(parent.tagName)) return NodeFilter.FILTER_REJECT;

        // 排除我们的 UI 元素
        if (parent.closest('[class^="ait-"]')) return NodeFilter.FILTER_REJECT;
        if (parent.closest('.ait-panel')) return NodeFilter.FILTER_REJECT;

        // 排除不可见元素
        if (!isVisible(parent)) return NodeFilter.FILTER_REJECT;

        // 排除 contenteditable
        if (parent.isContentEditable) return NodeFilter.FILTER_REJECT;

        // 排除纯数字或符号
        if (/^[\d\s\p{P}]+$/u.test(text)) return NodeFilter.FILTER_REJECT;

        return NodeFilter.FILTER_ACCEPT;
      }
    });

    while (walker.nextNode()) {
      nodes.push(walker.currentNode);
    }
    return nodes;
  }

  /**
   * 全页面翻译
   */
  async function translateFullPage() {
    if (isTranslatingPage) {
      showToastInPage('正在翻译中，请稍候...', 'info');
      return;
    }

    const config = await getConfig();
    if (!config.apiKey || !config.baseUrl || !config.model) {
      showToastInPage('请先在插件设置中配置 API Key、BaseUrl 和模型', 'error');
      return;
    }

    isTranslatingPage = true;
    showTranslationProgress('正在分析页面...');

    try {
      // 如果已经翻译过，先恢复
      if (pageTranslated) {
        restoreOriginalText();
      }

      // 收集文本节点
      const textNodes = collectTextNodes(document.body);
      if (textNodes.length === 0) {
        showTranslationProgress('未找到可翻译的文本', null, true);
        return;
      }

      // 准备翻译数据
      const translatable = [];
      const nodeMap = []; // [node, originalText]

      for (const node of textNodes) {
        const text = node.nodeValue.trim();
        if (text) {
          translatable.push(text);
          nodeMap.push({ node, original: node.nodeValue });
        }
      }

      showTranslationProgress('正在翻译 ' + translatable.length + ' 段文本 (0%)');

      // 分批翻译
      const batchSize = 30;
      let translatedCount = 0;
      const results = new Array(translatable.length);

      for (let i = 0; i < translatable.length; i += batchSize) {
        const batch = translatable.slice(i, i + batchSize);
        const batchResults = await sendMessage({ type: 'API_TRANSLATE_BATCH', texts: batch });

        if (!batchResults || !batchResults.success) {
          throw new Error(batchResults?.error || '批量翻译失败');
        }

        for (let j = 0; j < batchResults.translations.length; j++) {
          results[i + j] = batchResults.translations[j];
        }

        translatedCount += batch.length;
        const pct = Math.round((translatedCount / translatable.length) * 100);
        showTranslationProgress('正在翻译 ' + pct + '% (' + translatedCount + '/' + translatable.length + ')');

        // 逐批应用翻译结果
        for (let j = 0; j < batch.length; j++) {
          const idx = i + j;
          const { node } = nodeMap[idx];
          const translated = results[idx];
          if (translated && node) {
            // 保存原始文本用于恢复（Text 节点无 dataset，用 Map）
            if (!originalTextMap.has(node)) {
              originalTextMap.set(node, node.nodeValue);
            }
            // 替换文本，保留首尾空白
            const leadingSpace = node.nodeValue.match(/^\s*/)[0];
            const trailingSpace = node.nodeValue.match(/\s*$/)[0];
            node.nodeValue = leadingSpace + translated + trailingSpace;
          }
        }
      }

      pageTranslated = true;
      showTranslationProgress('翻译完成！共翻译 ' + translatable.length + ' 段文本', 'success');

      // 显示恢复按钮
      showRestoreButton();

    } catch (err) {
      showTranslationProgress('翻译失败: ' + err.message, 'error', true);
    } finally {
      isTranslatingPage = false;
    }
  }

  // 使用 Map 存储原始文本（Text 节点无 dataset，需用 Map 保存）
  const originalTextMap = new Map();

  /**
   * 恢复原文
   */
  function restoreOriginalText() {
    originalTextMap.forEach((original, node) => {
      if (node && node.parentNode) {
        node.nodeValue = original;
      }
    });
    originalTextMap.clear();
    pageTranslated = false;
    hideRestoreButton();
    showToastInPage('已恢复原文', 'info');
  }

  // ======================== 网页总结 ========================

  /**
   * 提取网页正文内容
   */
  function extractPageContent() {
    // 尝试使用 Readability 类似的简化逻辑
    const title = document.title || '';

    // 移除不需要的元素
    const clone = document.body.cloneNode(true);
    const removeSelectors = [
      'script', 'style', 'noscript', 'iframe', 'nav', 'footer', 'header',
      '.ait-panel', '.ait-selection-btn', '.ait-result-popup', '.ait-toast',
      '[class^="ait-"]', '[aria-hidden="true"]'
    ];
    removeSelectors.forEach(sel => {
      clone.querySelectorAll(sel).forEach(el => el.remove());
    });

    // 提取文本
    let content = '';
    const paragraphs = clone.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li, article, section, div');
    const seen = new Set();

    for (const p of paragraphs) {
      // 只取直接文本，不取子元素已包含的
      const text = Array.from(p.childNodes)
        .filter(n => n.nodeType === Node.TEXT_NODE)
        .map(n => n.nodeValue.trim())
        .filter(t => t.length > 0)
        .join(' ');

      if (text && text.length > 10 && !seen.has(text)) {
        seen.add(text);
        content += text + '\n';
      }
    }

    // 如果提取内容太少，回退到全文
    if (content.length < 100) {
      content = clone.innerText || clone.textContent || '';
    }

    // 限制长度，避免超出 token 限制
    const maxLen = 8000;
    if (content.length > maxLen) {
      content = content.substring(0, maxLen) + '\n...(内容已截断)';
    }

    return { title, content };
  }

  /**
   * 总结网页
   */
  async function summarizePage() {
    const config = await getConfig();
    if (!config.apiKey || !config.baseUrl || !config.model) {
      showToastInPage('请先在插件设置中配置 API Key、BaseUrl 和模型', 'error');
      return;
    }

    showSummaryPanel('正在提取网页内容并总结...', null, true);

    try {
      const { title, content } = extractPageContent();
      if (!content || content.trim().length < 20) {
        showSummaryPanel('未能提取到足够的网页内容', null, false, true);
        return;
      }

      const resp = await sendMessage({ type: 'API_SUMMARIZE', title, content });

      if (resp && resp.success) {
        showSummaryPanel(resp.summary, { title, content }, false);
      } else {
        showSummaryPanel('总结失败：' + (resp?.error || '未知错误'), null, false, true);
      }
    } catch (err) {
      showSummaryPanel('总结失败: ' + err.message, null, false, true);
    }
  }

  // ======================== UI 组件 ========================

  /**
   * 页面内 Toast
   */
  function showToastInPage(message, type) {
    let toast = document.querySelector('.ait-toast');
    if (toast) toast.remove();

    toast = document.createElement('div');
    toast.className = 'ait-toast ait-toast-' + (type || 'info');
    toast.textContent = message;
    document.body.appendChild(toast);

    requestAnimationFrame(() => toast.classList.add('ait-show'));
    setTimeout(() => {
      toast.classList.remove('ait-show');
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }

  /**
   * 翻译进度提示
   */
  let progressEl = null;
  function showTranslationProgress(text, type, autoHide) {
    if (progressEl) progressEl.remove();

    progressEl = document.createElement('div');
    progressEl.className = 'ait-progress';
    if (type === 'success') progressEl.classList.add('ait-success');
    if (type === 'error') progressEl.classList.add('ait-error');

    const spinner = type !== 'success' && type !== 'error'
      ? '<span class="ait-spinner"></span>'
      : (type === 'success' ? '✅' : '❌');

    progressEl.innerHTML = spinner + '<span>' + text + '</span>';
    document.body.appendChild(progressEl);

    if (type === 'success' || type === 'error' || autoHide) {
      setTimeout(() => {
        if (progressEl) {
          progressEl.classList.add('ait-hide');
          setTimeout(() => {
            if (progressEl) { progressEl.remove(); progressEl = null; }
          }, 300);
        }
      }, type === 'error' ? 5000 : 2500);
    }
  }

  /**
   * 显示恢复原文按钮
   */
  let restoreBtn = null;
  function showRestoreButton() {
    hideRestoreButton();
    restoreBtn = document.createElement('div');
    restoreBtn.className = 'ait-restore-btn';
    restoreBtn.innerHTML = '↩ 恢复原文';
    restoreBtn.addEventListener('click', restoreOriginalText);
    document.body.appendChild(restoreBtn);
  }

  function hideRestoreButton() {
    if (restoreBtn) { restoreBtn.remove(); restoreBtn = null; }
  }

  /**
   * 总结面板
   */
  let summaryPanel = null;
  function showSummaryPanel(content, source, isLoading, isError) {
    hideSummaryPanel();

    summaryPanel = document.createElement('div');
    summaryPanel.className = 'ait-panel';
    if (isError) summaryPanel.classList.add('ait-panel-error');

    // 遮罩
    const overlay = document.createElement('div');
    overlay.className = 'ait-overlay';

    // 面板内容
    const panelBox = document.createElement('div');
    panelBox.className = 'ait-panel-box';

    // 标题栏
    const header = document.createElement('div');
    header.className = 'ait-panel-header';
    header.innerHTML = '<span class="ait-panel-title">📋 网页总结</span>';
    const closeBtn = document.createElement('button');
    closeBtn.className = 'ait-panel-close';
    closeBtn.innerHTML = '✕';
    closeBtn.addEventListener('click', hideSummaryPanel);
    header.appendChild(closeBtn);
    panelBox.appendChild(header);

    // 内容区
    const body = document.createElement('div');
    body.className = 'ait-panel-body';
    if (isLoading) {
      body.innerHTML = '<div class="ait-loading"><span class="ait-spinner ait-spinner-lg"></span><p>' + content + '</p></div>';
    } else {
      // 渲染 Markdown 简易格式
      const rendered = renderSimpleMarkdown(content);
      body.innerHTML = rendered;

      // 网页标题
      if (source && source.title) {
        const titleEl = document.createElement('div');
        titleEl.className = 'ait-panel-source';
        titleEl.textContent = '来源: ' + source.title;
        body.insertBefore(titleEl, body.firstChild);
      }
    }
    panelBox.appendChild(body);

    // 底部操作
    if (!isLoading && !isError) {
      const footer = document.createElement('div');
      footer.className = 'ait-panel-footer';
      const copyBtn = document.createElement('button');
      copyBtn.className = 'ait-panel-btn';
      copyBtn.textContent = '复制总结';
      copyBtn.addEventListener('click', () => {
        navigator.clipboard.writeText(content).then(() => {
          copyBtn.textContent = '已复制 ✓';
          setTimeout(() => (copyBtn.textContent = '复制总结'), 1500);
        });
      });
      footer.appendChild(copyBtn);
      panelBox.appendChild(footer);
    }

    overlay.appendChild(panelBox);
    summaryPanel.appendChild(overlay);
    document.body.appendChild(summaryPanel);

    // 点击遮罩关闭
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) hideSummaryPanel();
    });
  }

  function hideSummaryPanel() {
    if (summaryPanel) { summaryPanel.remove(); summaryPanel = null; }
  }

  /**
   * 简易 Markdown 渲染
   */
  function renderSimpleMarkdown(text) {
    if (!text) return '';
    // 转义 HTML
    let html = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    // 标题
    html = html.replace(/^### (.+)$/gm, '<h4>$1</h4>');
    html = html.replace(/^## (.+)$/gm, '<h3>$1</h3>');
    html = html.replace(/^# (.+)$/gm, '<h2>$1</h2>');

    // 加粗
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

    // 列表项
    html = html.replace(/^[\-\*•] (.+)$/gm, '<li>$1</li>');
    html = html.replace(/(<li>.*<\/li>\n?)+/g, (m) => '<ul>' + m + '</ul>');

    // 数字列表
    html = html.replace(/^\d+\. (.+)$/gm, '<li>$1</li>');

    // 段落（连续非标签行）
    html = html.split('\n').map(line => {
      const trimmed = line.trim();
      if (!trimmed) return '';
      if (/^<(h\d|ul|ol|li|strong|div|p)/.test(trimmed) || /^<\/(h\d|ul|ol|li|strong|div|p)/.test(trimmed)) {
        return line;
      }
      return '<p>' + trimmed + '</p>';
    }).join('\n');

    return html;
  }

  /**
   * 获取配置
   */
  async function getConfig() {
    const resp = await sendMessage({ type: 'GET_CONFIG' });
    if (resp && resp.success) return resp.config;
    return {};
  }

  // ======================== 消息监听 ========================

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.type === 'TRANSLATE_SELECTION') {
      doTranslateSelection(request.text);
      sendResponse({ success: true });
    } else if (request.type === 'TRANSLATE_PAGE') {
      translateFullPage();
      sendResponse({ success: true });
    } else if (request.type === 'SUMMARIZE_PAGE') {
      summarizePage();
      sendResponse({ success: true });
    }
    return true;
  });

  // ======================== ESC 键关闭 ========================
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      hideResultPopup();
      hideSummaryPanel();
      hideSelectionButton();
    }
  });

})();
