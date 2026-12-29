// Clutch Circuit pure game logic. No DOM, fully unit-testable.
export const LANES = 3;
export const JUNCTION_X = [0.36, 0.68];
export const RUN_SECONDS = 90;
export const ROUND_SECONDS = 20;

export function clampLane(lane) {
  if (!Number.isFinite(lane)) return 0;
  return Math.max(0, Math.min(LANES - 1, Math.trunc(lane)));
}
export function roundFor(elapsed) {
  if (!Number.isFinite(elapsed) || elapsed <= 0) return 1;
  return Math.floor(elapsed / ROUND_SECONDS) + 1;
}
export function speedForRound(round) { return 0.16 + (Math.max(1, round) - 1) * 0.035; } // track-lengths / sec
export function spawnIntervalForRound(round) { return Math.max(0.85, 1.9 - (Math.max(1, round) - 1) * 0.22); }

export function createGame(rng = Math.random) {
  return {
    rng, elapsed: 0, score: 0, lives: 3, combo: 0, bestCombo: 0,
    delivered: 0, missed: 0, packets: [], nextId: 1, spawnTimer: 0.4,
    // switches[column][lane] in {-1,0,1}: shift applied when a packet crosses
    switches: JUNCTION_X.map(() => [0, 0, 0]),
    over: false, events: [],
  };
}

export function toggleSwitch(game, col, lane) {
  if (!Number.isInteger(col) || !Number.isInteger(lane)) return null;
  if (col < 0 || col >= JUNCTION_X.length || lane < 0 || lane >= LANES) return null;
  const order = [0, -1, 1];
  const cur = game.switches[col][lane];
  const next = order[(order.indexOf(cur) + 1) % order.length];
  game.switches[col][lane] = next;
  return next;
}

export function spawnPacket(game) {
  // Clamp the roll so a custom rng returning 1, NaN or a negative
  // can never produce an out-of-range lane.
  const roll = () => {
    const v = game.rng();
    return Number.isFinite(v) ? Math.min(0.999999, Math.max(0, v)) : 0;
  };
  const target = Math.floor(roll() * LANES);
  let lane = Math.floor(roll() * LANES);
  if (lane === target) lane = (lane + 1 + Math.floor(roll() * (LANES - 1))) % LANES;
  const p = { id: game.nextId++, lane, target, x: 0, crossed: [false, false], flash: 0 };
  game.packets.push(p);
  return p;
}

export function step(game, dt) {
  if (game.over || !Number.isFinite(dt) || dt <= 0) return game.events.splice(0);
  game.elapsed += dt;
  const round = roundFor(game.elapsed);
  game.spawnTimer -= dt;
  if (game.spawnTimer <= 0 && game.elapsed < RUN_SECONDS) {
    spawnPacket(game);
    // Keep the sub-frame remainder so cadence does not drift, but never
    // bank a backlog of spawns after a long stall.
    game.spawnTimer = Math.max(0.05, spawnIntervalForRound(round) + game.spawnTimer);
  }
  const speed = speedForRound(round);
  for (const p of game.packets) {
    const prev = p.x;
    p.x += speed * dt;
    JUNCTION_X.forEach((jx, col) => {
      if (!p.crossed[col] && prev < jx && p.x >= jx) {
        p.crossed[col] = true;
        p.lane = clampLane(p.lane + game.switches[col][p.lane]);
        p.flash = 1;
      }
    });
  }
  const done = game.packets.filter(p => p.x >= 1);
  game.packets = game.packets.filter(p => p.x < 1);
  for (const p of done) {
    if (p.lane === p.target) {
      game.combo += 1; game.bestCombo = Math.max(game.bestCombo, game.combo);
      const pts = 10 * Math.min(game.combo, 8);
      game.score += pts; game.delivered += 1;
      game.events.push({ type: 'delivered', lane: p.lane, points: pts, combo: game.combo });
    } else {
      game.combo = 0; game.lives = Math.max(0, game.lives - 1); game.missed += 1;
      game.events.push({ type: 'missed', lane: p.lane, target: p.target, lives: game.lives });
    }
  }
  if (game.lives <= 0 || (game.elapsed >= RUN_SECONDS && game.packets.length === 0)) {
    game.over = true;
    game.events.push({ type: 'over', score: game.score });
  }
  return game.events.splice(0);
}

const cleanInitials = v => String(v || 'YOU').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'YOU';
const cleanScore = v => (Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);

export function addLeaderboardEntry(board, initials, score) {
  const existing = (Array.isArray(board) ? board : [])
    .filter(e => e && typeof e.initials === 'string' && Number.isFinite(e.score))
    .map(e => ({ initials: cleanInitials(e.initials), score: cleanScore(e.score) }));
  return [...existing, { initials: cleanInitials(initials), score: cleanScore(score) }]
    .sort((a, b) => b.score - a.score).slice(0, 10);
}
