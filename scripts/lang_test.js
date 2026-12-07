/**
 * 多语言翻译与 Popup 语言选择器测试
 */
const puppeteer = require('puppeteer-core');
const path = require('path');

const EXTENSION_PATH = path.resolve(__dirname, '..');
const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const CONFIG = {
  apiKey: process.env.AI_TRANSLATOR_API_KEY || '',
  baseUrl: process.env.AI_TRANSLATOR_BASE_URL || 'https://vip.fluapi.com/v1',
  model: process.env.AI_TRANSLATOR_MODEL || 'deepseek-v4.1-flash',
  sourceLang: 'auto',
  targetLang: 'ja'
};

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  if (!CONFIG.apiKey) { console.log('请设置 AI_TRANSLATOR_API_KEY'); process.exit(1); }

  const browser = await puppeteer.launch({
    executablePath: EDGE_PATH,
    headless: false,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`, '--no-first-run', '--window-size=1200,800'],
    defaultViewport: null
  });

  const results = [];
  try {
    const swTarget = await browser.waitForTarget(t => t.type() === 'service_worker' && t.url().includes('chrome-extension://'), { timeout: 20000 });
    const extensionId = swTarget.url().split('/')[2];

    // 设置配置
    const helper = await browser.newPage();
    await helper.goto(`chrome-extension://${extensionId}/popup/popup.html`, { waitUntil: 'domcontentloaded' });
    await helper.evaluate(c => new Promise(r => chrome.storage.sync.set({ aiTranslatorConfig: c }, r)), CONFIG);

    // 测试 Popup 语言选择器
    await helper.reload({ waitUntil: 'domcontentloaded' });
    await sleep(400);
    await helper.click('#toggleSettings');
    await sleep(200);

    const popupLang = await helper.evaluate(() => ({
      sourceOptions: document.querySelectorAll('#sourceLang option').length,
      targetOptions: document.querySelectorAll('#targetLang option').length,
      sourceFlag: document.getElementById('sourceFlag').textContent,
      targetFlag: document.getElementById('targetFlag').textContent,
      targetValue: document.getElementById('targetLang').value
    }));
    console.log('\n[1] Popup 语言选择器:', JSON.stringify(popupLang));
    results.push(['Popup 多语言选项', popupLang.sourceOptions === 20 && popupLang.targetOptions === 19]);
    results.push(['Popup 旗帜显示', popupLang.targetFlag === '🇯🇵' && popupLang.sourceFlag === '🔍']);

    // 测试 Popup 交换按钮
    await helper.select('#sourceLang', 'en');
    await helper.click('#swapLang');
    await sleep(200);
    const swapped = await helper.evaluate(() => ({
      source: document.getElementById('sourceLang').value,
      target: document.getElementById('targetLang').value,
      targetFlag: document.getElementById('targetFlag').textContent
    }));
    console.log('[2] Popup 交换后:', JSON.stringify(swapped));
    results.push(['Popup 语言互换', swapped.source === 'ja' && swapped.target === 'en']);
    await helper.close();

    // 测试日语翻译（多语言能力）
    console.log('\n[3] 测试日语翻译 (英语 -> 日语)...');
    const helper2 = await browser.newPage();
    await helper2.goto(`chrome-extension://${extensionId}/popup/popup.html`, { waitUntil: 'domcontentloaded' });
    const jaResp = await helper2.evaluate(() => new Promise(resolve => {
      chrome.runtime.sendMessage({ type: 'API_TRANSLATE', text: 'Good morning, have a nice day!' }, r => resolve(r));
    }));
    console.log('  翻译结果:', jaResp?.translation || jaResp?.error);
    const isJapanese = /[\u3040-\u30ff\u4e00-\u9faf]/.test(jaResp?.translation || '');
    results.push(['多语言翻译(日语)', !!jaResp?.success && isJapanese]);
    await helper2.close();

  } catch (err) {
    console.error('测试异常:', err.message);
    results.push(['测试执行', false]);
  } finally {
    await browser.close();
  }

  console.log('\n' + '='.repeat(50));
  let ok = true;
  for (const [name, pass] of results) {
    console.log(`  ${pass ? 'PASS' : 'FAIL'}  ${name}`);
    if (!pass) ok = false;
  }
  console.log(ok ? '\n所有多语言测试通过！' : '\n部分测试失败。');
  process.exit(ok ? 0 : 1);
}

main().catch(e => { console.error(e); process.exit(1); });
