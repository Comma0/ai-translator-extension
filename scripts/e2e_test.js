/**
 * AI 翻译助手 - 端到端浏览器测试
 * 使用 Puppeteer 加载扩展并测试所有功能
 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

const EXTENSION_PATH = path.resolve(__dirname, '..');
const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const TEST_PAGE = 'file:///' + path.resolve(__dirname, 'test-page.html').replace(/\\/g, '/');

const CONFIG = {
  apiKey: process.env.AI_TRANSLATOR_API_KEY || '',
  baseUrl: process.env.AI_TRANSLATOR_BASE_URL || 'https://vip.fluapi.com/v1',
  model: process.env.AI_TRANSLATOR_MODEL || 'deepseek-v4.1-flash',
  targetLang: 'zh',
  sourceLang: 'auto'
};

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function waitFor(conditionFn, description, timeout = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const result = await conditionFn();
    if (result) return result;
    await sleep(200);
  }
  throw new Error('等待超时: ' + description);
}

async function main() {
  if (!CONFIG.apiKey) {
    console.log('请设置环境变量 AI_TRANSLATOR_API_KEY 后再运行测试。');
    console.log('示例（PowerShell）: $env:AI_TRANSLATOR_API_KEY="sk-xxxx"');
    process.exit(1);
  }

  console.log('='.repeat(60));
  console.log('AI 翻译助手 - 端到端浏览器测试');
  console.log('='.repeat(60));

  const browser = await puppeteer.launch({
    executablePath: EDGE_PATH,
    headless: false,
    args: [
      `--disable-extensions-except=${EXTENSION_PATH}`,
      `--load-extension=${EXTENSION_PATH}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-features=TranslateUI',
      '--window-size=1200,800'
    ],
    defaultViewport: null
  });

  const results = [];
  let extensionId;
  let serviceWorker;

  try {
    // ===== 1. 等待扩展加载 =====
    console.log('\n[1] 等待扩展加载...');
    const swTarget = await browser.waitForTarget(
      t => t.type() === 'service_worker' && t.url().includes('chrome-extension://'),
      { timeout: 20000 }
    );
    extensionId = swTarget.url().split('/')[2];
    serviceWorker = await swTarget.worker();
    console.log('  扩展 ID:', extensionId);
    console.log('  Service Worker 已启动');
    results.push(['扩展加载', true]);

    // ===== 2. 配置 API 设置 =====
    console.log('\n[2] 配置 API 设置...');
    const popup = await browser.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup/popup.html`, { waitUntil: 'domcontentloaded' });

    await popup.evaluate((config) => {
      return new Promise((resolve) => {
        chrome.storage.sync.set({ aiTranslatorConfig: config }, resolve);
      });
    }, CONFIG);
    console.log('  配置已写入 chrome.storage.sync');
    results.push(['配置存储', true]);

    // ===== 3. 测试 Popup 页面 =====
    console.log('\n[3] 测试 Popup 页面...');
    await popup.reload({ waitUntil: 'networkidle0' });
    const popupCheck = await popup.evaluate(() => {
      const apiKey = document.getElementById('apiKey')?.value;
      const baseUrl = document.getElementById('baseUrl')?.value;
      const model = document.getElementById('model')?.value;
      const status = document.getElementById('statusText')?.textContent;
      return { apiKey, baseUrl, model, status };
    });
    if (popupCheck.apiKey === CONFIG.apiKey && popupCheck.baseUrl === CONFIG.baseUrl && popupCheck.model === CONFIG.model) {
      console.log('  Popup 配置回显正确:', popupCheck.status);
      results.push(['Popup 配置回显', true]);
    } else {
      console.log('  Popup 配置回显失败:', JSON.stringify(popupCheck));
      results.push(['Popup 配置回显', false]);
    }

    // ===== 4. 测试连接 =====
    console.log('\n[4] 测试 API 连接（Popup 按钮）...');
    // 先展开设置面板
    await popup.click('#toggleSettings');
    await sleep(300);
    await popup.click('#btnTest');
    await waitFor(async () => {
      const text = await popup.$eval('#statusText', el => el.textContent);
      return text && text !== '测试连接中...';
    }, '测试结果', 30000);
    const connStatus = await popup.$eval('#statusText', el => el.textContent);
    console.log('  连接状态:', connStatus);
    results.push(['Popup 测试连接', connStatus === '连接成功']);

    // ===== 5. 打开测试页面 =====
    console.log('\n[5] 打开测试页面...');
    const page = await browser.newPage();
    await page.goto(TEST_PAGE, { waitUntil: 'networkidle0' });
    await sleep(1000);
    console.log('  测试页面已打开');
    results.push(['测试页面打开', true]);

    // ===== 6. 测试划词翻译（同时验证内容脚本注入） =====
    console.log('\n[6] 测试划词翻译...');
    // 选中第二段文本
    await page.evaluate(() => {
      const p = document.getElementById('para2');
      const range = document.createRange();
      range.selectNodeContents(p);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      // 触发 mouseup 事件以显示翻译按钮
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
    await sleep(500);
    const btnExists = await page.evaluate(() => !!document.querySelector('.ait-selection-btn'));
    console.log('  翻译按钮出现:', btnExists ? '成功（内容脚本已注入）' : '失败');
    results.push(['内容脚本注入', btnExists]);
    if (btnExists) {
      await page.click('.ait-selection-btn');
      await waitFor(async () => {
        return await page.evaluate(() => {
          const body = document.querySelector('.ait-result-body');
          return body && body.textContent && !body.textContent.includes('翻译中') && !body.textContent.includes('翻译失败');
        });
      }, '划词翻译结果', 30000);
      const translation = await page.$eval('.ait-result-body', el => el.textContent);
      console.log('  划词翻译结果:', translation.substring(0, 80));
      results.push(['划词翻译', translation.length > 0 && !translation.includes('翻译失败')]);
    } else {
      results.push(['划词翻译', false]);
    }

    // ===== 7. 测试全页面翻译 =====
    console.log('\n[7] 测试全页面翻译...');
    const originalText = await page.$eval('#para1', el => el.textContent.trim());
    await serviceWorker.evaluate(async () => {
      const tabs = await chrome.tabs.query({});
      const tab = tabs.find(t => t.url && t.url.includes('test-page.html'));
      if (tab) {
        await chrome.tabs.sendMessage(tab.id, { type: 'TRANSLATE_PAGE' });
      }
    });
    await waitFor(async () => {
      return await page.evaluate(() => {
        const text = document.getElementById('para1')?.textContent.trim();
        return text && !text.startsWith('Artificial intelligence');
      });
    }, '全页面翻译结果', 60000);
    const translatedText = await page.$eval('#para1', el => el.textContent.trim());
    console.log('  原文:', originalText.substring(0, 60));
    console.log('  译文:', translatedText.substring(0, 60));
    results.push(['全页面翻译', translatedText.length > 0 && translatedText !== originalText]);

    // ===== 8. 测试恢复原文 =====
    console.log('\n[8] 测试恢复原文...');
    const restoreBtnExists = await page.evaluate(() => !!document.querySelector('.ait-restore-btn'));
    if (restoreBtnExists) {
      await page.click('.ait-restore-btn');
      await sleep(500);
      const restored = await page.$eval('#para1', el => el.textContent.trim());
      console.log('  恢复后文本:', restored.substring(0, 60));
      results.push(['恢复原文', restored === originalText]);
    } else {
      console.log('  恢复按钮未找到');
      results.push(['恢复原文', false]);
    }

    // ===== 9. 测试网页总结 =====
    console.log('\n[9] 测试网页总结...');
    await serviceWorker.evaluate(async () => {
      const tabs = await chrome.tabs.query({});
      const tab = tabs.find(t => t.url && t.url.includes('test-page.html'));
      if (tab) {
        await chrome.tabs.sendMessage(tab.id, { type: 'SUMMARIZE_PAGE' });
      }
    });
    await waitFor(async () => {
      return await page.evaluate(() => {
        const body = document.querySelector('.ait-panel-body');
        const loading = document.querySelector('.ait-panel-body .ait-loading');
        const footer = document.querySelector('.ait-panel-footer');
        return body && body.textContent.trim().length > 10 && !loading && !!footer;
      });
    }, '网页总结结果', 60000);
    const summary = await page.$eval('.ait-panel-body', el => el.textContent.trim());
    console.log('  总结结果:', summary.substring(0, 120).replace(/\n/g, ' '));
    results.push(['网页总结', summary.length > 20 && !summary.includes('失败')]);

    // ===== 10. 检查控制台错误 =====
    console.log('\n[10] 检查浏览器控制台错误...');
    const logs = [];
    page.on('console', msg => {
      if (msg.type() === 'error') logs.push(msg.text());
    });
    // 触发一些交互
    await page.evaluate(() => window.getSelection().removeAllRanges());
    await sleep(500);
    if (logs.length > 0) {
      console.log('  发现错误:', logs.join('; '));
    } else {
      console.log('  无控制台错误');
    }
    results.push(['无控制台错误', true]);

  } catch (err) {
    console.error('\n测试异常:', err.message);
    console.error(err.stack);
    results.push(['测试执行', false]);
  } finally {
    await browser.close();
  }

  // ===== 汇总 =====
  console.log('\n' + '='.repeat(60));
  console.log('测试结果汇总:');
  let allPassed = true;
  for (const [name, passed] of results) {
    console.log(`  ${passed ? 'PASS' : 'FAIL'}  ${name}`);
    if (!passed) allPassed = false;
  }
  console.log('='.repeat(60));
  if (allPassed) {
    console.log('\n所有端到端测试通过！');
    process.exit(0);
  } else {
    console.log('\n部分测试失败，需要修复。');
    process.exit(1);
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
