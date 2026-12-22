// The result card: a designed breakdown, drawn from scratch on a canvas (not a screenshot).
// A crop of the real Milky Way holds your constellation, redrawn as clean vector stars and lines;
// underneath, your path through each chapter and how consistent your answers were.

const BASE = import.meta.env.BASE_URL;

export type CardData = {
  stance: string; who: string; says: string;
  belief: string; chain: string[]; ending: string; camp: string;
  nodes: { x: number; y: number }[]; view: { w: number; h: number };
  dream: string; sure: string; math: string; cave: string; sun: string; mooreYes: boolean; waxYes: boolean;
  tensions: string[]; sky: string;
};

const W = 1200, H = 1860, M = 80;
const INK = "#f4f7ff", DIM = "rgba(244,247,255,0.55)", FAINT = "rgba(244,247,255,0.14)";
const DISPLAY = "'Tilt Warp'", TEXT = "'Atkinson Hyperlegible'";

function load(src: string) { return new Promise<HTMLImageElement>((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = src; }); }

function wrap(x: CanvasRenderingContext2D, s: string, maxW: number) {
  const words = s.split(" "), lines: string[] = [];
  let line = "";
  for (const w of words) { const t = line ? line + " " + w : w; if (x.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line);
  return lines;
}

function roundRect(x: CanvasRenderingContext2D, rx: number, ry: number, w: number, h: number, r: number) {
  x.beginPath(); x.moveTo(rx + r, ry); x.arcTo(rx + w, ry, rx + w, ry + h, r); x.arcTo(rx + w, ry + h, rx, ry + h, r); x.arcTo(rx, ry + h, rx, ry, r); x.arcTo(rx, ry, rx + w, ry, r); x.closePath();
}

function star(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, r * 5);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.12, color); g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r * 5, 0, Math.PI * 2); x.fill();
  x.strokeStyle = "rgba(255,255,255,0.55)"; x.lineWidth = 1;
  x.beginPath(); x.moveTo(cx - r * 6, cy); x.lineTo(cx + r * 6, cy); x.moveTo(cx, cy - r * 6); x.lineTo(cx, cy + r * 6); x.stroke();
}

export async function makeCard(d: CardData) {
  await Promise.all([document.fonts.load(`64px ${DISPLAY}`), document.fonts.load(`20px ${TEXT}`), document.fonts.load(`bold 20px ${TEXT}`), document.fonts.load(`italic 20px ${TEXT}`)]);
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d")!;
  x.fillStyle = "#030305"; x.fillRect(0, 0, W, H);

  // ---------------------------------------------------------------- header
  x.fillStyle = INK; x.font = `34px ${DISPLAY}`; x.textBaseline = "alphabetic";
  x.fillText("How do you know?", M, 104);
  x.fillStyle = DIM; x.font = `bold 20px ${TEXT}`; x.textAlign = "right";
  x.fillText("My result", W - M, 102); x.textAlign = "left";

  // ---------------------------------------------------------------- hero: the real sky, your constellation
  const HX = M, HY = 140, HW = W - M * 2, HH = 640;
  x.save(); roundRect(x, HX, HY, HW, HH, 28); x.clip();
  try {
    const sky = await load(`${BASE}tex/sky_8k.jpg`);
    const sw = sky.width * 0.18, sh = sw * (HH / HW);
    x.filter = "brightness(1.9) contrast(1.1)";
    x.drawImage(sky, sky.width * 0.64, sky.height * 0.44, sw, sh, HX, HY, HW, HH);
    x.filter = "none";
  } catch { x.fillStyle = "#06070c"; x.fillRect(HX, HY, HW, HH); }
  const shade = x.createLinearGradient(0, HY, 0, HY + HH);
  shade.addColorStop(0, "rgba(3,3,5,0.15)"); shade.addColorStop(0.55, "rgba(3,3,5,0.25)"); shade.addColorStop(1, "rgba(3,3,5,0.92)");
  x.fillStyle = shade; x.fillRect(HX, HY, HW, HH);

  // fit the constellation into the upper part of the hero
  const pts = d.nodes.length ? d.nodes : [{ x: 0.5, y: 0.5 }];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of pts) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
  const bx = HX + 70, by = HY + 60, bw = HW * 0.62, bh = HH * 0.5;
  const s = Math.min(bw / Math.max(1, maxX - minX), bh / Math.max(1, maxY - minY));
  const ox = bx + (bw - (maxX - minX) * s) / 2 + HW * 0.12, oy = by + (bh - (maxY - minY) * s) / 2;
  const P = pts.map((p) => ({ x: ox + (p.x - minX) * s, y: oy + (p.y - minY) * s }));
  x.strokeStyle = "rgba(150,180,255,0.55)"; x.lineWidth = 1.5;
  x.beginPath(); P.forEach((p, i) => (i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y))); x.stroke();
  const temps = ["rgba(190,210,255,0.9)", "rgba(255,236,200,0.9)", "rgba(255,200,150,0.9)", "rgba(200,220,255,0.9)"];
  P.forEach((p, i) => {
    star(x, p.x, p.y, i === 0 ? 4 : 2.6, temps[i % temps.length]);
    const label = d.chain[i] ?? "";
    x.font = `${i === 0 ? "bold 22px" : "18px"} ${TEXT}`; x.fillStyle = i === 0 ? INK : "rgba(244,247,255,0.78)";
    const t = label.length > 42 ? label.slice(0, 40) + "\u2026" : label;
    x.fillText(t, p.x + 14, p.y + 6);
  });

  // stance, big, at the bottom of the hero
  x.shadowColor = "rgba(150,190,255,0.45)"; x.shadowBlur = 30;
  let big = 112; do { x.font = `${big}px ${DISPLAY}`; big -= 4; } while (x.measureText(d.stance).width > HW - 110 && big > 40);   // a long name gets smaller, never cut
  x.fillStyle = INK; x.fillText(d.stance, HX + 48, HY + HH - 92);
  x.shadowBlur = 0;
  x.fillStyle = DIM; x.font = `22px ${TEXT}`;
  x.fillText(d.who, HX + 52, HY + HH - 50);
  x.restore();

  // ---------------------------------------------------------------- your path, step by step
  const PY = HY + HH + 70;
  x.fillStyle = DIM; x.font = `bold 20px ${TEXT}`; x.fillText("Your path", M, PY);
  const steps: [string, string][] = [
    ["Sure of", d.belief],
    ["Reasons", `${d.ending} (${d.camp})`],
    ["The cave", d.cave],
    ["The dream", `${d.dream}. ${d.sure}.`],
    ["The demon", `Typed ${d.math}. The screen disagreed.`],
    ["Tomorrow's sun", d.sun],
    ["Moore's hands", d.mooreYes ? "A good answer" : "Not an answer"],
    ["Wax apple", d.waxYes ? "Could rule it out" : "Couldn't rule it out"],
    ["Way out", d.stance],
  ];
  let y = PY + 44;
  steps.forEach(([k, v], i) => {
    x.strokeStyle = FAINT; x.lineWidth = 1; x.beginPath(); x.arc(M + 14, y - 8, 14, 0, Math.PI * 2); x.stroke();
    x.fillStyle = INK; x.font = `bold 15px ${TEXT}`; x.textAlign = "center"; x.fillText(String(i + 1), M + 14, y - 3); x.textAlign = "left";
    x.fillStyle = DIM; x.font = `17px ${TEXT}`; x.fillText(k, M + 44, y - 12);
    x.fillStyle = INK; x.font = `24px ${DISPLAY}`;
    const lines = wrap(x, v, 560);
    lines.slice(0, 2).forEach((l, j) => x.fillText(l, M + 44, y + 16 + j * 28));
    y += 60 + (lines.length > 1 ? 28 : 0);
    if (i < steps.length - 1) { x.strokeStyle = FAINT; x.beginPath(); x.moveTo(M + 14, y - 66 + (lines.length > 1 ? 0 : 28) + 6); x.lineTo(M + 14, y - 22); x.stroke(); }
  });

  // ---------------------------------------------------------------- consistency gauge
  const n = d.tensions.length, score = Math.max(0, 100 - n * 25);
  const GX = W - M - 190, GY = PY + 180, GR = 130;
  x.fillStyle = DIM; x.font = `bold 20px ${TEXT}`; x.fillText("Consistency", GX - GR, PY);
  x.lineCap = "round";
  x.strokeStyle = FAINT; x.lineWidth = 14; x.beginPath(); x.arc(GX, GY, GR, Math.PI * 0.75, Math.PI * 2.25); x.stroke();
  const grad = x.createLinearGradient(GX - GR, GY, GX + GR, GY);
  grad.addColorStop(0, "#9fc2ff"); grad.addColorStop(1, "#ffffff");
  x.strokeStyle = grad; x.shadowColor = "rgba(160,200,255,0.8)"; x.shadowBlur = 18;
  x.beginPath(); x.arc(GX, GY, GR, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * (score / 100))); x.stroke();
  x.shadowBlur = 0; x.lineCap = "butt";
  x.fillStyle = INK; x.font = `88px ${DISPLAY}`; x.textAlign = "center"; x.fillText(String(score), GX, GY + 26);
  x.fillStyle = DIM; x.font = `18px ${TEXT}`; x.fillText(n === 0 ? "No contradictions" : `${n} contradiction${n > 1 ? "s" : ""}`, GX, GY + 62);
  x.textAlign = "left";
  let ty = GY + GR + 60;
  x.font = `18px ${TEXT}`;
  d.tensions.slice(0, 2).forEach((t) => {
    x.fillStyle = "#fff"; x.beginPath(); x.arc(GX - GR + 4, ty - 6, 3.5, 0, Math.PI * 2); x.fill();
    x.fillStyle = "rgba(244,247,255,0.78)";
    wrap(x, t, 300).slice(0, 4).forEach((l, j) => x.fillText(l, GX - GR + 20, ty + j * 25));
    ty += 4 * 25 + 14;
  });

  // ---------------------------------------------------------------- footer: what your answer says, and credits
  const FY = H - 190;
  x.strokeStyle = FAINT; x.lineWidth = 1; x.beginPath(); x.moveTo(M, FY - 40); x.lineTo(W - M, FY - 40); x.stroke();
  x.fillStyle = "rgba(244,247,255,0.85)"; x.font = `italic 22px ${TEXT}`;
  wrap(x, d.says, W - M * 2).slice(0, 3).forEach((l, j) => x.fillText(l, M, FY + j * 32));
  x.fillStyle = DIM; x.font = `17px ${TEXT}`;
  x.fillText("An explorable by Armaan Seth. Sky: NASA Deep Star Maps 2020, Gaia DR2 (ESA/Gaia/DPAC).", M, H - 60);
  return c.toDataURL("image/png");
}
