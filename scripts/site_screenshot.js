/**
 * 宣传网站响应式截图测试
 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const URL = 'http://localhost:8099/';
const OUT_DIR = path.resolve(__dirname, '..', 'docs', 'screenshots');

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });

  const browser = await puppeteer.launch({
    executablePath: EDGE_PATH,
    headless: false,
    args: ['--no-first-run', '--window-size=1440,900'],
    defaultViewport: null
  });

  try {
    // ===== 桌面端 =====
    console.log('截取桌面端...');
    const desktop = await browser.newPage();
    await desktop.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    await desktop.goto(URL, { waitUntil: 'networkidle0' });
    await sleep(1500);
    await desktop.screenshot({ path: path.join(OUT_DIR, 'desktop-hero.png') });

    await desktop.evaluate(() => document.getElementById('features').scrollIntoView());
    await sleep(1000);
    await desktop.screenshot({ path: path.join(OUT_DIR, 'desktop-features.png') });

    await desktop.evaluate(() => document.getElementById('how').scrollIntoView());
    await sleep(1000);
    await desktop.screenshot({ path: path.join(OUT_DIR, 'desktop-how.png') });

    await desktop.evaluate(() => document.getElementById('install').scrollIntoView());
    await sleep(1000);
    await desktop.screenshot({ path: path.join(OUT_DIR, 'desktop-install.png') });

    const desktopCheck = await desktop.evaluate(() => ({
      title: document.title,
      sections: document.querySelectorAll('section').length,
      featureCards: document.querySelectorAll('.feature-card').length,
      steps: document.querySelectorAll('.step').length,
      horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth
    }));
    console.log('桌面端检查:', JSON.stringify(desktopCheck));

    // ===== 手机端 =====
    console.log('截取手机端...');
    const mobile = await browser.newPage();
    await mobile.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await mobile.goto(URL, { waitUntil: 'networkidle0' });
    await sleep(1500);
    await mobile.screenshot({ path: path.join(OUT_DIR, 'mobile-hero.png') });

    await mobile.click('#navToggle');
    await sleep(400);
    await mobile.screenshot({ path: path.join(OUT_DIR, 'mobile-menu.png') });
    const menuOpen = await mobile.$eval('#navMenu', el => el.classList.contains('active'));
    await mobile.click('#navToggle');
    await sleep(300);

    await mobile.evaluate(() => document.getElementById('features').scrollIntoView());
    await sleep(1000);
    await mobile.screenshot({ path: path.join(OUT_DIR, 'mobile-features.png') });

    const mobileCheck = await mobile.evaluate(() => ({
      horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      navToggleVisible: getComputedStyle(document.getElementById('navToggle')).display !== 'none',
      featureCardCols: getComputedStyle(document.querySelector('.feature-grid')).gridTemplateColumns
    }));
    console.log('手机端检查:', JSON.stringify(mobileCheck));
    console.log('移动端菜单展开:', menuOpen);

    console.log('\n截图保存到:', OUT_DIR);
    console.log('溢出检查 - 桌面:', desktopCheck.horizontalOverflow, '手机:', mobileCheck.horizontalOverflow);

  } catch (err) {
    console.error('测试异常:', err.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

main().catch(e => { console.error(e); process.exit(1); });
