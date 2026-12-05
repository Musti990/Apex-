// TOTT: Auswahl der besten Elf (4-3-3) und Bild im Cup-Look.
import { createCanvas, loadImage } from "@napi-rs/canvas";
import path from "node:path";
import { assetDir, fonts } from "./image.mjs";
import { club } from "./data.mjs";
import { teamLogo, drawFit } from "./teamlogo.mjs";

const GROUP = { goalkeeper: "gk", defender: "def", midfielder: "mid", forward: "fwd" };
const LINES = [ // 3-4-1-2
  { key: "fwd", label: "Sturm", short: "ST", n: 2 },
  { key: "cam", label: "Mittelfeld (offensiv)", short: "MF", n: 1 }, // EA kennt nur „Mittelfeld“ – deshalb auch hier MF
  { key: "mid", label: "Mittelfeld", short: "MF", n: 4 },
  { key: "def", label: "Abwehr", short: "IV", n: 3 },
  { key: "gk", label: "Tor", short: "TW", n: 1 },
];
const NEIGH = { gk: [], def: ["mid"], mid: ["def", "fwd"], cam: ["mid", "fwd"], fwd: ["mid"] };

/** Beste Durchschnittsnote, bei Gleichstand Torbeteiligungen, dann Einsätze */
const cmp = (a, b) => b.avg - a.avg || (b.goals + b.assists) - (a.goals + a.assists) || b.games - a.games || b.mom - a.mom;

/**
 * players: gesammelte Werte je Spieler ({ club, name, games, rSum, rGames, goals, assists, mom, cs, pos: {defender: 2, …} })
 * Rückgabe: { lines: [{ key, label, players: [..|null] }], pot, count, minGames }
 */
export function pickTott(players) {
  const list = players.filter((p) => p.rGames > 0).map((p) => {
    const main = Object.entries(p.pos || {}).sort((a, b) => b[1] - a[1])[0]?.[0];
    return { ...p, avg: p.rSum / p.rGames, main: GROUP[main] || "mid" };
  });
  const maxGames = Math.max(0, ...list.map((p) => p.games));
  const minGames = Math.max(1, Math.ceil(maxGames / 2)); // mindestens die Hälfte der Spiele des fleißigsten Spielers
  const ok = (p) => p.games >= minGames;
  const taken = new Set(), key = (p) => `${p.club}|${p.name}`;
  const slots = Object.fromEntries(LINES.map((l) => [l.key, []]));
  const take = (line, pool) => {
    for (const p of pool.sort(cmp)) {
      if (slots[line.key].length >= line.n) break;
      if (taken.has(key(p))) continue;
      taken.add(key(p)); slots[line.key].push(p);
    }
  };
  const order = ["gk", "def", "mid", "fwd", "cam"].map((k) => LINES.find((l) => l.key === k));
  for (const l of order) take(l, list.filter((p) => ok(p) && p.main === l.key));
  for (const l of order) take(l, list.filter((p) => ok(p) && NEIGH[l.key].includes(p.main)));
  for (const l of order) take(l, list.filter((p) => !ok(p) && p.main === l.key));
  for (const l of order) take(l, list.filter((p) => !ok(p) && NEIGH[l.key].includes(p.main)));
  const lines = LINES.map((l) => ({ ...l, players: Array.from({ length: l.n }, (_, i) => slots[l.key][i] || null) }));
  const pot = [...list.filter(ok)].sort(cmp)[0] || [...list].sort(cmp)[0] || null;
  return { lines, pot, count: taken.size, minGames };
}

// ---------- Bild ----------
const BLUE = "#ff5a1f", GOLD = "#f2c94c", TEXT = "#f2f2f5", MUTED = "#b7b9c4";
const rr = (x, X, Y, w, h, r) => { x.beginPath(); if (x.roundRect) x.roundRect(X, Y, w, h, r); else x.rect(X, Y, w, h); };
const star = (x, cx, cy, r, col) => { x.fillStyle = col; x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.42 : r; x.lineTo(cx + q * Math.cos(a), cy + q * Math.sin(a)); } x.closePath(); x.fill(); };
function fit(x, text, font, size, maxW, min = 10) { let s = size; while (s > min) { x.font = font.replace("{s}", s); if (x.measureText(text).width <= maxW) break; s -= 1; } x.font = font.replace("{s}", s); }
const center = (x, t, cx, y) => x.fillText(t, cx - x.measureText(t).width / 2, y);
function spaced(x, t, cx, y, sp) { const ws = [...t].map((c) => x.measureText(c).width), tw = ws.reduce((a, b) => a + b, 0) + sp * (t.length - 1); let px = cx - tw / 2; [...t].forEach((c, i) => { x.fillText(c, px, y); px += ws[i] + sp; }); return tw; }
const flags = new Map();
async function flagImg(name) {
  const tl = await teamLogo(name).catch(() => null); if (tl) return tl; // eigenes Team-Logo
  const code = club(name)?.code; if (!code) return null;
  if (!flags.has(code)) flags.set(code, await loadImage(path.join(assetDir(), `flags/${code}.png`)).catch(() => null));
  return flags.get(code);
}

async function card(x, p, cx, y, short, isPot) {
  const w = 220, h = 180, X = cx - w / 2, acc = isPot ? GOLD : BLUE;
  // Karte: dunkles Glas, oben leichter Farbschein
  x.shadowColor = isPot ? "rgba(242,201,76,.65)" : "rgba(0,0,0,.6)"; x.shadowBlur = isPot ? 30 : 18; x.shadowOffsetY = 6;
  x.fillStyle = "#0e1016"; rr(x, X, y, w, h, 18); x.fill(); x.shadowBlur = 0; x.shadowOffsetY = 0;
  x.save(); rr(x, X, y, w, h, 18); x.clip();
  const g = x.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, isPot ? "rgba(242,201,76,.30)" : "rgba(255,90,31,.22)"); g.addColorStop(0.55, "rgba(255,255,255,.02)"); g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g; x.fillRect(X, y, w, h);
  x.restore();
  x.strokeStyle = isPot ? GOLD : "rgba(255,90,31,.55)"; x.lineWidth = isPot ? 3 : 1.5; rr(x, X, y, w, h, 18); x.stroke();
  if (!p) { x.fillStyle = MUTED; x.font = "600 15px Montserrat"; center(x, "keine Daten", cx, y + h / 2 - 8); return; }
  // großes Team-Logo in der Mitte oben
  const fl = await flagImg(p.club), L = 84;
  if (fl) { x.shadowColor = isPot ? "rgba(242,201,76,.55)" : "rgba(255,90,31,.45)"; x.shadowBlur = 22; drawFit(x, fl, cx - L / 2, y + 14, L); x.shadowBlur = 0; }
  else { x.fillStyle = "#1f222c"; x.beginPath(); x.arc(cx, y + 14 + L / 2, L / 2 - 6, 0, 7); x.fill(); x.fillStyle = MUTED; x.font = '40px "Bebas Neue"'; center(x, p.club[0].toUpperCase(), cx, y + 14 + L / 2 - 20); }
  // Note oben links, Position darunter
  x.fillStyle = isPot ? GOLD : "#ffffff"; x.font = '40px "Bebas Neue"'; x.fillText(p.avg.toFixed(1), X + 14, y + 10);
  x.fillStyle = acc; x.font = "800 12px Montserrat"; x.fillText(short, X + 16, y + 52);
  if (isPot) star(x, X + w - 24, y + 26, 11, GOLD);
  // Name & Verein
  x.fillStyle = "#ffffff"; fit(x, p.name, "700 {s}px Montserrat", 19, w - 24, 11); center(x, p.name, cx, y + 102);
  x.fillStyle = MUTED; fit(x, p.club, "600 {s}px Montserrat", 12, w - 28, 9); center(x, p.club, cx, y + 127);
  // Werte – schlicht, ohne Kasten
  x.fillStyle = "rgba(255,255,255,.08)"; x.fillRect(X + 24, y + 149, w - 48, 1);
  x.fillStyle = "#ffd9c7"; x.font = "700 12px Montserrat";
  center(x, `${p.games} Sp · ${p.goals} T · ${p.assists} V${p.main === "gk" || p.main === "def" ? ` · ${p.cs} ZN` : ""}`, cx, y + 157);
}

export async function tottImage({ title, team, matches }) {
  fonts();
  const W = 1200, H = 1680;
  const c = createCanvas(W, H), x = c.getContext("2d");
  x.textBaseline = "top";
  let g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#07080c"); g.addColorStop(0.6, "#11131b"); g.addColorStop(1, "#050507"); x.fillStyle = g; x.fillRect(0, 0, W, H);
  // warmer Schein von oben, damit es lebendiger wirkt
  const hg = x.createRadialGradient(W / 2, 0, 20, W / 2, 0, 700); hg.addColorStop(0, "rgba(255,90,31,.28)"); hg.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = hg; x.fillRect(0, 0, W, 700);

  // Kopf
  // Apex-Logo oben links
  // Apex-Logo groß in der Mitte, darunter Titel
  try { const lg = await loadImage(path.join(assetDir(), "apex-logo.png")); const lw = 260, lh = lw * lg.height / lg.width; x.shadowColor = BLUE; x.shadowBlur = 30; x.drawImage(lg, W / 2 - lw / 2, 22, lw, lh); x.shadowBlur = 0; } catch {}
  x.font = '76px "Bebas Neue"'; const tg = x.createLinearGradient(0, 200, 0, 270); tg.addColorStop(0, "#ffffff"); tg.addColorStop(1, "#ffb08a");
  x.fillStyle = tg; x.shadowColor = "rgba(255,90,31,.6)"; x.shadowBlur = 22; center(x, "TEAM OF THE TOURNAMENT", W / 2, 196); x.shadowBlur = 0;
  x.fillStyle = TEXT; fit(x, title.toUpperCase(), "700 {s}px Montserrat", 20, W - 100); center(x, title.toUpperCase(), W / 2, 274);

  // Spielfeld
  const PX = 50, PY = 316, PW = W - 100, PH = 1100;
  x.save(); rr(x, PX, PY, PW, PH, 22); x.clip();
  for (let i = 0; i < 10; i++) { x.fillStyle = i % 2 ? "#15602f" : "#18703a"; x.fillRect(PX, PY + (PH / 10) * i, PW, PH / 10 + 1); }
  const vg = x.createRadialGradient(W / 2, PY + PH / 2, 100, W / 2, PY + PH / 2, 760); vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(5,5,8,.7)"); x.fillStyle = vg; x.fillRect(PX, PY, PW, PH);
  x.strokeStyle = "rgba(255,255,255,.22)"; x.lineWidth = 3;
  x.strokeRect(PX + 30, PY + 30, PW - 60, PH - 60);
  x.beginPath(); x.moveTo(PX + 30, PY + PH / 2); x.lineTo(PX + PW - 30, PY + PH / 2); x.stroke();
  x.beginPath(); x.arc(W / 2, PY + PH / 2, 95, 0, Math.PI * 2); x.stroke();
  x.strokeRect(W / 2 - 200, PY + 30, 400, 150); x.strokeRect(W / 2 - 200, PY + PH - 180, 400, 150);
  x.strokeRect(W / 2 - 90, PY + 30, 180, 60); x.strokeRect(W / 2 - 90, PY + PH - 90, 180, 60);
  x.restore();
  x.shadowColor = BLUE; x.shadowBlur = 20; x.strokeStyle = BLUE; x.lineWidth = 3; rr(x, PX, PY, PW, PH, 22); x.stroke(); x.shadowBlur = 0;

  // Spieler: Sturm oben, Tor unten
  const rowsY = { fwd: PY + 30, cam: PY + 228, mid: PY + 426, def: PY + 646, gk: PY + 868 };
  const xs = { 1: [W / 2], 2: [W / 2 - 170, W / 2 + 170], 3: [W / 2 - 300, W / 2, W / 2 + 300], 4: [W / 2 - 405, W / 2 - 135, W / 2 + 135, W / 2 + 405] };
  const isPot = (p) => p && team.pot && p.name === team.pot.name && p.club === team.pot.club;
  for (const l of team.lines) {
    const pos = xs[l.n];
    const yOff = (i) => (l.key === "mid" && (i === 1 || i === 2) ? 25 : l.key === "def" && i === 1 ? 15 : 0); // leichte Bögen wie bei echten Aufstellungen
    for (let i = 0; i < l.n; i++) await card(x, l.players[i], pos[i], rowsY[l.key] + yOff(i), l.short, isPot(l.players[i]));
  }

  // Spieler des Turniers
  const by = PY + PH + 30, bh = 160;
  x.fillStyle = "rgba(242,201,76,.08)"; rr(x, PX, by, PW, bh, 18); x.fill();
  x.strokeStyle = GOLD; x.lineWidth = 2; rr(x, PX, by, PW, bh, 18); x.stroke();
  const p = team.pot;
  x.fillStyle = GOLD; x.font = "800 15px Montserrat"; const lw = spaced(x, "SPIELER DES TURNIERS", W / 2, by + 20, 5);
  star(x, W / 2 - lw / 2 - 20, by + 29, 8, GOLD); star(x, W / 2 + lw / 2 + 20, by + 29, 8, GOLD);
  if (p) {
    const fl = await flagImg(p.club), L = 96;
    x.fillStyle = "#ffffff"; fit(x, p.name.toUpperCase(), '{s}px "Bebas Neue"', 66, PW - 300, 28);
    const nw = x.measureText(p.name.toUpperCase()).width, fx = W / 2 - (nw + (fl ? L + 20 : 0)) / 2;
    if (fl) { x.shadowColor = "rgba(242,201,76,.6)"; x.shadowBlur = 24; drawFit(x, fl, fx, by + 46, L); x.shadowBlur = 0; }
    x.fillText(p.name.toUpperCase(), fx + (fl ? L + 20 : 0), by + 50);
    x.fillStyle = MUTED; x.font = "600 17px Montserrat";
    x.fillText(`${p.club}  ·  Ø ${p.avg.toFixed(1)}  ·  ${p.goals} T  ·  ${p.assists} V${p.mom ? `  ·  ${p.mom}× MOTM` : ""}`, fx + (fl ? L + 20 : 0), by + 116);
  }
  x.fillStyle = "#7d7f8c"; x.font = "600 13px Montserrat"; center(x, "Apex Arena · Daten: EA SPORTS FC Pro Clubs · T = Tore · V = Vorlagen · ZN = Zu-null-Spiele", W / 2, H - 34);

  return c.toBuffer("image/png");
}
