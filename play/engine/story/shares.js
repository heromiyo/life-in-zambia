// One moment, sent from a player to a friend: the words, the link and where the link leads.
// The words are in content/shares.txt. A link holds the year and the choice and nothing about anybody,
// for example https://lifeinzambia.com/s/1964#gaveflag. The game never sends anything by itself.
'use strict';
(function (root) {
const LIZ = root.LIZ = root.LIZ || {}, SITE = 'https://lifeinzambia.com/';
const short = tag => String(tag).replace(/\d+$/, '');
// Reads content/shares.txt: [{ chapter, page, picture, title, say: { choice: message } }], the strongest moment first.
function parse(text) {
  const out = [];
  for (const raw of String(text).split('\n')) {
    const l = raw.trim(); if (!l || l[0] === '#') continue;
    const head = l.split('|').map(x => x.trim()); if (head.length === 4) { out.push({ chapter: head[0], page: head[1], picture: head[2], title: head[3], say: {} }); continue; }
    const m = /^([a-z0-9]+): (.+)$/.exec(l); if (m && out.length) out[out.length - 1].say[m[1]] = m[2];
  }
  return out;
}
const link = (m, tag) => `${SITE}s/${m.page}#${short(tag)}`;
const message = (m, tag) => `${m.say[tag]}\n${link(m, tag)}`;
// The same for an SMS, which the player's network charges for: always short enough to go as one SMS (160 plain letters). The phone's own
// message app opens with these words in it; the player picks who gets it and presses send. The game sees no number and sends nothing.
const sms = (m, tag) => { const all = message(m, tag); return all.length <= 160 ? all : `${m.title}\n${link(m, tag)}`; };
const smsLink = (m, tag) => 'sms:?&body=' + encodeURIComponent(sms(m, tag)); // "?&" is the one form that both Android and iPhone read
const isPhone = agent => /Android.*Mobile|iPhone/.test(agent || '');
// The moment of this player's life to offer: the first in the file they made a choice in. one: only this chapter.
function best(list, chosen, one) { for (const m of list) if (!one || m.chapter === one) for (const t of Object.keys(m.say)) if (chosen.has(t)) return { m, tag: t }; return null; }
// What a friend's link asks for: "#s=1964.gaveflag". An unknown choice still opens the moment; an unknown year opens nothing.
function open(list, hash) { const q = /^#s=(\d{4})(?:\.([a-z0-9]{0,24}))?$/.exec(hash || ''); const m = q && list.find(x => x.page === q[1]); return m ? { m, tag: Object.keys(m.say).find(t => short(t) === q[2]) || null } : null; }
LIZ.Shares = { parse, link, message, sms, smsLink, isPhone, best, open, short };
if (typeof module === 'object' && module.exports) module.exports = LIZ.Shares;
})(typeof self !== 'undefined' ? self : globalThis);
