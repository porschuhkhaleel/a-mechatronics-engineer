const STEPS = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500];
const SPAN = 3, W = 320, H = 176, HOLD = 5;

/** The oscilloscope: voltage from the black probe to the red one, over the last three seconds. */
export class Scope {
  private samples: { t: number; v: number }[] = [];
  private t = 0;
  private held = 0;
  private peak = 0;
  constructor(private canvas: HTMLCanvasElement) { canvas.width = W; canvas.height = H; }

  /** kick: a spike too short for one frame, or null. It freezes the picture for a while. */
  push(dt: number, volts: number, kick: number | null) {
    if (kick !== null && Math.abs(kick) > 1) {
      this.t += dt;
      this.samples.push({ t: this.t - 0.012, v: volts }, { t: this.t - 0.006, v: kick }, { t: this.t, v: volts });
      this.held = HOLD; this.peak = kick;
    }
    if (this.held > 0) { this.held -= dt; return; }
    this.t += dt;
    this.samples.push({ t: this.t, v: volts });
    while (this.samples.length && this.samples[0].t < this.t - SPAN) this.samples.shift();
  }

  draw(connected: boolean) {
    const g = this.canvas.getContext('2d')!, most = Math.max(...this.samples.map((s) => Math.abs(s.v)), 0.1);
    const step = STEPS.find((s) => s * 3.6 >= most) ?? 1000, y = (v: number) => H / 2 - (v / step) * 22, x = (t: number) => W - ((this.t - t) / SPAN) * W;
    g.fillStyle = '#0d1a15'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(130,190,150,0.2)'; g.lineWidth = 1; g.beginPath();
    for (let i = 1; i < 10; i++) { g.moveTo(i * 32, 0); g.lineTo(i * 32, H); }
    for (let i = 0; i < 8; i++) { g.moveTo(0, i * 22); g.lineTo(W, i * 22); }
    g.stroke();
    g.strokeStyle = 'rgba(130,190,150,0.55)'; g.beginPath(); g.moveTo(0, H / 2); g.lineTo(W, H / 2); g.stroke();
    if (connected) { g.strokeStyle = '#7ef0a6'; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath(); this.samples.forEach((s, i) => (i ? g.lineTo(x(s.t), y(s.v)) : g.moveTo(x(s.t), y(s.v)))); g.stroke(); }
    g.fillStyle = '#b9d8c4'; g.font = '600 15px "Barlow Semi Condensed", sans-serif'; g.textAlign = 'left';
    g.fillText(connected ? `${step} V per line, ${SPAN} s across` : 'Put both probes somewhere', 8, 18);
    if (this.held > 0) { g.fillStyle = '#ffd27a'; g.fillText(`Caught a spike: ${Math.round(this.peak)} V`.replace('-', '−'), 8, H - 9); }
  }
}
