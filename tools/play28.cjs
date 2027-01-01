// A sensible player lives 28 game days. Fails if a need sits at zero or money runs out.
const fs = require('fs'), path = require('path');
const { load, OP, WHY } = require(path.join(__dirname, '../play/engine/life/life.js'));
(async () => {
  const Z = await load(fs.readFileSync(path.join(__dirname, '../play/engine/life/life-rules.wasm')));
  let worst = 1;
  for (const seed of [1234, 7, 99, 2027, 31415, 8080]) {
    const L = Z.Life(); L.start(seed);
    const log = [];
    const act = (op, a = 0, b = 0) => { const c0 = L.get('clinic'); let r = L.act(op, a, b); log.push([op, a, b]); if (L.get('clinic') > c0 && process.env.DBG) console.log('faint after op', op, a, b, 'h', (L.get('min')%1440)/60|0);
      if (r === -6) { const ev = L.get('event'); const ch = L.get('cash') > 250 ? 0 : 1; log.push([ev ? 21 : 20, ch, 0]); L.act(ev ? 21 : 20, ch); r = L.act(op, a, b); log.push([op, a, b]); }
      return r; };
    const lowest = { food: 1000, rest: 1000, clean: 1000, fun: 1000, social: 1000 }; let zeroHours = 0;
    const note = () => { for (const k in lowest) { lowest[k] = Math.min(lowest[k], L.get(k)); } };
    const hour = () => (L.get('min') % 1440) / 60 | 0, dayN = () => L.get('min') / 1440 | 0;
    const to = (p) => { if (L.get('place') === p) return; const m = L.get('cash') > 60 ? 1 : 0; act(OP.go, p, m); };
    while (dayN() < 28) {
      const d = dayN();
      if (L.get('job') === 0) { to(1); act(OP.hire, 1); }
      if (L.get('job') === 1 && L.get('people') >= 1) { to(2); act(OP.hire, 2); }
      to(0); if (L.get('mealie') < 2) { to(1); act(OP.buy, 1); to(0); }
      act(OP.eat, 0); act(OP.wash);
      const job = L.get('job'), wp = job === 2 ? 2 : 1;
      to(wp); const p1 = act(OP.work); act(OP.eat, 2); const p2 = L.get('rest') > 420 ? act(OP.work) : 0;
      if ((L.get('fun') < 550 || L.get('social') < 450) && hour() < 21 && L.get('rest') > 250) { if (d % 7 === 6) { to(8); act(OP.play); } else if (L.get('cash') > 400) { to(12); act(OP.play); } else { to(7); act(OP.play); } }
      if (L.get('social') < 400) act(OP.chat, 0);
      if (L.get('rent') < 3) act(OP.rent);
      if (L.get('cash') > 1500 && hour() < 17) { to(3); act(OP.deposit, L.get('cash') - 800); }
      to(0); act(OP.eat, 0); act(OP.sleep);
      note(); for (const k in lowest) if (L.get(k) === 0) zeroHours++; if (process.env.DBG) console.log(d, 'fun', L.get('fun'), 'soc', L.get('social'), 'clean', L.get('clean'), 'cash', L.get('cash'));
    }
    const replayed = Z.replay(seed, null, log);
    const same = replayed.raw.every((v, i) => v === L.raw[i]);
    console.log(`seed ${seed}: day ${dayN()} cash K${L.get('cash')} bank K${L.get('bank')} debt K${L.get('debt')} job ${L.get('job')} clinic ${L.get('clinic')} lowest`, lowest, 'zero-checks', zeroHours, 'replay matches', same, 'actions', log.length);
    if (zeroHours > 0 || L.get('clinic') > 3 || !same || L.get('cash') + L.get('bank') < 300) worst = 0;
  }
  console.log(worst ? 'PASS: 28 days of good play, no need stuck at zero' : 'FAIL'); process.exit(worst ? 0 : 1);
})();
