// usage: node tools/shot.cjs out.png "query" [w] [h]
const { chromium } = require('playwright');
(async () => {
  const [out, q = '', w = 1280, h = 800] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: +w, height: +h } });
  p.on('console', (m) => console.log(m.type(), m.text().slice(0, 900))); p.on('pageerror', (e) => console.log('ERR', e.message.slice(0, 900)));
  await p.goto('http://localhost:5199/?' + q); await p.waitForFunction('window.READY', null, { timeout: 240000 });
  await p.screenshot({ path: out }); await b.close();
})();
