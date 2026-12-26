// Everything on these pages talks to the water: pick a problem or a job and its
// word falls in, turn the wheel and the tap stops.
import { startWater } from './water.js';

const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const room = $('.room'), home = room.classList.contains('home'), canvas = $('canvas', room);
const mix = (a, b, k) => a + (b - a) * k, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
let water = null, moved = () => {};

// ---------- menu on phones ----------
const burger = $('.burger');
burger.addEventListener('click', () => burger.setAttribute('aria-expanded', burger.getAttribute('aria-expanded') !== 'true'));

// ---------- how the room is seen on a wide and on a tall screen ----------
const view = (a) => (a > 1.15
  ? { high: 3.05, eye: 1.62, mid: 1.42, word: [Math.min(4.6, 3.05 * a * 0.8), 1.5], tap: 0.52 - clamp(1.6 - a, 0, 0.5) * 0.4, lift: -0.14, duck: 0.5, duckX: -0.62, deep: home ? [-0.4, 0, 1.6] : null }
  : { high: 3.6, eye: 1.62, mid: 1.68, word: [3.6 * a * 0.7, a < 0.7 ? 1.2 : 1.5], tap: 0, lift: -0.3, duck: 0.4, duckX: home ? 0.5 : 0.72, frame: home && a < 0.8 ? [0, 0.17, 1] : null, deep: home ? [0, 1.02, 1.12] : null });

const say = (w) => { water?.setWord(w); moved(); };

// ---------- problems (home) ----------
const tabs = $$('[role=tab]');
let problem = tabs[0]?.dataset.say;
const pick = (t, focus) => {
  tabs.forEach((b) => { const on = b === t; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; $(`#${b.getAttribute('aria-controls')}`).hidden = !on; });
  problem = t.dataset.say; say(problem);
  if (focus) t.focus();
};
tabs.forEach((t, i) => {
  t.addEventListener('click', () => pick(t));
  t.addEventListener('keydown', (e) => { const s = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (s) { e.preventDefault(); pick(tabs[(i + s + tabs.length) % tabs.length], true); } });
});

// ---------- jobs (prices) ----------
const jobs = $$('.jobs button');
jobs.forEach((b) => b.addEventListener('click', () => { jobs.forEach((o) => o.setAttribute('aria-pressed', o === b)); say(b.dataset.say); }));

// ---------- chapters (services) ----------
const chapters = $$('.chapters article');
if (chapters.length) {
  const seen = new IntersectionObserver((list) => list.forEach((e) => { if (e.isIntersecting) say(e.target.dataset.say); }), { rootMargin: '-55% 0px -35% 0px' });
  chapters.forEach((c) => seen.observe(c));
}

// ---------- form (contact) ----------
const form = $('#form');
if (form) {
  $('#problem').addEventListener('change', (e) => say(e.target.selectedOptions[0].dataset.say));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const all = [...form.elements].filter((f) => f.willValidate), bad = all.filter((f) => !f.checkValidity());
    all.forEach((f) => f.setAttribute('aria-invalid', bad.includes(f)));
    if (bad.length) { $('#msg').textContent = 'Please fill in your name, phone number and street.'; bad[0].focus(); return; }
    $('#msg').textContent = 'This is a sample website, so nothing was sent. On your website this message comes to your email.';
    say('DONE');
  });
}

// ---------- the tap ----------
const valve = $('#valve'), meter = $('#meter b');
let open = home || room.classList.contains('short'), litres = 0;
const first = +room.dataset.level;
const setTap = (on) => {
  open = on;
  valve.setAttribute('aria-pressed', !on);
  valve.setAttribute('aria-label', on ? 'Turn the tap off' : 'Turn the tap on');
  water?.setTap(on); water?.setLevel(on ? (home ? 1.22 : first + 0.2) : first * 0.8, on ? 0.045 : 0.3);
  if (home) {
    $('h1').innerHTML = on ? 'Quick, turn off the&nbsp;tap' : 'Well done. Now&nbsp;call&nbsp;us';
    $('#say').textContent = on ? 'The red wheel is real. Give it a turn.' : `You stopped it after ${Math.round(litres)} litres. Turning off the main tap is always the first step.`;
  }
  moved();
};
valve.addEventListener('click', () => { valve.classList.remove('ask'); setTap(!open); });

// ---------- start ----------
const begin = async () => {
  water = await startWater({ canvas, word: room.dataset.word, level: first, calm, view, tapOn: open });
  room.classList.add('live');
  if (open) { water.setLevel(home ? 1.22 : first + 0.2, 0.045); valve.hidden = false; valve.classList.add('ask'); }
  if (!open) water.hideTap();
  const place = () => { const [x, y] = water.wheel(), s = Math.max(56, water.wheelSize() * 1.15); valve.style.cssText = `left:${x}px;top:${y}px;width:${s}px;height:${s}px`; };
  let near = true, last = performance.now(), deepWord = false;
  new IntersectionObserver(([e]) => { near = e.isIntersecting; }).observe(room);
  // Going down the first page is a dive: the water closes over the visitor.
  const dive = () => {
    if (!home) return;
    const h = canvas.clientHeight, k = clamp((scrollY - h * 0.12) / (h * 0.72), 0, 1);
    water.S.lookTo = k;
    const want = open ? 1.22 : first * 0.8;
    if (k > 0.02) water.setLevel(mix(want, 3.05, k), 3); else water.setLevel(want, open ? 0.045 : 0.3);
    if (k > 0.45 !== deepWord) { deepWord = k > 0.45; water.setWord(deepWord ? problem : room.dataset.word); }
  };
  if (calm) {
    moved = () => { dive(); water.S.look = water.S.lookTo; water.S.level = water.S.want; water.still(24); place(); };
    addEventListener('scroll', () => { clearTimeout(moved.t); moved.t = setTimeout(moved, 80); }, { passive: true });
    addEventListener('resize', moved); moved();
    return;
  }
  water.dropIn();
  const tick = (ms) => {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, (ms - last) / 1000); last = ms;
    if (!near || document.hidden) return;
    dive();
    if (open && meter) { litres += dt * 0.2 * 9; meter.textContent = Math.round(litres); }
    water.frame(dt); place();
  };
  requestAnimationFrame(tick);
};
begin().catch((err) => { console.warn(err); room.classList.add('flat'); if (home) $('#say').textContent = 'Close the main tap first. Then call us.'; });
window.plumber = { get water() { return water; }, setTap, pick: (i) => pick(tabs[i]) };
