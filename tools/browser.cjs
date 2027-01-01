// Real-browser screenshots of the page at several screen sizes (headless Chromium from @sparticuz/chromium).
// Usage: node browser.cjs <node_modules dir> <web dir> <out dir> <script name>
const path = require('path'), http = require('http'), fs = require('fs');
const NM = process.argv[2], WEB = process.argv[3], OUT = process.argv[4], STEP = process.argv[5] || 'maker';
const PORT = +process.env.PORT || 8765;
const chromium = require(path.join(NM, '@sparticuz/chromium')), puppeteer = require(path.join(NM, 'puppeteer-core'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.bin': 'application/octet-stream', '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8', '.scene': 'text/plain; charset=utf-8', '.character': 'text/plain; charset=utf-8' };
const srv = http.createServer((q, r) => { const f = path.join(WEB, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html')); if (!f.startsWith(WEB) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(PORT, '127.0.0.1');
(async () => {
  const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-proxy-server'], headless: 'shell', pipe: true, protocolTimeout: 120000 });
  // SIZES=320x640,768x1024 picks sizes; ALL=1 runs every size in the definition of done.
  const ALLSIZES = [[320, 640, 2], [360, 800, 2], [768, 1024, 2], [1024, 768, 1], [1366, 768, 1], [1920, 1080, 1]];
  const sizes = process.env.SIZES ? process.env.SIZES.split(',').map(s => { const [w, h] = s.split('x').map(Number); return [w, h, w < 1100 ? 2 : 1]; })
    : process.env.ALL ? ALLSIZES : STEP === 'story' || STEP === 'scenes' || process.env.PHONE ? [[360, 800, 2]] : [[1366, 768, 1], [1920, 1080, 1], [360, 800, 2]];
  // Layout audit: visible buttons smaller than 40 px, and elements spilling out of the screen or clipping their own text.
  const audit = async (p, tag) => { const r = await p.evaluate(() => { const out = { small: [], spill: [], clip: [] }, W = innerWidth, H = innerHeight;
    const vis = el => { const s = getComputedStyle(el); if (s.display === 'none' || s.visibility === 'hidden' || el.closest('[hidden]')) return false; const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
    const name = el => (el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : '')) + ' "' + (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 18) + '"';
    for (const el of document.querySelectorAll('button,a.act,input')) { if (!vis(el)) continue; const b = el.getBoundingClientRect(); if (b.height < 39.5 || b.width < 39.5) out.small.push(name(el) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height)); }
    for (const el of document.querySelectorAll('body *')) { if (!vis(el) || el.closest('#view') || el.closest('svg')) continue; const b = el.getBoundingClientRect(); const sc = el.parentElement && el.parentElement.closest('.opts,.in,#st-in,#acts,.tabs');
      if (!sc && (b.right > W + 1 || b.left < -1 || b.bottom > H + 1)) out.spill.push(name(el) + ' ' + [b.left, b.top, b.right, b.bottom].map(Math.round).join(','));
      const s = getComputedStyle(el); if (el.children.length === 0 && el.textContent.trim() && el.scrollWidth > el.clientWidth + 2 && s.overflow !== 'visible' && s.overflowX !== 'auto') out.clip.push(name(el)); }
    return out; }); console.log(tag, 'small:', r.small.length, r.small.slice(0, 6).join(' | '), '|| spill:', r.spill.length, r.spill.slice(0, 6).join(' | '), '|| clip:', r.clip.length, r.clip.slice(0, 4).join(' | ')); };
  for (const [w, h, dpr] of sizes) {
    const p = await b.newPage(); await p.setViewport({ width: w, height: h, deviceScaleFactor: dpr, isMobile: w <= 1024, hasTouch: w <= 1024 });
    if (process.env.NOLS) await p.evaluateOnNewDocument(() => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } }); });
    const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await p.goto('http://127.0.0.1:' + PORT + '/', { waitUntil: 'load' }); await new Promise(r => setTimeout(r, 9000));
    await p.screenshot({ path: `${OUT}/title-${w}x${h}.png` }); await audit(p, `title-${w}x${h}.png`);
    if (STEP !== 'title') {
      await p.click('#b-new'); await new Promise(r => setTimeout(r, 7000));
      if (process.env.AV) { await p.click(`[data-id="${process.env.AV}"]`); await new Promise(r => setTimeout(r, 6000)); }
      await p.screenshot({ path: `${OUT}/maker-${w}x${h}.png` }); await audit(p, `maker-${w}x${h}.png`);
      const vis = await p.evaluate(() => { const r = document.getElementById('mk-next').getBoundingClientRect(); const n = document.getElementById('mk-name').getBoundingClientRect(); return { next: [Math.round(r.top), Math.round(r.bottom), innerHeight], name: [Math.round(n.top), Math.round(n.bottom)] }; });
      console.log(w, h, JSON.stringify(vis));
    }
    if (STEP === 'lottery') {
      const sl = ms => new Promise(r => setTimeout(r, ms)), tap = async sel => { await p.evaluate(q => document.querySelector(q).click(), sel); };
      await p.evaluate(() => { document.getElementById('mk-name').value = 'Mwila'; document.getElementById('mk-name').dispatchEvent(new Event('input')); });
      await tap('#mk-next'); await sl(1500);
      await p.evaluate(() => { const k = 'liz.pref.v1'; const v = JSON.parse(localStorage.getItem(k) || '{}'); v.lot = 2; localStorage.setItem(k, JSON.stringify(v)); }); await p.reload({ waitUntil: 'load' }); await sl(7000); await tap('#b-new'); await sl(5000); await tap('#mk-next'); await sl(1500);
      for (const want of ['Kapiri', 'Matero', 'Chilenje', 'Kabulonga']) {
        const li = ['Matero', 'Chilenje', 'Kapiri', 'Kabulonga'].indexOf(want);
        if (want !== 'Kapiri') { await p.evaluate(i => { const k = 'liz.pref.v1'; const v = JSON.parse(localStorage.getItem(k) || '{}'); v.lot = i; localStorage.setItem(k, JSON.stringify(v)); }, li); await p.reload({ waitUntil: 'load' }); await sl(7000); await tap('#b-new'); await sl(5000); await tap('#mk-next'); await sl(1500); }
        await sl(400); await p.screenshot({ path: `${OUT}/lot-${want}-${w}x${h}.png` }); await audit(p, `lot-${want}-${w}x${h}.png`);
        const foot = await p.evaluate(() => { const r = document.getElementById('lt-go').getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom), innerHeight]; }); console.log(want, 'button', foot);
        if (want === 'Kabulonga' || want === 'Kapiri') { await tap('#lt-go'); await sl(800); await p.screenshot({ path: `${OUT}/home-${want}-${w}x${h}.png` }); await audit(p, `home-${want}-${w}x${h}.png`); if (want === 'Kabulonga') { await tap('.hm[data-h="1"]'); await sl(300); } await tap('#lt-go'); await sl(1500); await p.screenshot({ path: `${OUT}/yin-${want}-${w}x${h}.png` }); await audit(p, `yin-${want}-${w}x${h}.png`); await tap('#yi-back'); await sl(400); await tap('#lt-back'); await sl(600); }
      }
    }
    if (STEP === 'hud') {
      const sl = ms => new Promise(r => setTimeout(r, ms)), tap = async sel => { await p.evaluate(q => document.querySelector(q).click(), sel); };
      await tap('#mk-next'); await sl(1200); await tap('#lt-go'); await sl(600); await tap('#lt-go'); await sl(800); await tap('#yi-go'); await sl(4000);
      await tap('#st-next'); await sl(400); await tap('#st-next'); await sl(400); await tap('#st-skip'); await sl(5000);
      await p.screenshot({ path: `${OUT}/hud-${w}x${h}.png` }); await audit(p, `hud-${w}x${h}.png`); await tap('#d-gift'); await sl(800); await p.screenshot({ path: `${OUT}/goals-${w}x${h}.png` }); await audit(p, `goals-${w}x${h}.png`);
      await tap('[data-t="today"]'); await sl(800); await p.screenshot({ path: `${OUT}/hustle-${w}x${h}.png` }); await audit(p, `hustle-${w}x${h}.png`); await tap('[data-t="wish"]'); await sl(600); await p.screenshot({ path: `${OUT}/wish-${w}x${h}.png` }); await audit(p, `wish-${w}x${h}.png`); await tap('#s-x'); await sl(300); await tap('#d-phone'); await sl(800); await p.screenshot({ path: `${OUT}/phone-${w}x${h}.png` }); await audit(p, `phone-${w}x${h}.png`); await tap('[data-app="3"]'); await sl(600); await p.screenshot({ path: `${OUT}/houses-${w}x${h}.png` }); await audit(p, `houses-${w}x${h}.png`);
    }
    if (STEP === 'back') {
      // the phone's Back button walks the store: maker -> title, lottery -> maker, You're in -> homes, open sheet -> closed
      const sl = ms => new Promise(r => setTimeout(r, ms)), tap = async sel => { await p.evaluate(q => document.querySelector(q).click(), sel); };
      const where = () => p.evaluate(() => ['title', 'maker', 'lot', 'yin', 'story', 'hud', 'sheet'].filter(id => !document.getElementById(id).hidden).join('+') + ' ' + (document.body.dataset.screen || ''));
      const back = async () => { await p.evaluate(() => history.back()); await sl(700); };
      await back(); console.log('back from maker ->', await where());
      await tap('#b-new'); await sl(2500); await tap('#mk-next'); await sl(800); await back(); console.log('back from lottery ->', await where());
      await tap('#mk-next'); await sl(800); await tap('#lt-go'); await sl(400); await back(); console.log('back from homes ->', await where(), await p.evaluate(() => document.getElementById('lt-h').textContent));
      await tap('#lt-go'); await sl(400); await tap('#lt-go'); await sl(600); await back(); console.log('back from yin ->', await where(), await p.evaluate(() => document.getElementById('lt-h').textContent));
      await tap('#lt-go'); await sl(600); await tap('#yi-go'); await sl(4000); await tap('#st-next'); await sl(300); await tap('#st-next'); await sl(300); await tap('#st-skip'); await sl(3000); console.log('game ->', await where());
      await tap('#d-phone'); await sl(500); await tap('[data-app="3"]'); await sl(500); await back(); console.log('back from Houses ->', await where(), await p.evaluate(() => document.getElementById('s-title').textContent));
      await back(); console.log('back from Phone ->', await where()); await p.screenshot({ path: `${OUT}/back-${w}x${h}.png` });
    }
    if (STEP === 'reload') {
      const sl = ms => new Promise(r => setTimeout(r, ms)), tap = async sel => { await p.evaluate(q => document.querySelector(q).click(), sel); };
      const seen = async () => p.evaluate(() => ({ screen: document.body.dataset.screen, cont: !document.getElementById('b-cont').hidden, nw: document.getElementById('b-new').textContent, save: document.getElementById('t-save').textContent, lot: (document.querySelector('#lt-card h3') || {}).textContent, step: (document.getElementById('lt-step') || {}).textContent, yin: document.getElementById('yi-cash').textContent, story: document.getElementById('st-title').textContent }));
      const reload = async () => { await p.reload({ waitUntil: 'load' }); await sl(8000); };
      await p.evaluate(() => { const i = document.getElementById('mk-name'); i.value = 'Mwila'; i.dispatchEvent(new Event('input')); });
      await tap('#mk-next'); await sl(800); const fam = await seen(); await reload(); const r1 = await seen(); await tap('#b-cont'); await sl(3000); const r1b = await seen();
      console.log('family:', fam.lot, '| after reload:', JSON.stringify(r1), '| continue ->', r1b.screen, r1b.lot, r1b.step);
      await tap('#lt-go'); await sl(600); await tap('#lt-go'); await sl(800); const y = await seen(); await reload(); await tap('#b-cont'); await sl(4000); const y2 = await seen();
      console.log('yin', y.yin, '-> after reload', y2.screen, y2.yin);
      await tap('#yi-go'); await sl(4500); for (let k = 0; k < 3; k++) { await tap('#st-next'); await sl(1200); } await sl(4000); const st = await seen();
      await reload(); await tap('#b-cont'); await sl(8000); const st2 = await seen(); console.log('story', st.story, '-> after reload', st2.screen, st2.story);
      await p.screenshot({ path: `${OUT}/reload-story-${w}x${h}.png` });
      await reload(); await p.screenshot({ path: `${OUT}/reload-title-${w}x${h}.png` }); await tap('#b-reset'); await sl(500); await tap('#rs-yes'); await sl(500); const rs = await seen(); console.log('after reset', JSON.stringify(rs));
    }
    if (STEP === 'scenes') {
      // plays the opening and the first chapters that have scene files, one screenshot per line, and prints the picture-vs-words checks
      const sl = ms => new Promise(r => setTimeout(r, ms)), tap = async sel => { await p.evaluate(q => document.querySelector(q).click(), sel); };
      await p.evaluate(() => { const k = 'liz.pref.v1'; const v = JSON.parse(localStorage.getItem(k) || '{}'); v.fullStory = true; localStorage.setItem(k, JSON.stringify(v)); localStorage.removeItem('liz.onboard.v1'); localStorage.removeItem('liz.save.v2'); });
      await p.reload({ waitUntil: 'load' }); await sl(8000); await tap('#b-new'); await sl(5000);
      await tap('#mk-next'); await sl(800); await tap('#lt-go'); await sl(600); await tap('#lt-go'); await sl(800); await tap('#yi-go');
      const tag = `${w}x${h}`; let shot = 0;
      const scene = async name => { for (let i = 0; i < 40; i++) { await p.waitForFunction(() => { const b = document.getElementById('st-next'); return (b && !b.disabled) || document.querySelector('#st-foot [data-tag]'); }, { timeout: 30000, polling: 200 }).catch(() => {}); await sl(1700);
          await p.screenshot({ path: `${OUT}/sc-${tag}-${String(shot++).padStart(2, '0')}-${name}.png` });
          if (await p.evaluate(() => !!document.querySelector('#st-foot [data-tag]'))) { await tap('#st-foot [data-tag]'); continue; } const label = await p.evaluate(() => document.getElementById('st-next').textContent); if (label !== 'Next') return label; await tap('#st-next'); } };
      console.log('opening ->', await scene('opening')); await tap('#st-next'); await sl(4000);
      for (let n = 0; n < 3; n++) { const t = await p.evaluate(() => document.getElementById('st-title').textContent); if (await p.evaluate(() => !!document.getElementById('st-next'))) { console.log(t, '->', await scene(t.split(/[ !]/)[0].toLowerCase())); await tap('#st-next'); await sl(1500); } else console.log(t, '(no scene file yet)'); await tap('#st-in .mo'); await sl(300); await tap('#st-go'); await sl(4000); }
      console.log('checks:', JSON.stringify(await p.evaluate(() => (window.LIZ_CHECKS || []).map(c => `${c.scene.split('/').pop()}#${c.line} ${c.ok ? 'ok' : 'FAIL ' + c.issues.join('; ')} (crowd on screen ${c.seen})`)), null, 1));
    }
    if (STEP === 'chapters') {
      const sl = ms => new Promise(r => setTimeout(r, ms)), tap = async sel => { await p.evaluate(q => document.querySelector(q).click(), sel); };
      await p.evaluate(() => { const k = 'liz.pref.v1'; const v = JSON.parse(localStorage.getItem(k) || '{}'); v.fullStory = true; localStorage.setItem(k, JSON.stringify(v)); localStorage.removeItem('liz.onboard.v1'); localStorage.removeItem('liz.save.v2'); });
      await p.reload({ waitUntil: 'load' }); await sl(8000); await tap('#b-new'); await sl(5000);
      await tap('#mk-next'); await sl(800); await tap('#lt-go'); await sl(600); await tap('#lt-go'); await sl(800); await tap('#yi-go'); await sl(4500);
      for (let k = 0; k < 3; k++) { await tap('#st-next'); await sl(1200); } await sl(3500);
      for (let n = 0; n < 20; n++) {
        if (!(await p.evaluate(() => !!document.getElementById('st-go') && document.body.dataset.screen === 'story'))) break;
        await sl(1800); await p.screenshot({ path: `${OUT}/ch-${String(n).padStart(2, '0')}.png` }); console.log('chapter', n, await p.evaluate(() => document.getElementById('st-title').textContent));
        await tap('#st-in .mo'); await sl(300); await tap('#st-go'); await sl(3600);
      }
    }
    if (STEP === 'walk') {
      // Plays the whole story the way a player does: every scene line, every choice, 'Live it', a moment, then Next.
      // Fails if a chapter comes round twice (a loop), if the years go backwards, or if it stops before midnight (a dead end).
      const sl = ms => new Promise(r => setTimeout(r, ms)), tap = async sel => { await p.evaluate(q => { const e = document.querySelector(q); if (e) e.click(); }, sel); };
      const full = process.env.FULL === '1';
      await p.evaluate(f => { const k = 'liz.pref.v1'; const v = JSON.parse(localStorage.getItem(k) || '{}'); v.fullStory = f; localStorage.setItem(k, JSON.stringify(v)); ['liz.onboard.v1', 'liz.save.v2', 'liz.choices.v1'].forEach(x => localStorage.removeItem(x)); }, full);
      await p.reload({ waitUntil: 'load' }); await sl(8000); await tap('#b-new'); await sl(5000);
      await tap('#mk-next'); await sl(800); await tap('#lt-go'); await sl(600); await tap('#lt-go'); await sl(800); await tap('#yi-go'); await sl(3000);
      const seen = [], bad = []; let lastYear = 0, steps = 0, midnight = false;
      while (steps++ < 900) {
        await p.waitForFunction(() => document.getElementById('wish') || (document.body.dataset.screen === 'story' && !document.getElementById('story').hidden && document.querySelector('#st-foot button:not([disabled])')), { timeout: 45000, polling: 200 }).catch(() => {});
        const st = await p.evaluate(() => ({ wish: !!document.getElementById('wish'), title: document.getElementById('st-title').textContent, when: document.getElementById('st-when').textContent, foot: [...document.querySelectorAll('#st-foot button')].map(b => b.id || b.dataset.tag || b.textContent), tag: !!document.querySelector('#st-foot [data-tag]'), screen: document.body.dataset.screen }));
        if (st.wish) { midnight = true; break; }
        if (st.tag) { await tap('#st-foot [data-tag]'); await sl(250); continue; }
        if (st.foot.includes('st-go')) {
          const key = st.title; const ys = st.when.match(/\b(19|20)\d\d\b/g) || [0]; const y = +ys[ys.length - 1];
          if (seen.includes(key)) bad.push('LOOP: ' + key + ' came round again after ' + seen.slice(-3).join(' > '));
          if (y && y < lastYear) bad.push('BACKWARDS: ' + key + ' ' + y + ' after ' + lastYear);
          seen.push(key); lastYear = y || lastYear; console.log('chapter', key, '|', st.when);
          await tap('#st-in .mo'); await sl(250); await tap('#st-go'); await sl(1500); continue;
        }
        if (st.foot.includes('st-next')) {
          // a real mouse tap at the middle of Next: fails if anything on the page covers the button
          const hit = await p.evaluate(() => { const b = document.getElementById('st-next'); if (!b) return 'gone'; const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; const e = document.elementFromPoint(x, y); return e === b || b.contains(e) ? 'ok' : (e ? (e.id || e.tagName) + '.' + (e.className || '') : 'off screen') + ' at ' + Math.round(x) + ',' + Math.round(y); });
          if (hit !== 'ok' && hit !== 'gone') { bad.push('COVERED: Next on "' + st.title + '" is under ' + hit); }
          const before = await p.evaluate(() => document.querySelectorAll('#st-in .said, #st-in > *').length);
          const bb = await p.$('#st-next'); if (bb) await bb.click().catch(() => tap('#st-next')); await sl(350);
          const moved = await p.waitForFunction(n => document.querySelectorAll('#st-in .said, #st-in > *').length !== n || !document.getElementById('st-next') || document.getElementById('st-next').textContent !== 'Next' || document.querySelector('#st-foot [data-tag]') || document.getElementById('st-go'), { timeout: 12000, polling: 200 }, before).then(() => true).catch(() => false);
          if (!moved) { bad.push('STUCK: Next did nothing on "' + st.title + '" after ' + before + ' lines'); break; }
          continue;
        }
        bad.push('DEAD END at "' + st.title + '" screen ' + st.screen + ' buttons ' + st.foot.join(',')); break;
      }
      if (!midnight) bad.push('never reached midnight after ' + seen.length + ' chapters');
      console.log(bad.length ? 'WALK FAILED\n' + bad.join('\n') : `WALK OK: ${seen.length} chapters in year order, then midnight`);
      if (bad.length) process.exitCode = 1;
    }
    if (STEP === 'story') {
      const sl = ms => new Promise(r => setTimeout(r, ms)), t0 = Date.now(), tap = async sel => { await p.evaluate(q => document.querySelector(q).click(), sel); };
      await tap('#mk-next'); await sl(1200); await p.screenshot({ path: `${OUT}/s0-lottery-${w}x${h}.png` }); await audit(p, `s0-lottery-${w}x${h}`); await tap('#lt-go'); await sl(600); await tap('#lt-go'); await sl(800); await tap('#yi-go'); await sl(3500); await p.screenshot({ path: `${OUT}/s1-open-${w}x${h}.png` }); await audit(p, `s1-open-${w}x${h}`);
      for (let k = 0; k < 3; k++) { await tap('#st-next'); await sl(1500); }
      await p.waitForFunction(() => !document.getElementById('story').hidden && !!document.getElementById('st-go'), { timeout: 60000, polling: 250 }).catch(() => console.log('first chapter did not show')); await sl(600); let n = 0;
      while (await p.evaluate(() => !document.getElementById('story').hidden && !!document.getElementById('st-go'))) {
        await tap('#st-in .mo'); await sl(900); if (n === 0 || n === 2 || n === 6) await p.screenshot({ path: `${OUT}/s2-ch${n}-${w}x${h}.png` }); await audit(p, `s2-ch${n}-${w}x${h}`);
        const t = await p.evaluate(() => document.getElementById('st-title').textContent + ' | ' + document.getElementById('st-when').textContent); console.log('chapter', t);
        await tap('#st-go'); await sl(1200); await p.waitForFunction(() => !document.getElementById('story').hidden, { timeout: 60000, polling: 250 }).catch(() => {}); await sl(600); n++; if (n > 25) break;
      }
      await p.waitForFunction(() => !!document.getElementById('wish') && !document.getElementById('story').hidden, { timeout: 90000, polling: 500 }).catch(() => console.log('midnight panel did not show')); await sl(800); await p.screenshot({ path: `${OUT}/s3-midnight-${w}x${h}.png` }); await audit(p, `s3-midnight-${w}x${h}`);
      await p.evaluate(() => { document.getElementById('wish').value = 'Jobs for the youth'; document.getElementById('st-pic').click(); }); await sl(6000); await p.screenshot({ path: `${OUT}/s4-picture-${w}x${h}.png` }); await audit(p, `s4-picture-${w}x${h}`);
      console.log('machine seconds', Math.round((Date.now() - t0) / 1000), 'chapters', n);
    }
    console.log(w, h, errs.length ? 'errors: ' + errs.slice(0, 3).join(' | ') : 'no errors'); await p.close();
  }
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
