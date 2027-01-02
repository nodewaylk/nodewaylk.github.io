// The page: one number, the hour, moves everything. The slider, the sun in the
// scene, the menu tabs, the bars and the booking time all call setTime().
// The page works at once. The 3D town comes later and then takes the place of the still picture.

const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const OPEN = 7, CLOSE = 19;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, k) => a + (b - a) * k;
const say = (t) => {
  const m = Math.round(t * 60 / 5) * 5, h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};

// ---------- colours of the day ----------
const DAY = [[6, '#c9bdf2'], [7.3, '#ffd9c2'], [8.2, '#ffe9d8'], [9, '#cfebf5'], [13, '#a9dff0'], [16, '#ffe19a'], [17.8, '#ffc08a'], [18.8, '#c79ae0'], [19.5, '#4a3a92'], [20, '#1d1b4b']];
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const sky = (t) => {
  let i = 0;
  while (i < DAY.length - 2 && t > DAY[i + 1][0]) i += 1;
  const [a, b] = [DAY[i], DAY[i + 1]], k = clamp((t - a[0]) / (b[0] - a[0]), 0, 1), A = rgb(a[1]), B = rgb(b[1]);
  return A.map((x, j) => Math.round(mix(x, B[j], k)));
};
// How full the café is, 0 to 1, for each hour from 7 to 18.
const FULL = [0.45, 0.9, 0.6, 0.3, 0.45, 0.95, 1, 0.6, 0.4, 0.7, 0.55, 0.3];
export const fullAt = (t) => {
  if (t < OPEN - 0.3 || t > CLOSE + 0.2) return 0;
  const x = clamp(t - OPEN - 0.5, 0, 11), i = Math.min(10, Math.floor(x));
  return mix(FULL[i], FULL[i + 1], x - i);
};

// ---------- state ----------
const now = new Date();
const local = now.getHours() + now.getMinutes() / 60;
const PICTURE = 10.2; // the hour on the still picture
let want = clamp(local < 6 ? 20 : local, 6, 20), time = PICTURE, touched = false;
let tab = -1, shown = '';
const setTime = (t, byHand = true) => {
  want = clamp(t, 6, 20);
  if (byHand && !touched) { touched = true; $('sun').classList.remove('ask'); $('hint').textContent = 'Drag the sun, or this'; }
};
const say2 = (h) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;
$('open').textContent = local >= OPEN && local < CLOSE ? `Open now, until ${say2(CLOSE)}` : `Closed now. We open at ${say2(OPEN)}`;

// ---------- menu ----------
const tabs = [0, 1, 2].map((i) => $(`t${i}`));
const TITLES = ['Morning', 'Midday', 'Afternoon'], MIDDLE = [9.2, 12.6, 16.8];
const showTab = (i) => {
  if (i === tab) return;
  tab = i;
  $('mtitle').textContent = TITLES[i];
  tabs.forEach((b, j) => { b.setAttribute('aria-selected', i === j); b.tabIndex = i === j ? 0 : -1; $(`p${j}`).hidden = i !== j; });
};
tabs.forEach((b, i) => {
  b.addEventListener('click', () => setTime(MIDDLE[i]));
  b.addEventListener('keydown', (e) => {
    const s = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (s) { const j = (i + s + 3) % 3; setTime(MIDDLE[j]); showTab(j); tabs[j].focus(); }
  });
});

// ---------- how full ----------
const WORDS = [[0.35, 'quiet, any table is yours'], [0.65, 'half full'], [0.85, 'busy, but there is room'], [2, 'full, book ahead']];
$('bars').innerHTML = FULL.map((f, i) => `<button type="button" aria-pressed="false" aria-label="${say2(OPEN + i)}, ${WORDS.find((w) => f <= w[0])[1]}"><i style="height:${Math.round(f * 78)}%"></i>${(OPEN + i) % 12 || 12}</button>`).join('');
const bars = [...$('bars').children];
bars.forEach((b, i) => b.addEventListener('click', () => setTime(OPEN + i + 0.5)));

// ---------- booking ----------
$('at').innerHTML = Array.from({ length: 23 }, (_, i) => OPEN + 0.5 + i / 2).map((t) => `<option value="${t}"${t === 17 ? ' selected' : ''}>${say(t)}</option>`).join('');
$('at').addEventListener('change', (e) => setTime(+e.target.value));
$('day').min = new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
$('form').addEventListener('submit', (e) => {
  e.preventDefault();
  const all = [...e.target.elements].filter((f) => f.willValidate), bad = all.filter((f) => !f.checkValidity());
  all.forEach((f) => f.setAttribute('aria-invalid', bad.includes(f)));
  if (bad.length) { $('msg').textContent = 'Please fill in the day, your name and your phone number.'; bad[0].focus(); return; }
  $('msg').textContent = 'This is a sample website, so nothing was sent. On your website this message comes to your email.';
});

// ---------- the slider and the clock ----------
$('time').addEventListener('input', (e) => setTime(+e.target.value));
const paint = (t) => {
  const c = sky(t), dark = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11 < 120, key = `${c}|${say(t)}`;
  if (key === shown) return;
  shown = key;
  const r = document.documentElement.style;
  r.setProperty('--bg', `rgb(${c})`);
  r.setProperty('--ink', dark ? '#fff3df' : '#2a1233');
  r.setProperty('--soft', dark ? '#fff3df40' : '#2a123326');
  r.setProperty('--paper', dark ? '#2b1f5c' : '#fffaf3');
  r.setProperty('--hot', dark ? '#ffc21f' : '#d42f4e');
  $('clock').textContent = say(t);
  if (document.activeElement !== $('time') || Math.abs(+$('time').value - want) > 0.06) $('time').value = want;
  $('time').setAttribute('aria-valuetext', say(want));
  showTab(t < 11 ? 0 : t < 15 ? 1 : 2);
  const f = fullAt(t), inside = t >= OPEN && t < CLOSE;
  $('busy').textContent = inside ? `At ${say(t)} we are ${WORDS.find((w) => f <= w[0])[1]}.` : `At ${say(t)} we are closed.`;
  bars.forEach((b, i) => b.setAttribute('aria-pressed', inside && Math.floor(t - OPEN) === i));
};

// ---------- where on the page ----------
const blocks = ['top', 'menu', 'find', 'table', 'friday'].map($);
const place = () => { // 0 hero, 1 menu, 2 find us, 3 table, 4 Friday, with fractions in between
  const h = innerHeight, y = scrollY;
  for (let i = 1; i < blocks.length; i += 1) {
    const top = blocks[i].offsetTop;
    if (y < top) { const from = Math.max(blocks[i - 1].offsetTop, top - h); return y <= from ? i - 1 : i - 1 + (y - from) / (top - from); }
  }
  return blocks.length - 1;
};
let timed = false, late = false, before = 0;
addEventListener('scroll', () => {
  const at = place();
  if (!timed && at > 2.6 && at < 3.4) { timed = true; setTime(+$('at').value, false); } // the light at the table: jump to the chosen hour once
  if (at > 3.55 !== late) { late = !late; if (late) { before = want; setTime(19.75, false); } else setTime(before, false); } // Friday evening, and back to the day
}, { passive: true });

let scene = null, waiting = true, live = false, last = performance.now();
const tick = (ms) => {
  const dt = Math.min(0.05, (ms - last) / 1000);
  last = ms;
  const to = waiting && !touched ? PICTURE : want, d = to - time; // the colours fit the picture until the town is there
  time = calm || Math.abs(d) < 0.002 ? to : time + d * (1 - Math.exp(-dt * (touched ? 7 : 1.6)));
  paint(time);
  if (scene) { scene.draw(time, place(), dt); if (!live) { live = true; document.body.classList.add('live'); } }
  requestAnimationFrame(tick);
};
paint(time);
requestAnimationFrame(tick);
const isDark = (t) => t > 18.3 || t < 6.8;
import('./scene.js').then(async ({ startScene }) => {
  const s = await startScene({ canvas: $('view'), handle: $('sun'), calm, setTime, fullAt, sky });
  await s.prepare(isDark(time));
  waiting = false; scene = s; $('sun').hidden = false;
  if (!touched) $('sun').classList.add('ask');
  setTimeout(() => s.prepare(!isDark(want)), 1500);
}).catch((err) => { // no 3D here: the picture stays
  console.warn(err); waiting = false;
  document.body.classList.add('flat'); $('view').hidden = true; $('hint').textContent = 'Our day'; time = want;
});
window.arc = { setTime, get scene() { return scene; }, get time() { return time; } };
