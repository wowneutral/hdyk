// The result card: drawn from scratch on a canvas (not a screenshot). A piece of the real Milky Way holds your
// constellation, redrawn as clean stars and lines; under it, your path through each chapter and how consistent your
// answers were.

const BASE = import.meta.env.BASE_URL;

export type CardData = {
  stance: string; who: string; says: string;
  belief: string; chain: string[]; reasons: string;
  nodes: { x: number; y: number }[]; view: { w: number; h: number };
  dream: string; demon: string; cave: string; sun: string; moore: string; wax: string;
  tensions: string[];
};

const W = 1200, H = 1900, M = 84;
const INK = "#fff", SOFT = "rgba(255,255,255,0.80)", DIM = "rgba(255,255,255,0.62)", HAIR = "rgba(255,255,255,0.20)";
const FACE = "Jost, Futura, sans-serif";
type Ctx = CanvasRenderingContext2D;

function load(src: string) { return new Promise<HTMLImageElement>((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = src; }); }

const face = (size: number, weight = 400) => `${weight} ${size}px ${FACE}`;
function wide(x: Ctx, s: string, size: number, weight = 400) { x.font = face(size, weight); return x.measureText(s).width; }
function put(x: Ctx, s: string, px: number, py: number, size: number, weight = 400) { x.font = face(size, weight); x.fillText(s, px, py); }
function wrap(s: string, max: number, measure: (t: string) => number) {
  const lines: string[] = []; let line = "";
  for (const w of s.split(" ")) { const t = line ? line + " " + w : w; if (line && measure(t) > max) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line); return lines;
}

function star(x: Ctx, cx: number, cy: number, r: number, tint: string) {
  x.save(); x.globalCompositeOperation = "lighter";
  let g = x.createRadialGradient(cx, cy, 0, cx, cy, r * 9); g.addColorStop(0, tint.replace("A", "0.75")); g.addColorStop(0.18, tint.replace("A", "0.20")); g.addColorStop(1, tint.replace("A", "0")); x.fillStyle = g; x.fillRect(cx - r * 9, cy - r * 9, r * 18, r * 18);
  for (const [dx, dy] of [[1, 0], [0, 1]]) { const L = r * 13; g = x.createLinearGradient(cx - dx * L, cy - dy * L, cx + dx * L, cy + dy * L); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,0.85)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.strokeStyle = g; x.lineWidth = 1.4; x.beginPath(); x.moveTo(cx - dx * L, cy - dy * L); x.lineTo(cx + dx * L, cy + dy * L); x.stroke(); }
  g = x.createRadialGradient(cx, cy, 0, cx, cy, r * 1.5); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.55, "rgba(255,255,255,0.95)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r * 1.5, 0, 7); x.fill(); x.restore();
}

export async function makeCard(d: CardData) {
  await Promise.all([face(24), face(64, 500)].map((f) => document.fonts.load(f, "Aa09").catch(() => [])));
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d")!; x.textBaseline = "alphabetic";
  x.fillStyle = "#050403"; x.fillRect(0, 0, W, H);

  // ---------------------------------------------------------------- the sky, edge to edge, going out into black
  const SKY = 960;
  try { x.drawImage(await load(`${BASE}tex/card_sky.webp`), 0, 0, W, SKY); } catch { /* the stars still stand on black */ }
  let g = x.createLinearGradient(0, 0, 0, SKY); g.addColorStop(0, "rgba(5,4,3,0.62)"); g.addColorStop(0.16, "rgba(5,4,3,0.12)"); g.addColorStop(0.5, "rgba(5,4,3,0.18)"); g.addColorStop(0.78, "rgba(5,4,3,0.80)"); g.addColorStop(1, "rgba(5,4,3,1)"); x.fillStyle = g; x.fillRect(0, 0, W, SKY + 1);
  g = x.createLinearGradient(0, 0, W * 0.8, 0); g.addColorStop(0, "rgba(5,4,3,0.55)"); g.addColorStop(1, "rgba(5,4,3,0)"); x.fillStyle = g; x.fillRect(0, 0, W, SKY);

  x.fillStyle = INK; put(x, "How do you know?", M, 112, 38, 500);
  x.fillStyle = SOFT; put(x, "My result", W - M - wide(x, "My result", 26), 112, 26);

  // ---------------------------------------------------------------- your constellation
  const pts = d.nodes, n = pts.length;
  const xs = pts.map((p) => p.x), minX = Math.min(...xs), maxX = Math.max(...xs), top = 196, bot = 590;
  // the stars keep their places from left to right, and share out the height evenly, so no two lines of words can touch
  const order = pts.map((p, i) => ({ i, y: p.y })).sort((a, b) => a.y - b.y).map((o) => o.i), P = pts.map(() => ({ x: 0, y: 0 }));
  order.forEach((i, row) => { P[i] = { x: 250 + ((pts[i].x - minX) / Math.max(1, maxX - minX)) * 210, y: n === 1 ? (top + bot) / 2 : top + ((bot - top) * row) / (n - 1) }; });
  x.strokeStyle = "rgba(190,210,255,0.55)"; x.lineWidth = 1.5; x.setLineDash([2, 7]); x.lineCap = "round"; x.beginPath(); P.forEach((p, i) => (i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y))); x.stroke(); x.setLineDash([]); x.lineCap = "butt";
  const tints = ["rgba(255,214,160,A)", "rgba(190,210,255,A)", "rgba(255,236,206,A)", "rgba(255,196,150,A)", "rgba(200,222,255,A)"];
  P.forEach((p, i) => {
    star(x, p.x, p.y, i === 0 ? 6 : 4, tints[i % tints.length]);
    const size = i === 0 ? 38 : 29, max = W - M - 20 - (p.x + 44); let t = d.chain[i] ?? ""; while (t.length > 8 && wide(x, t, size) > max) t = t.replace(/\u2026$/, "").replace(/\s*\S+$/, "") + "\u2026";
    x.shadowColor = "rgba(0,0,0,0.9)"; x.shadowBlur = 14; x.fillStyle = i === 0 ? INK : "rgba(255,255,255,0.86)"; put(x, t, p.x + 44, p.y + size * 0.31, size); x.shadowBlur = 0;
  });

  // ---------------------------------------------------------------- what kind of skeptic you are
  let big = 156; while (big > 60 && wide(x, d.stance, big, 500) > W - M * 2) big -= 4;       // a long name gets smaller, never cut
  x.fillStyle = INK; const BASEY = 806, WHO = BASEY + Math.max(50, big * 0.24) + 22; put(x, d.stance, M - 6, BASEY, big, 500);
  x.fillStyle = DIM; put(x, d.who, M, WHO, 26);
  x.fillStyle = SOFT; const says = wrap(d.says, W - M * 2, (t) => wide(x, t, 28)).slice(0, 4); says.forEach((l, i) => put(x, l, M, WHO + 54 + i * 38, 28));

  // ---------------------------------------------------------------- your path, step by step
  const PY = WHO + 54 + says.length * 38 + 48;
  x.strokeStyle = HAIR; x.lineWidth = 1; x.beginPath(); x.moveTo(M, PY - 44); x.lineTo(W - M, PY - 44); x.stroke();
  x.fillStyle = INK; put(x, "Your path", M, PY, 27, 500);
  const steps: [string, string][] = [
    ["Sure of", d.belief],
    ["Reasons", d.reasons],
    ["The cave", d.cave],
    ["The dream", d.dream],
    ["The demon", d.demon],
    ["Tomorrow's sun", d.sun],
    ["Moore's hands", d.moore],
    ["Wax apple", d.wax],
    ["Way out", d.stance],
  ];
  const rows = steps.map(([k, v]) => ({ k, v: wrap(v, 520, (t) => wide(x, t, 26)).slice(0, 2) })), need = rows.reduce((a, r) => a + 60 + (r.v.length - 1) * 30, 0), room = H - 128 - (PY + 46), step = Math.min(8, (room - need) / rows.length);
  let y = PY + 52;
  rows.forEach((r, i) => {
    const h = 60 + (r.v.length - 1) * 30 + step;
    if (i < rows.length - 1) { x.strokeStyle = HAIR; x.lineWidth = 1; x.beginPath(); x.moveTo(M + 8, y + 6); x.lineTo(M + 8, y + h - 18); x.stroke(); }
    x.fillStyle = INK; x.beginPath(); x.arc(M + 8, y - 6, 5, 0, 7); x.fill();
    x.fillStyle = DIM; put(x, r.k, M + 36, y - 9, 20);
    x.fillStyle = INK; r.v.forEach((l, j) => put(x, l, M + 36, y + 18 + j * 30, 26));
    y += h;
  });

  // ---------------------------------------------------------------- how well your answers fit together, on the ring of an eclipse
  const count = d.tensions.length, score = Math.max(0, 100 - count * 25), GX = W - M - 170, GY = PY + 214, GR = 126, A0 = -Math.PI / 2;
  x.fillStyle = INK; put(x, "Consistency", GX - wide(x, "Consistency", 27, 500) / 2, PY, 27, 500);
  x.save(); x.globalCompositeOperation = "lighter"; g = x.createRadialGradient(GX, GY, GR, GX, GY, GR * 1.75); g.addColorStop(0, `rgba(255,190,110,${0.12 + 0.30 * (score / 100)})`); g.addColorStop(0.35, `rgba(255,150,70,${0.03 + 0.10 * (score / 100)})`); g.addColorStop(1, "rgba(255,140,60,0)"); x.fillStyle = g; x.beginPath(); x.arc(GX, GY, GR * 1.75, 0, Math.PI * 2); x.moveTo(GX + GR, GY); x.arc(GX, GY, GR, 0, Math.PI * 2); x.fill("evenodd"); x.restore();
  x.strokeStyle = "rgba(255,226,184,0.26)"; x.lineWidth = 2; x.beginPath(); x.arc(GX, GY, GR, 0, 7); x.stroke();
  if (score > 0) { x.strokeStyle = "#fff3dc"; x.shadowColor = "rgba(255,190,110,0.95)"; x.shadowBlur = 26; x.lineWidth = 5; x.beginPath(); x.arc(GX, GY, GR, A0, A0 + Math.PI * 2 * (score / 100)); x.stroke(); x.stroke(); x.shadowBlur = 0; }
  star(x, GX + Math.cos(A0 + Math.PI * 2 * (score / 100)) * GR, GY + Math.sin(A0 + Math.PI * 2 * (score / 100)) * GR, 5, tints[0]);
  x.fillStyle = INK; x.font = face(104); x.textAlign = "center"; x.fillText(String(score), GX, GY + 32);
  x.textAlign = "left"; x.fillStyle = SOFT; const say = count === 0 ? "No contradictions" : `${count} contradiction${count > 1 ? "s" : ""}`; put(x, say, GX - wide(x, say, 21) / 2, GY + 68, 21);
  let ty = GY + GR + 66; x.font = face(20);
  for (const t of d.tensions) { const ls = wrap(t, 316, (q) => { x.font = face(20); return x.measureText(q).width; }); if (ty + ls.length * 25 > H - 92) break; x.fillStyle = INK; x.beginPath(); x.arc(GX - 164, ty - 7, 3.5, 0, 7); x.fill(); x.font = face(20); x.fillStyle = SOFT; ls.forEach((l, j) => x.fillText(l, GX - 144, ty + j * 25)); ty += ls.length * 25 + 18; }

  x.fillStyle = DIM; x.font = face(18);
  x.fillText("An explorable by Armaan Seth. Sky: NASA Deep Star Maps 2020, Gaia DR2 (ESA/Gaia/DPAC).", M, H - 66);
  return c.toDataURL("image/png");
}
