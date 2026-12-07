/**
 * AI 翻译助手 - 管理面板端到端测试
 */
const puppeteer = require('puppeteer-core');
const path = require('path');

const EXTENSION_PATH = path.resolve(__dirname, '..');
const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const TEST_PAGE = 'file:///' + path.resolve(__dirname, 'test-page.html').replace(/\\/g, '/');

const CONFIG = {
  apiKey: process.env.AI_TRANSLATOR_API_KEY || '',
  baseUrl: process.env.AI_TRANSLATOR_BASE_URL || 'https://vip.fluapi.com/v1',
  model: process.env.AI_TRANSLATOR_MODEL || 'deepseek-v4.1-flash',
  sourceLang: 'auto',
  targetLang: 'zh'
};

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function waitFor(fn, desc, timeout = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await fn()) return true;
    await sleep(200);
  }
  throw new Error('等待超时: ' + desc);
}

async function main() {
  if (!CONFIG.apiKey) {
    console.log('请设置环境变量 AI_TRANSLATOR_API_KEY');
    process.exit(1);
  }

  console.log('='.repeat(60));
  console.log('AI 翻译助手 - 管理面板端到端测试');
  console.log('='.repeat(60));

  const browser = await puppeteer.launch({
    executablePath: EDGE_PATH,
    headless: false,
    args: [
      `--disable-extensions-except=${EXTENSION_PATH}`,
      `--load-extension=${EXTENSION_PATH}`,
      '--no-first-run', '--no-default-browser-check',
      '--window-size=1280,900'
    ],
    defaultViewport: null
  });

  const results = [];
  let serviceWorker;

  try {
    // 1. 等待扩展加载
    console.log('\n[1] 等待扩展加载...');
    const swTarget = await browser.waitForTarget(
      t => t.type() === 'service_worker' && t.url().includes('chrome-extension://'),
      { timeout: 20000 }
    );
    const extensionId = swTarget.url().split('/')[2];
    serviceWorker = await swTarget.worker();
    console.log('  扩展 ID:', extensionId);
    results.push(['扩展加载', true]);

    // 2. 清空旧数据并写入配置
    console.log('\n[2] 初始化测试数据...');
    await serviceWorker.evaluate(async (config) => {
      await chrome.storage.local.set({ aiTranslatorHistory: [] });
      await chrome.storage.local.set({
        aiTranslatorStats: {
          totalTokens: 0, promptTokens: 0, completionTokens: 0,
          translations: 0, summaries: 0, byDay: {}
        }
      });
      await chrome.storage.sync.set({ aiTranslatorConfig: config });
    }, CONFIG);
    results.push(['数据初始化', true]);

    // 3. 触发翻译和总结以产生历史与统计
    // 注意：service worker 无法通过 runtime.sendMessage 给自己发消息，
    // 需借助扩展页面（popup）发送消息
    console.log('\n[3] 执行翻译操作以产生历史数据...');
    const helper = await browser.newPage();
    await helper.goto(`chrome-extension://${extensionId}/popup/popup.html`, { waitUntil: 'domcontentloaded' });

    const sendFromExtension = (message) => helper.evaluate(async (msg) => {
      return await new Promise(resolve => {
        chrome.runtime.sendMessage(msg, r => resolve(r));
      });
    }, message);

    const transResp = await sendFromExtension({ type: 'API_TRANSLATE', text: 'Hello, this is a dashboard test.' });
    console.log('  划词翻译:', transResp?.success ? '成功' : '失败: ' + transResp?.error);
    results.push(['翻译产生历史', !!transResp?.success]);

    const summaryResp = await sendFromExtension({
      type: 'API_SUMMARIZE',
      title: '测试页面',
      content: '人工智能正在改变世界。它在医疗、教育和交通领域都有广泛应用。'
    });
    console.log('  网页总结:', summaryResp?.success ? '成功' : '失败: ' + summaryResp?.error);
    results.push(['总结产生历史', !!summaryResp?.success]);
    await helper.close();

    // 4. 打开管理面板
    console.log('\n[4] 打开管理面板页面...');
    const dash = await browser.newPage();
    await dash.goto(`chrome-extension://${extensionId}/dashboard/dashboard.html`, { waitUntil: 'networkidle0' });
    await sleep(500);
    const title = await dash.title();
    console.log('  页面标题:', title);
    results.push(['管理面板打开', title.includes('管理面板')]);

    // 5. 测试设置页配置回显
    console.log('\n[5] 测试设置页 - 配置回显...');
    const cfg = await dash.evaluate(() => ({
      apiKey: document.getElementById('apiKey').value,
      baseUrl: document.getElementById('baseUrl').value,
      model: document.getElementById('model').value,
      sourceLang: document.getElementById('sourceLang').value,
      targetLang: document.getElementById('targetLang').value
    }));
    const cfgOk = cfg.apiKey === CONFIG.apiKey && cfg.baseUrl === CONFIG.baseUrl &&
                  cfg.model === CONFIG.model && cfg.targetLang === CONFIG.targetLang;
    console.log('  配置回显:', cfgOk ? '正确' : JSON.stringify(cfg));
    results.push(['设置页配置回显', cfgOk]);

    // 6. 测试语言下拉菜单与互换
    console.log('\n[6] 测试语言选择器...');
    // 打开源语言下拉
    await dash.click('#sourceTrigger');
    await sleep(200);
    const menuOpen = await dash.$eval('#sourceDropdown', el => el.classList.contains('open'));
    const optionCount = await dash.$$eval('#sourceOptions .lang-option', els => els.length);
    console.log(`  下拉菜单打开: ${menuOpen}, 选项数: ${optionCount}`);
    results.push(['语言下拉菜单', menuOpen && optionCount === 20]);

    // 搜索功能
    await dash.type('.lang-search[data-menu="source"]', '日语');
    await sleep(200);
    const searchOptions = await dash.$$eval('#sourceOptions .lang-option', els => els.length);
    console.log('  搜索"日语"结果数:', searchOptions);
    results.push(['语言搜索', searchOptions === 1]);

    // 选择日语
    await dash.click('#sourceOptions .lang-option');
    await sleep(200);
    const selectedLang = await dash.evaluate(() => ({
      value: document.getElementById('sourceLang').value,
      name: document.getElementById('sourceName').textContent
    }));
    console.log('  选择后:', JSON.stringify(selectedLang));
    results.push(['语言选择', selectedLang.value === 'ja' && selectedLang.name === '日语']);

    // 测试互换
    await dash.evaluate(() => {
      document.getElementById('sourceLang').value = 'en';
      document.getElementById('targetLang').value = 'zh';
    });
    await dash.click('#swapLang');
    const swapped = await dash.evaluate(() => ({
      source: document.getElementById('sourceLang').value,
      target: document.getElementById('targetLang').value
    }));
    console.log('  互换后:', `${swapped.source} -> ${swapped.target}`);
    results.push(['语言互换', swapped.source === 'zh' && swapped.target === 'en']);

    // 恢复配置
    await dash.evaluate(() => {
      document.getElementById('sourceLang').value = 'auto';
      document.getElementById('targetLang').value = 'zh';
    });
    await dash.click('#btnSave');
    await sleep(300);

    // 7. 测试连接按钮
    console.log('\n[7] 测试连接按钮...');
    await dash.click('#btnTest');
    await waitFor(async () => {
      const t = await dash.$eval('#badgeText', el => el.textContent);
      return t.includes('成功') || t.includes('失败');
    }, '连接测试', 30000);
    const badge = await dash.$eval('#badgeText', el => el.textContent);
    console.log('  连接状态:', badge);
    results.push(['面板测试连接', badge.includes('成功')]);

    // 8. 测试历史页
    console.log('\n[8] 测试翻译历史...');
    await dash.click('.nav-item[data-tab="history"]');
    await sleep(500);
    const historyCount = await dash.$$eval('.history-item', els => els.length);
    console.log('  历史记录数:', historyCount);
    results.push(['历史记录显示', historyCount >= 2]);

    const tags = await dash.$$eval('.type-tag', els => els.map(e => e.textContent));
    console.log('  记录类型:', tags.join(', '));
    results.push(['历史类型标签', tags.includes('翻译') && tags.includes('网页总结')]);

    // 9. 历史搜索
    console.log('\n[9] 测试历史搜索...');
    await dash.type('#historySearch', 'dashboard');
    await sleep(300);
    const searchCount = await dash.$$eval('.history-item', els => els.length);
    console.log('  搜索结果数:', searchCount);
    results.push(['历史搜索', searchCount >= 1 && searchCount < historyCount]);
    // 清空搜索
    await dash.$eval('#historySearch', el => { el.value = ''; el.dispatchEvent(new Event('input')); });
    await sleep(200);

    // 10. 类型筛选
    console.log('\n[10] 测试类型筛选...');
    await dash.select('#historyFilter', 'summary');
    await sleep(300);
    const summaryCount = await dash.$$eval('.history-item', els => els.length);
    console.log('  总结类型记录数:', summaryCount);
    results.push(['类型筛选', summaryCount >= 1]);
    await dash.select('#historyFilter', 'all');
    await sleep(200);

    // 11. 删除单条记录
    console.log('\n[11] 测试删除单条记录...');
    const beforeDelete = await dash.$$eval('.history-item', els => els.length);
    if (beforeDelete > 0) {
      await dash.click('.history-item .delete-btn');
      await sleep(200);
      await dash.click('#confirmOk');
      await sleep(400);
    }
    const afterDelete = await dash.$$eval('.history-item', els => els.length);
    console.log(`  删除前 ${beforeDelete} -> 删除后 ${afterDelete}`);
    results.push(['删除单条记录', afterDelete === beforeDelete - 1]);

    // 12. 测试统计页
    console.log('\n[12] 测试用量统计...');
    await dash.click('.nav-item[data-tab="stats"]');
    await sleep(500);
    const stats = await dash.evaluate(() => ({
      total: parseInt(document.getElementById('statTotalTokens').textContent.replace(/,/g, '')),
      translations: parseInt(document.getElementById('statTranslations').textContent),
      summaries: parseInt(document.getElementById('statSummaries').textContent),
      prompt: parseInt(document.getElementById('statPromptTokens').textContent.replace(/,/g, '')),
      completion: parseInt(document.getElementById('statCompletionTokens').textContent.replace(/,/g, '')),
      bars: document.querySelectorAll('.chart-bar').length
    }));
    console.log('  统计数据:', JSON.stringify(stats));
    results.push(['统计数字展示', stats.total > 0 && stats.translations >= 1 && stats.summaries >= 1]);
    results.push(['Token 明细', stats.prompt > 0 && stats.completion > 0]);
    results.push(['7天用量图表', stats.bars === 7]);

    // 13. 清空历史
    console.log('\n[13] 测试清空历史...');
    await dash.click('.nav-item[data-tab="history"]');
    await sleep(300);
    await dash.click('#btnClearHistory');
    await sleep(200);
    await dash.click('#confirmOk');
    await sleep(400);
    const emptyText = await dash.$eval('.empty-state', el => el.textContent).catch(() => '');
    console.log('  清空后状态:', emptyText.trim() || '无空状态提示');
    results.push(['清空历史', emptyText.includes('暂无翻译记录')]);

    // 14. 重置统计
    console.log('\n[14] 测试重置统计...');
    await dash.click('.nav-item[data-tab="stats"]');
    await sleep(300);
    await dash.evaluate(() => document.getElementById('btnResetStats').click());
    await waitFor(async () => dash.$eval('#confirmModal', el => el.classList.contains('show')), '重置确认对话框', 5000);
    await sleep(200);
    await dash.evaluate(() => document.getElementById('confirmOk').click());
    await sleep(400);
    const resetTotal = await dash.$eval('#statTotalTokens', el => el.textContent);
    console.log('  重置后总 Token:', resetTotal);
    results.push(['重置统计', resetTotal === '0']);

    // 15. 检查控制台错误
    console.log('\n[15] 检查控制台错误...');
    const errors = [];
    dash.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await sleep(300);
    console.log('  错误数:', errors.length);
    results.push(['无控制台错误', errors.length === 0]);

  } catch (err) {
    console.error('\n测试异常:', err.message);
    console.error(err.stack);
    results.push(['测试执行', false]);
  } finally {
    await browser.close();
  }

  console.log('\n' + '='.repeat(60));
  console.log('测试结果汇总:');
  let allPassed = true;
  for (const [name, passed] of results) {
    console.log(`  ${passed ? 'PASS' : 'FAIL'}  ${name}`);
    if (!passed) allPassed = false;
  }
  console.log('='.repeat(60));
  console.log(allPassed ? '\n所有管理面板测试通过！' : '\n部分测试失败。');
  process.exit(allPassed ? 0 : 1);
}

main().catch(e => { console.error(e); process.exit(1); });
