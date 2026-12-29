import { createGame, step, toggleSwitch, roundFor, addLeaderboardEntry, JUNCTION_X, RUN_SECONDS } from './logic.js';

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);
const COLORS = ['#22d3ee', '#fbbf24', '#f472b6'];
const W = 1100, H = 520;
const dpr = Math.min(2, window.devicePixelRatio || 1);
canvas.width = W * dpr; canvas.height = H * dpr;
const laneY = lane => 110 + lane * 150;
const trackX = x => 90 + x * (W - 240);
let game = createGame();
let running = false, paused = false, last = 0, sound = true, particles = [], shake = 0;
let board = [], popups = [], renderY = new Map();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = v => String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
try { const raw = JSON.parse(localStorage.getItem('clutch-circuit-top10') || '[]'); board = Array.isArray(raw) ? raw.filter(e => e && typeof e.initials === 'string' && Number.isFinite(e.score)).map(e => ({ initials: e.initials.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'YOU', score: Math.max(0, Math.floor(e.score)) })).sort((a, b) => b.score - a.score).slice(0, 10) : []; } catch { board = []; }

function renderBoard() {
  $('leaderboard').innerHTML = board.length
    ? board.map(e => `<li><b>${esc(e.initials)}</b> — ${Number(e.score) || 0}</li>`).join('')
    : '<li>No runs yet. Set the first score.</li>';
}
function beep(freq, dur = 0.09, type = 'sine') {
  if (!sound) return;
  try {
    const ac = beep.ac ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.12, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + dur);
  } catch { /* sound is optional */ }
}
function drawShape(shape, x, y, r, color) {
  ctx.fillStyle = color; ctx.strokeStyle = color;
  ctx.beginPath();
  if (shape === 0) ctx.arc(x, y, r, 0, Math.PI * 2);
  else if (shape === 1) { ctx.moveTo(x, y - r); ctx.lineTo(x + r, y + r); ctx.lineTo(x - r, y + r); ctx.closePath(); }
  else ctx.rect(x - r, y - r, r * 2, r * 2);
  ctx.fill();
}
function draw(animate = true) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.save();
  if (shake > 0 && !reducedMotion) { ctx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake); if (animate) shake *= 0.85; }
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#0a1428'); grad.addColorStop(1, '#120a24');
  ctx.fillStyle = grad; ctx.fillRect(-20, -20, W + 40, H + 40);
  // tracks
  for (let lane = 0; lane < 3; lane++) {
    ctx.strokeStyle = COLORS[lane] + '55'; ctx.lineWidth = 10; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(trackX(0), laneY(lane)); ctx.lineTo(trackX(1), laneY(lane)); ctx.stroke();
    // gate
    ctx.fillStyle = '#1b2a4a'; ctx.fillRect(trackX(0) - 34, laneY(lane) - 34, 16, 68);
    // core
    ctx.strokeStyle = COLORS[lane]; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(trackX(1) + 62, laneY(lane), 44, 0, Math.PI * 2); ctx.stroke();
    drawShape(lane, trackX(1) + 62, laneY(lane), 24, COLORS[lane]);
  }
  // route preview: dashed diagonal shows where each set junction sends a packet
  JUNCTION_X.forEach((jx, col) => {
    for (let lane = 0; lane < 3; lane++) {
      const dir = game.switches[col][lane];
      if (!dir) continue;
      const dest = Math.max(0, Math.min(2, lane + dir));
      ctx.strokeStyle = '#fbbf2488'; ctx.lineWidth = 4; ctx.setLineDash([8, 8]);
      ctx.beginPath(); ctx.moveTo(trackX(jx), laneY(lane));
      ctx.lineTo(trackX(Math.min(1, jx + 0.14)), laneY(dest)); ctx.stroke(); ctx.setLineDash([]);
    }
  });
  // junctions
  JUNCTION_X.forEach((jx, col) => {
    for (let lane = 0; lane < 3; lane++) {
      const x = trackX(jx), y = laneY(lane), dir = game.switches[col][lane];
      ctx.fillStyle = '#0d1b33'; ctx.strokeStyle = dir === 0 ? '#3b548a' : '#fbbf24'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y, 30, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = dir === 0 ? '#9fb0d0' : '#fbbf24';
      ctx.font = 'bold 26px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(dir === -1 ? '▲' : dir === 1 ? '▼' : '●', x, y + 1);
      ctx.font = 'bold 13px system-ui'; ctx.fillStyle = '#64748b';
      ctx.fillText(String(col * 3 + lane + 1), x, y + 46);
    }
  });
  // packets
  const seen = new Set();
  for (const p of game.packets) {
    seen.add(p.id);
    const x = trackX(p.x);
    const targetY = laneY(p.lane);
    const prevY = renderY.get(p.id) ?? targetY;
    const y = reducedMotion ? targetY : animate ? prevY + (targetY - prevY) * 0.22 : prevY;
    renderY.set(p.id, y);
    ctx.shadowColor = COLORS[p.target]; ctx.shadowBlur = 22;
    drawShape(p.target, x, y, 20, COLORS[p.target]);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, 27, 0, Math.PI * 2); ctx.stroke();
  }
  for (const id of renderY.keys()) if (!seen.has(id)) renderY.delete(id);
  // floating score popups
  popups = popups.filter(pp => pp.life > 0);
  for (const pp of popups) { if (animate) { pp.y -= 0.7; pp.life -= 0.02; } ctx.globalAlpha = Math.max(0, pp.life); ctx.fillStyle = pp.color; ctx.font = 'bold 24px system-ui'; ctx.textAlign = 'center'; ctx.fillText(pp.text, pp.x, pp.y); }
  ctx.globalAlpha = 1;
  // particles
  particles = particles.filter(pt => pt.life > 0);
  for (const pt of particles) {
    if (animate) { pt.x += pt.vx; pt.y += pt.vy; pt.life -= 0.03; }
    ctx.globalAlpha = Math.max(0, pt.life); ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}
function hud() {
  $('score').textContent = game.score;
  $('combo').textContent = '×' + game.combo;
  $('lives').textContent = '♥'.repeat(Math.max(0, game.lives)) || '—';
  $('round').textContent = roundFor(game.elapsed);
  const left = Math.max(0, Math.ceil(RUN_SECONDS - game.elapsed)); $('time').textContent = left; $('time').style.color = left <= 10 && running ? '#f472b6' : '';
}
function burst(lane, color) {
  for (let i = 0; i < (reducedMotion ? 0 : 22); i++) particles.push({
    x: trackX(1) + 62, y: laneY(lane),
    vx: (Math.random() - .5) * 7, vy: (Math.random() - .5) * 7,
    life: 1, color,
  });
}
function endRun() {
  running = false; paused = false;
  $('pauseBtn').textContent = 'Pause'; $('pauseBtn').disabled = true;
  $('overlayTitle').textContent = `Run over — ${game.score} points`;
  $('overlayText').textContent = `${game.delivered} delivered · best combo ×${game.bestCombo} · ${game.missed} missed. Add your initials, then run it back.`;
  $('initialsRow').hidden = false;
  $('startBtn').textContent = 'Save score & play again';
  $('overlay').hidden = false;
  beep(220, 0.25, 'triangle');
}
function frame(ts) {
  if (!running) { draw(false); return; }
  const dt = Math.min(0.05, (ts - last) / 1000 || 0);
  last = ts;
  if (!paused) {
    for (const ev of step(game, dt)) {
      if (ev.type === 'delivered') { burst(ev.lane, COLORS[ev.lane]); popups.push({ x: trackX(1) + 62, y: laneY(ev.lane) - 56, text: '+' + ev.points, color: COLORS[ev.lane], life: 1 }); beep(520 + ev.combo * 60); }
      if (ev.type === 'missed') { shake = 14; beep(140, 0.2, 'sawtooth'); }
      if (ev.type === 'over') endRun();
    }
    hud();
  }
  draw(!paused);
  if (running) requestAnimationFrame(frame);
}
function start() {
  if (!$('initialsRow').hidden && game.score > 0) {
    board = addLeaderboardEntry(board, $('initials').value, game.score);
    try { localStorage.setItem('clutch-circuit-top10', JSON.stringify(board)); } catch { /* private mode */ }
    renderBoard();
  }
  game = createGame(); particles = []; popups = []; renderY.clear(); paused = false; running = true; last = performance.now();
  $('overlay').hidden = true; $('initialsRow').hidden = true;
  $('pauseBtn').textContent = 'Pause'; $('pauseBtn').disabled = false;
  hud(); requestAnimationFrame(frame);
}
function toggleAt(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  const x = (clientX - r.left) * W / r.width, y = (clientY - r.top) * H / r.height;
  let best = null, bestDist = 78;
  JUNCTION_X.forEach((jx, col) => {
    for (let lane = 0; lane < 3; lane++) {
      const d = Math.hypot(x - trackX(jx), y - laneY(lane));
      if (d < bestDist) { bestDist = d; best = [col, lane]; }
    }
  });
  if (best) { toggleSwitch(game, best[0], best[1]); beep(700, 0.05); draw(false); }
}
canvas.addEventListener('pointerdown', e => { if (running && !paused) toggleAt(e.clientX, e.clientY); });
$('startBtn').addEventListener('click', start);
$('pauseBtn').addEventListener('click', () => {
  if (!running) return;
  paused = !paused; $('pauseBtn').textContent = paused ? 'Resume' : 'Pause';
});
$('soundBtn').addEventListener('click', () => {
  sound = !sound;
  $('soundBtn').textContent = sound ? 'Sound on' : 'Sound off';
  $('soundBtn').setAttribute('aria-pressed', String(sound));
});
document.addEventListener('keydown', e => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
    if (e.key === 'Enter') { e.preventDefault(); start(); }
    return;
  }
  if (e.target && e.target.tagName === 'BUTTON') return; // native Space/Enter activation
  if (e.code === 'Space') { e.preventDefault(); running ? $('pauseBtn').click() : start(); }
  const n = Number(e.key);
  if (running && !paused && n >= 1 && n <= 6) {
    toggleSwitch(game, Math.floor((n - 1) / 3), (n - 1) % 3); beep(700, 0.05); draw(false);
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && running && !paused) $('pauseBtn').click();
});
window.addEventListener('blur', () => { if (running && !paused) $('pauseBtn').click(); });
renderBoard(); hud(); draw(false);

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* offline cache is progressive enhancement */ });
}
