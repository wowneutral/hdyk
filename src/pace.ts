// Keeps the picture moving. It watches how long frames take, and when they stay slow it draws fewer pixels. If fewer
// pixels made no difference then the pixels were not the problem (some phones hold every page to thirty frames a second
// to save the battery), so it gives them back. It may also have been slow only because the page was still loading, so
// once things run smoothly it tries going back up, one time.

export function pace(full: number, apply: (ratio: number) => void) {
  const steps = [1, 0.8, 0.64, 0.5].map((q) => full * q).filter((r, i) => !i || r >= 0.8);
  let i = 0, from = 0, slow = 0, fast = 0, avg = 0.016, before = 0, judge = 0, pause = 1, frames = 5, settled = steps.length < 2, tried = false, locked = settled;
  const settle = (seconds: number, count: number) => { pause = seconds; frames = count; slow = fast = 0; };
  const to = (k: number) => { i = k; settle(0.2, 3); apply(steps[k]); };
  return {
    /** Something new is on screen, or the loading is over: let it settle, then judge it afresh. */
    rest() { settle(1, 5); judge = 0; settled = locked; tried = false; },
    /** Call once a frame, before anything is drawn (changing size wipes the canvas), with the seconds since the last one. */
    frame(d: number) {
      if (settled || d > 2) return;                              // two whole seconds: the tab was out of sight
      if (pause > 0 || frames > 0) { pause -= d; frames--; avg = d; return; }
      avg += (d - avg) * Math.min(1, d * 2.5);
      if (judge > 0) {
        judge -= d; if (judge > 0 || avg < before * 0.9) return;
        if (i - from < 2 && i < steps.length - 1) { to(i + 1); judge = 1.3; } else { settled = true; locked = Math.abs(before - 1 / 30) < 0.002; to(from); }
        return;
      }
      if (d > 0.0225) { slow += Math.min(d, 0.1); fast = 0; } else { slow = Math.max(0, slow - d * 0.5); fast += d; }
      if (slow > 1.6 && i < steps.length - 1) { before = avg; from = i; to(i + 1); judge = 1.3; }
      else if (i > 0 && !tried && fast > 8) { tried = true; to(i - 1); }
    },
  };
}
