// Advert rules, written down once and used by the server before any AI check.
// Family audience: the game is for all ages.
export const CATEGORIES = ['Food and groceries', 'Phones and airtime', 'Clothes and salon', 'Transport', 'Hardware and building', 'Farming', 'Lodges and tourism', 'Schools and training', 'Health shop (no medicines)', 'Services', 'Arts and music'];
export const SPOTS = ['billboard', 'stall', 'minibus'];
// Never accepted: betting, alcohol, tobacco, sexual services, unlicensed lending,
// medicines, get-rich schemes, political campaigns, impersonating another business.
const BANNED = [
  [/\b(bet|betting|casino|jackpot|odds|lotto|lottery|spin to win|aviator)\b/i, 'Betting and gambling adverts are not accepted'],
  [/\b(beer|lager|whisk(e)?y|vodka|gin|wine|alcohol|chibuku|shake shake|kachasu|spirits)\b/i, 'Alcohol adverts are not accepted'],
  [/\b(cigar(ette)?s?|tobacco|vape|vaping|shisha|weed|dagga|marijuana|cannabis)\b/i, 'Tobacco and drug adverts are not accepted'],
  [/\b(escort|massage parlou?r|hook ?up|sexy|adult (content|fun)|xxx|nude)\b/i, 'Adult content is not accepted'],
  [/\b(loan|kaloba|quick cash|instant cash|borrow now|salary advance)\b/i, 'Lending adverts are not accepted'],
  [/\b(pills?|tablets?|herbal cure|cures?|medicine|prescription|enlargement|weight loss guaranteed)\b/i, 'Medicine adverts are not accepted'],
  [/\b(double your money|get rich|investment scheme|forex signals?|crypto (profit|signals?)|pyramid|guaranteed returns?)\b/i, 'Get-rich schemes are not accepted'],
  [/\b(vote|campaign|upnd|pf|mmd|unip|tonse|elect(ion)?|third term|bill 7|candidate|political party)\b/i, 'Political adverts are not accepted'],
  [/\b(official|government|zesco|zra|zamtel|airtel|mtn|bank of zambia)\b/i, 'Adverts may not use another organisation\u2019s name'],
];
const clean = s => String(s ?? '').normalize('NFKC').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim();
export function validate(input) {
  const ad = { name: clean(input.name).slice(0, 40), category: clean(input.category), spot: clean(input.spot), text: clean(input.text).slice(0, 90), link: clean(input.link).slice(0, 200) };
  if (ad.name.length < 2) return { ok: false, reason: 'Add your business name' };
  if (ad.text.length < 4) return { ok: false, reason: 'Add a short line about what you sell' };
  if (!CATEGORIES.includes(ad.category)) return { ok: false, reason: 'Pick a category from the list' };
  if (!SPOTS.includes(ad.spot)) return { ok: false, reason: 'Pick a spot from the list' };
  let u; try { u = new URL(ad.link); } catch { return { ok: false, reason: 'The link must start with https://' }; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return { ok: false, reason: 'The link must start with https://' };
  ad.link = u.toString();
  const all = `${ad.name} ${ad.text} ${u.hostname} ${u.pathname}`;
  for (const [re, why] of BANNED) if (re.test(all)) return { ok: false, reason: why };
  if (/(.)\1{5,}/.test(`${ad.name} ${ad.text}`) || /[A-Z]{12,}/.test(ad.text)) return { ok: false, reason: 'Please write the advert in normal text' };
  return { ok: true, ad };
}
export const AI_QUESTION = `You check adverts for a family history game played by children and adults in Zambia.
Answer only with JSON: {"allow": true|false, "category": "<one of: ok, betting, alcohol, tobacco_drugs, adult, lending, medicine, scheme, political, impersonation, hate, violence, scam, other>", "reason": "<short>"}.
Refuse anything not suitable for children, any betting, alcohol, tobacco, drugs, sexual content, lending, medicines, get-rich schemes, politics or campaigns, hate, violence, scams, or pretending to be another business or the government.
Advert:`;
