// Development helper: looks for flicker. Moves the pointer in tiny steps and counts pixels that jump and jump back.
const g = window.game;
export const flicker = async (place, steps = 14, stepPx = 1.5, at = [0.5, 0.5]) => {
  if (g.floor.open && g.floor.place !== place) { g.visit(place); for (let i = 0; i < 150; i++) g.update(1 / 60); }
  const gl = g.stage.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, shots = [];
  const grab = () => { g.stage.scene.updateMatrixWorld(); g.stage.render(); const b = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
  let x = innerWidth * at[0]; const y = innerHeight * at[1];
  const put = () => window.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, bubbles: true }));
  put(); for (let i = 0; i < 90; i++) g.update(1 / 60);
  const worst = { n: 0 }; const heat = new Map();
  for (let i = 0; i < steps; i++) {
    x += stepPx; put(); g.update(1 / 60); shots.push(grab()); if (shots.length > 3) shots.shift();
    if (shots.length < 3) continue;
    const [a, b, c] = shots; let n = 0;
    for (let p = 0; p < a.length; p += 4) { const l = (s) => s[p] + s[p + 1] + s[p + 2], A = l(a), B = l(b), C = l(c); if (Math.min(Math.abs(A - B), Math.abs(C - B)) > 90 && (A - B) * (C - B) > 0) { n++; const q = p / 4, k = `${Math.floor((q % W) / W * 16)},${Math.floor((1 - Math.floor(q / W) / H) * 8)}`; heat.set(k, (heat.get(k) ?? 0) + 1); } }
    if (n > worst.n) worst.n = n;
  }
  return { place, worst: worst.n, where: [...heat].sort((p, q) => q[1] - p[1]).slice(0, 5).map(([k, n]) => `${k}:${n}`).join(' ') };
};
