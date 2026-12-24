import * as THREE from 'three';
import type { JobData } from '../content/jobs';
import { Mozi, treatModel } from '../render/cat';
import { Effects } from '../render/fx';
import { Hand } from '../render/hands';
import { MODE_NAMES, MeterView } from '../render/meterView';
import { BULK, FOOTPRINT, GRIP_HEIGHT, PartView, targetRing } from '../render/partViews';
import { blocks } from '../render/ropes';
import { Professor } from '../render/professor';
import { MAT, Room } from '../render/room';
import { DESK, ease } from '../render/sculpt';
import { Stage } from '../render/stage';
import type { Settings } from '../save/settings';
import { Bench, WIRE_COLOURS, partOf, type FailureEvent, type WireColour } from '../sim/bench';
import { hintFor } from '../sim/hints';
import { ampsText, explainFailure, judge } from '../sim/judge';
import { formatReading } from '../sim/multimeter';
import { colourBands, partName, type PartSpec } from '../sim/parts';
import { Sound } from '../ui/audio';
import { Hud, type Tool } from '../ui/hud';
import { CatMood } from './catMood';
import { freeSpot } from './placement';
import { LeadView } from './wireViews';

const TURN = Math.PI / 4;
/** Pixels. Generous when a lead or probe is in hand, tighter when just looking. */
const SNAP = { idle: 30, holding: 72 };
const DRAG = 7;

type Hover =
  | { kind: 'none' } | { kind: 'terminal'; id: string } | { kind: 'part'; id: string } | { kind: 'wire'; id: string }
  | { kind: 'bin'; index: number } | { kind: 'probe'; colour: 'red' | 'black' } | { kind: 'meter' } | { kind: 'ticket' } | { kind: 'notes' } | { kind: 'professor' }
  | { kind: 'cat' } | { kind: 'treats' };

interface Carry { view: PartView; id: string | null; spec: PartSpec; rot: number; offset: THREE.Vector3 }

export class Game {
  readonly bench = new Bench({ seed: (Math.random() * 2 ** 31) | 0 });
  private stage: Stage;
  private room: Room;
  private professor = new Professor();
  private right = new Hand(1);
  private left = new Hand(-1);
  private mozi = new Mozi();
  private mood = new CatMood();
  /** A treat between the fingers, and whether it is being held out to her. */
  private treat: { model: THREE.Mesh; given: boolean } | null = null;
  private petting = false;
  /** The hand on her fur: where on her, the pointer then, and seconds since it got there. */
  private stroking: { last: THREE.Vector3; pointer: THREE.Vector2; time: number; away: number } | null = null;
  private chew = 0;
  private meter: MeterView;
  private fx: Effects;
  private sound = new Sound();
  private hud: Hud;
  private rings = targetRing();

  private views = new Map<string, PartView>();
  private leads = new Map<string, LeadView>();

  private pointer = new THREE.Vector2(0, 0);
  private px = { x: innerWidth / 2, y: innerHeight * 0.6 };
  private ray = new THREE.Raycaster();
  /** Cursor on the bench surface, and on whatever it is over. */
  private onBench = new THREE.Vector3();
  private onThing = new THREE.Vector3();
  private hover: Hover = { kind: 'none' };
  private lastSnap = '';

  private tool: Tool = 'hands';
  private colour: WireColour = 'red';
  private wiring: { from: string; lead: LeadView } | null = null;
  private carry: Carry | null = null;
  private press: { x: number; y: number; moved: boolean; part: string | null } | null = null;

  private started = false;
  private locked = false;
  private flipToken = 0;
  private flipping: { id: string; time: number; wait: number } | null = null;
  private brokeSinceFlip = false;
  private celebrated = false;
  private benchCount = 0;
  private burnt = 0;
  private idleLine = 0;
  /** The professor stays at least until this time. */
  private stayUntil = 0;
  private lastHint = '';
  private solutionSeen = false;
  private time = 0;
  private timers: { at: number; run: () => void }[] = [];
  private lcdClock = 0;
  private smokeClock = 0;
  private frames = { count: 0, time: 0, worst: 0 };

  constructor(canvas: HTMLCanvasElement, private job: JobData, settings: Settings) {
    this.stage = new Stage(canvas);
    this.room = new Room(job.shelf, job.title, this.stage.shadow.target.texture);
    const { scene } = this.stage;
    scene.add(this.room.group, this.professor.group, this.mozi.group, this.mozi.jar, this.right.group, this.left.group, this.rings);
    this.rings.count = 0; this.rings.renderOrder = 5; this.rings.frustumCulled = false; this.rings.raycast = () => {};
    this.meter = new MeterView(scene);
    this.fx = new Effects(scene);
    canvas.classList.add('titled');

    this.hud = new Hud({
      tool: (t) => this.setTool(t),
      colour: (c) => { this.colour = c; if (this.wiring) this.wiring.lead.recolour(c); this.sound.tick(); },
      undo: () => this.undo(false), redo: () => this.undo(true),
      fuse: () => { this.bench.replaceMeterFuse(); this.sound.clipSnap(); },
      restart: () => { this.setUpBench(); this.summon(() => this.say(this.job.lines.intro[0])); },
      hint: () => this.hint(),
      solution: () => { this.solutionSeen = true; this.hud.showSolution(this.job); },
      notes: (text) => this.room.showNotes(text),
      settings: (s) => this.applySettings(s),
    }, settings);
    this.hud.setTicket(job);
    this.hud.applySettings();
    this.room.showNotes(this.hud.notes);
    this.hud.onStart(() => {
      this.started = true;
      canvas.classList.remove('titled');
      this.sound.start();
      this.sound.jingle();
      this.stayUntil = this.time + 2;
      this.after(0.7, () => this.say(this.job.lines.intro[0]));
    });
    this.setUpBench();
    this.stage.warmUp();
    this.listen(canvas);
  }

  run() {
    this.stage.renderer.setAnimationLoop((now) => {
      const dt = Math.min((now - this.last) / 1000, 0.1);
      this.countFrame((now - this.last) / 1000);
      this.stage.watchSpeed((now - this.last) / 1000);
      this.last = now;
      this.update(dt);
      this.stage.render();
    });
  }
  private last = performance.now();

  // ---- set-up ----

  private setUpBench() {
    this.dropEverything();
    for (const p of this.bench.parts) this.bench.removePart(p.id);
    this.job.startParts.forEach((p) => this.bench.addPart(p.spec, p.x, p.z, p.rot));
    this.bench.clearHistory();
    this.bench.meter.mode = 'off';
    this.bench.replaceMeterFuse();
    this.burnt = 0;
    this.celebrated = false;
    this.lastHint = '';
    this.solutionSeen = false;
    this.benchCount++;
    this.flipToken++;
    this.setTool('hands');
    this.sync();
  }

  private applySettings(s: Settings) {
    this.stage.calm = this.fx.calm = s.reducedMotion;
    this.stage.setQuality(s.quality);
    this.sound.setVolume(s.volume, s.muted);
    this.sound.purring = s.purring;
  }
  private get calm() { return this.hud.settings.reducedMotion; }

  /** Makes the models match the bench after any edit. */
  private sync() {
    const { scene } = this.stage;
    for (const [id, view] of this.views) if (!this.bench.part(id)) { view.dispose(); this.views.delete(id); }
    for (const p of this.bench.parts) {
      if (this.views.has(p.id)) continue;
      const view = new PartView(p.spec, p.id);
      view.group.position.set(p.x, 0, p.z);
      view.group.rotation.y = -p.rot * TURN;
      scene.add(view.group);
      this.views.set(p.id, view);
    }
    for (const [id, lead] of this.leads) if (!this.bench.wires.some((w) => w.id === id)) { lead.dispose(); this.leads.delete(id); }
    for (const w of this.bench.wires) {
      const lead = this.leads.get(w.id);
      if (lead) lead.recolour(w.colour);
      else this.leads.set(w.id, new LeadView(scene, w.colour, this.terminalAt(w.a), this.terminalAt(w.b), this.bowFor(w.id)));
    }
    this.hud.tools(this.tool, this.colour, this.bench.canUndo, this.bench.canRedo);
  }
  private bowFor(id: string) { const n = Number(id.replace(/\D/g, '')) || 0; return ((n % 3) - 1) * 0.35 + 0.12; }

  private terminalAt(id: string, out = new THREE.Vector3()) {
    const view = this.views.get(partOf(id));
    const i = view?.terminals.findIndex((t) => t.id === id) ?? -1;
    return view && i >= 0 ? view.terminalWorld(i, out) : out.set(0, 0, 0);
  }

  // ---- speech and timing ----

  private say(text: string) { this.hud.say(text); this.sound.mumble(text); this.professor.speak(Math.min(2.6, text.length / 28)); }
  /** Feedback that is not worth fetching the professor for: his words if he is here, otherwise a slip of paper. */
  private tell(text: string, foot = '') { if (this.professor.here && !foot) this.say(text); else this.hud.say(text, 'note', foot); }

  /** Calls the professor in, then does something once he is standing there. */
  private summon(then: () => void) {
    const wait = this.professor.here || this.calm ? 0 : 0.85;
    this.professor.come();
    this.stayUntil = this.time + wait + 2;
    this.after(wait, then);
  }
  /** He hands out the job, then has somewhere else to be. */
  private dismissProfessor() {
    if (!this.started || !this.professor.here || this.time < this.stayUntil || this.hud.professorTalking || this.hud.modalOpen) return;
    this.professor.go();
  }

  private hint() {
    if (this.locked) return;
    if (this.solutionSeen) { this.hud.showSolution(this.job); return; }
    const text = hintFor(this.bench, this.job.goal);
    // Same bench, same hint: a second click means they want more than a nudge.
    if (text === this.lastHint) { this.hud.open('warn-box'); return; }
    this.lastHint = text;
    this.sound.tick();
    this.tell(text, 'Still stuck? Click Hint again to see the solution.');
  }

  private after(seconds: number, run: () => void) { this.timers.push({ at: this.time + seconds, run }); }

  // ---- input ----

  private listen(canvas: HTMLCanvasElement) {
    addEventListener('resize', () => this.stage.resize());
    addEventListener('pointermove', (e) => {
      this.px = { x: e.clientX, y: e.clientY };
      this.pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
      const press = this.press;
      if (press && !press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) > DRAG) {
        press.moved = true;
        if (press.part) this.pickUp(press.part);
      }
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.started) return;
      this.pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
      this.px = { x: e.clientX, y: e.clientY };
      this.look();
      if (e.button === 0) { this.press = { x: e.clientX, y: e.clientY, moved: false, part: null }; this.leftDown(); }
      if (e.button === 2) this.rightDown();
    });
    addEventListener('pointerup', (e) => { if (e.button === 0) { this.look(); this.leftUp(); this.press = null; this.petting = false; } });
    addEventListener('contextmenu', (e) => { if (!(e.target instanceof HTMLTextAreaElement)) e.preventDefault(); });
    addEventListener('blur', () => { this.press = null; this.petting = false; });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (!this.started || this.locked) return;
      const was = this.stage.zoom;
      this.stage.zoom = Math.max(0, Math.min(1, was - e.deltaY * 0.0014));
      if (this.stage.zoom > was) this.aimCamera(this.onBench, was === 0 ? 1 : 0.35);
    }, { passive: false });
    addEventListener('keydown', (e) => this.key(e));
  }

  private aimCamera(at: THREE.Vector3, share = 1) {
    const goal = new THREE.Vector3(Math.max(-6.5, Math.min(7, at.x)), 0.3, Math.max(-3.4, Math.min(2.6, at.z)));
    this.stage.focus.lerp(goal, share);
  }

  private key(e: KeyboardEvent) {
    if (!this.started || this.hud.modalOpen) return;
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (k === 'z') { e.preventDefault(); this.undo(e.shiftKey); }
      if (k === 'y') { e.preventDefault(); this.undo(true); }
      return;
    }
    if (k === '1') this.setTool('hands');
    else if (k === '2') this.setTool('red');
    else if (k === '3') this.setTool('black');
    else if (k === 'r') this.rotate(e.shiftKey ? -1 : 1);
    else if (k === 'c') this.cycleColour();
    else if (k === ' ') { e.preventDefault(); this.stage.zoom = 0; }
    else if (k === 'delete' || k === 'backspace') this.rightDown();
    else if (k === 'escape') {
      if (this.wiring || this.carry || this.treat) this.dropEverything();
      else if (this.tool !== 'hands') this.setTool('hands');
      else this.stage.zoom = 0;
    }
  }

  private setTool(tool: Tool) {
    if (this.wiring || this.carry || this.treat) this.dropEverything();
    if (tool !== 'hands' && this.bench.meter[tool]) this.bench.placeProbe(tool, null);
    if (tool !== this.tool && this.started) this.sound.pick();
    this.tool = tool;
    this.hud.tools(tool, this.colour, this.bench.canUndo, this.bench.canRedo);
  }

  private cycleColour() {
    const next = (c: WireColour) => WIRE_COLOURS[(WIRE_COLOURS.indexOf(c) + 1) % WIRE_COLOURS.length];
    this.sound.tick();
    if (this.hover.kind === 'wire') {
      const id = this.hover.id;
      this.bench.recolourWire(id, next(this.bench.wires.find((w) => w.id === id)!.colour));
      this.sync();
      return;
    }
    this.colour = next(this.colour);
    this.wiring?.lead.recolour(this.colour);
    this.hud.tools(this.tool, this.colour, this.bench.canUndo, this.bench.canRedo);
  }

  private rotate(by: number) {
    if (this.carry) { this.carry.rot += by; this.sound.tick(); return; }
    const id = this.hover.kind === 'part' ? this.hover.id : this.hover.kind === 'terminal' ? partOf(this.hover.id) : null;
    const p = id ? this.bench.part(id) : null;
    if (!p) return;
    this.bench.movePart(p.id, p.x, p.z, p.rot + by);
    this.views.get(p.id)!.bounce(0.6);
    this.sound.tick();
    this.sync();
  }

  private undo(redo: boolean) {
    if (this.locked) return;
    this.dropEverything();
    if (redo ? this.bench.redo() : this.bench.undo()) { this.sound.unclip(); this.sync(); }
  }

  private leftDown() {
    if (this.locked) return;
    const h = this.hover;
    if (this.wiring) { if (h.kind === 'terminal') this.finishWire(h.id); return; }
    if (this.carry) { this.putDown(); return; }
    if (this.treat) { if (h.kind === 'cat') this.giveTreat(); else if (h.kind === 'treats') this.dropEverything(); return; }
    if (this.tool !== 'hands') {
      if (h.kind === 'terminal') { this.touchProbe(this.tool, h.id); return; }
      if (h.kind !== 'meter' && h.kind !== 'ticket' && h.kind !== 'notes' && h.kind !== 'professor' && h.kind !== 'probe') return;
    }
    switch (h.kind) {
      case 'terminal': this.startWire(h.id); break;
      case 'part': this.press!.part = h.id; break;
      case 'bin': this.takeFromBin(h.index); break;
      case 'wire': this.bench.recolourWire(h.id, this.colour); this.sound.tick(); this.sync(); break;
      case 'probe': this.setTool(h.colour); break;
      case 'ticket': this.sound.pick(); this.hud.open('ticket-box'); break;
      case 'notes': this.sound.pick(); this.hud.open('notes-box'); break;
      case 'professor': this.say(this.job.lines.idle[this.idleLine++ % this.job.lines.idle.length]); break;
      case 'meter': this.useMeter(); break;
      case 'cat': this.petting = true; break;
      case 'treats': this.takeTreat(); break;
    }
  }

  private leftUp() {
    const press = this.press;
    if (!press || this.locked) return;
    if (press.moved) {
      if (this.wiring && this.hover.kind === 'terminal') this.finishWire(this.hover.id);
      else if (this.carry) this.putDown();
    } else if (press.part) {
      if (this.bench.part(press.part)?.spec.kind === 'switch') this.flip(press.part);
      else this.pickUp(press.part);
    }
  }

  private rightDown() {
    if (this.locked) return;
    if (this.wiring || this.carry || this.treat) { this.dropEverything(); return; }
    const h = this.hover;
    if (h.kind === 'probe' || (h.kind === 'none' && this.tool !== 'hands')) {
      if (h.kind === 'probe') this.bench.placeProbe(h.colour, null);
      this.setTool('hands');
      return;
    }
    if (h.kind === 'terminal') {
      const probe = (['red', 'black'] as const).find((c) => this.bench.meter[c] === h.id);
      if (probe) { this.bench.placeProbe(probe, null); this.sound.unclip(); return; }
      const wire = [...this.bench.wires].reverse().find((w) => w.a === h.id || w.b === h.id);
      if (wire) { this.bench.removeWire(wire.id); this.sound.unclip(); this.sync(); }
      return;
    }
    if (h.kind === 'wire') { this.bench.removeWire(h.id); this.sound.unclip(); this.sync(); }
    if (h.kind === 'part') {
      this.fx.smoke(this.views.get(h.id)!.group.position.clone().setY(0.5), 4);
      this.bench.removePart(h.id); this.sound.drop(); this.sync();
    }
  }

  // ---- wiring ----

  private startWire(from: string) {
    const at = this.terminalAt(from);
    const lead = new LeadView(this.stage.scene, this.colour, at, this.onBench.clone(), 0.2);
    lead.bite(0);
    this.wiring = { from, lead };
    this.sound.clipOpen();
  }

  private finishWire(to: string) {
    const { wiring } = this;
    if (!wiring || to === wiring.from) return;
    const id = this.bench.addWire(wiring.from, to, this.colour);
    this.wiring = null;
    if (!id) { wiring.lead.dispose(); this.sound.unclip(); this.hud.tip('Those two are already joined.'); return; }
    this.leads.set(id, wiring.lead); // the lead in hand becomes the finished one, still swinging
    wiring.lead.bite(1);
    this.views.get(partOf(to))?.bounce(0.55);
    this.sound.clipSnap();
    this.sync();
  }

  private dropEverything() {
    if (this.wiring) { this.wiring.lead.dispose(); this.wiring = null; this.sound.unclip(); }
    if (this.carry) {
      if (!this.carry.id) this.carry.view.dispose();
      this.carry = null;
      this.sound.unclip();
    }
    if (this.treat && !this.treat.given) { this.treat.model.removeFromParent(); this.treat = null; this.sound.unclip(); }
  }

  // ---- Mozi: company, and nothing else ----

  private takeTreat() {
    this.treat = { model: treatModel(), given: false };
    this.stage.scene.add(this.treat.model);
    this.sound.pick();
  }
  private giveTreat() {
    if (this.treat && !this.treat.given && this.mood.feed()) this.treat.given = true;
  }

  private updateMozi(dt: number) {
    const { mood } = this;
    // Moving over her is enough. The first moment does not count, so just passing by does not set her off.
    const on = this.hover.kind === 'cat';
    if (this.stroking) this.stroking.away = on ? 0 : this.stroking.away + dt;
    // Slipping off an ear for a moment does not lift the hand.
    if (this.treat || (!on && !this.petting && (this.hover.kind !== 'none' || (this.stroking?.away ?? 1) > 0.3))) this.stroking = null;
    else if (on) {
      const s = this.stroking ??= { last: this.onThing.clone(), pointer: this.pointer.clone(), time: 0, away: 0 };
      s.time += dt;
      if (s.time > 0.3 && !s.pointer.equals(this.pointer)) mood.stroke(s.last.distanceTo(this.onThing)); // her own breathing is not a stroke
      s.last.copy(this.onThing); s.pointer.copy(this.pointer);
    }
    mood.update(dt);
    this.chew -= dt;
    if (this.chew <= 0 && (mood.phase === 'eat' || mood.phase === 'sniff')) {
      if (mood.phase === 'eat') this.sound.crunch(); else this.sound.sniff();
      this.chew = mood.phase === 'eat' ? 0.21 : 0.26;
    }
    if (this.treat?.given && mood.phase !== 'sniff') { this.treat.model.removeFromParent(); this.treat = null; }
    this.sound.purr(mood.purr);
    this.mozi.update(dt, this.time, mood, this.stroking ? this.right : null, this.onThing, this.calm);
    this.mozi.hoverJar(this.hover.kind === 'treats');
  }

  // ---- parts ----

  private takeFromBin(index: number) {
    const { spec } = this.room.bins[index];
    const view = new PartView(spec);
    view.group.position.copy(this.onThing);
    this.stage.scene.add(view.group);
    this.carry = { view, id: null, spec, rot: 0, offset: new THREE.Vector3() };
    this.sound.pick();
  }
  private pickUp(id: string) {
    const p = this.bench.part(id), view = this.views.get(id);
    if (!p || !view || this.carry || this.tool !== 'hands') return;
    this.carry = { view, id, spec: p.spec, rot: p.rot, offset: new THREE.Vector3(p.x - this.onBench.x, 0, p.z - this.onBench.z).clampLength(0, 0.8) };
    this.sound.pick();
  }
  private putDown() {
    const { carry } = this;
    if (!carry) return;
    const x = this.onBench.x + carry.offset.x, z = this.onBench.z + carry.offset.z;
    if (z < MAT.minZ - 0.7) {
      // Dropped back on the shelf.
      if (carry.id) { this.carry = null; this.bench.removePart(carry.id); this.sound.drop(); this.sync(); }
      else if (this.press?.moved || this.hover.kind === 'bin') this.dropEverything();
      return;
    }
    const others = this.bench.parts.filter((p) => p.id !== carry.id).map((p) => ({ x: p.x, z: p.z, r: FOOTPRINT[p.spec.kind] }));
    const spot = freeSpot({ x, z, r: FOOTPRINT[carry.spec.kind] }, others, MAT);
    if (!spot) { this.hud.tip('No room there. Right-click something you do not need to clear it.'); return; }
    this.carry = null;
    let id = carry.id;
    if (id) this.bench.movePart(id, spot.x, spot.z, carry.rot);
    else {
      const from = carry.view.group.position.clone();
      carry.view.dispose();
      id = this.bench.addPart(carry.spec, spot.x, spot.z, carry.rot);
      this.sync();
      this.views.get(id)!.group.position.copy(from);
    }
    this.views.get(id)!.bounce(0.9);
    this.sound.drop();
    this.sync();
  }

  // ---- meter ----

  private touchProbe(colour: 'red' | 'black', terminal: string) {
    this.bench.placeProbe(colour, terminal);
    this.sound.clipOpen();
    const other = colour === 'red' ? 'black' : 'red';
    this.tool = this.bench.meter[other] ? 'hands' : other;
    this.hud.tools(this.tool, this.colour, this.bench.canUndo, this.bench.canRedo);
  }
  private useMeter() {
    const mode = this.meter.modeAt(this.onThing);
    if (mode) { this.bench.meter.mode = mode; this.lcdClock = 0; this.sound.dial(); return; }
    const near = this.stage.zoom > 0.5;
    this.stage.zoom = near ? 0 : 0.8;
    if (!near) this.aimCamera(this.meter.screenCentre);
    this.sound.tick();
  }

  // ---- the big moment ----

  private flip(id: string) {
    const part = this.bench.part(id)!;
    const token = ++this.flipToken;
    if (part.closed) { this.bench.setSwitch(id, false); this.sound.clack(); return; }
    const wait = this.calm ? 0.25 : 0.85;
    this.flipping = { id, time: 0, wait };
    this.locked = true;
    this.hud.hush();
    this.hud.suspense(true);
    this.stage.dim(0.5);
    const { zoom } = this.stage, focus = this.stage.focus.clone();
    if (!this.calm && zoom < 0.4) { this.stage.zoom = 0.3; this.aimCamera(new THREE.Vector3(part.x * 0.6, 0, part.z * 0.6)); }
    this.stayUntil = Math.max(this.stayUntil, this.time + wait + 2.5); // if he is still here, he wants to see this
    this.professor.react('tense', wait + 0.4);
    this.sound.suspense(wait);
    this.after(wait, () => {
      this.flipping = null;
      this.brokeSinceFlip = false;
      this.bench.setSwitch(id, true);
      this.sound.clack();
      this.stage.shake(0.07);
      this.hud.suspense(false);
      this.locked = false;
      this.after(1.3, () => { if (this.flipToken === token) this.reactToResult(); });
      this.after(1.6, () => { if (this.stage.zoom === 0.3) { this.stage.zoom = zoom; this.stage.focus.copy(focus); } });
    });
  }

  private reactToResult() {
    if (this.brokeSinceFlip) return; // the bang already told the story
    const verdict = judge(this.bench, this.job.goal);
    if (!verdict.passed) {
      this.tell(verdict.text);
      if (verdict.problem === 'overdriven' || verdict.problem === 'switchBypassed') { this.professor.react('tense', 2); this.sound.hum(); return; }
      this.sound.fail();
      this.right.react('droop', 1.3); this.left.react('droop', 1.3);
      return;
    }
    const thumbs = (side: number) => new THREE.Vector3(side * 2.1, -1.75, -5.4).applyMatrix4(this.stage.camera.matrixWorld);
    this.right.react('thumbsUp', 2.4, thumbs(1)); this.left.react('thumbsUp', 2.4, thumbs(-1));
    this.sound.jingle();
    this.fx.confetti(this.onBench.clone().set(0, 0.6, 0.5));
    const praise = this.job.lines.success[this.celebrated ? 1 : 0];
    this.summon(() => { this.professor.react('cheer', 2.6); this.say(praise); });
    const bench = this.benchCount;
    if (!this.celebrated) { this.celebrated = true; this.after(3.2, () => this.showResults(bench)); }
  }

  private showResults(bench: number) {
    if (bench !== this.benchCount) return; // the bench was cleared in the meantime
    // Never interrupt somebody whose hands are full.
    if (this.wiring || this.carry || this.flipping || this.press || this.treat || this.tool !== 'hands') { this.after(1, () => this.showResults(bench)); return; }
    const facts: [string, string][] = [];
    for (const p of this.bench.parts) {
      const { amps, volts, watts } = this.bench.state(p.id);
      if (Math.abs(amps) < 1e-4) continue;
      if (p.spec.kind === 'led') facts.push([`${partName(p.spec)} current`, `${ampsText(amps)} (limit 30 mA)`], [`${partName(p.spec)} voltage`, `${volts.toFixed(2)} V`]);
      if (p.spec.kind === 'resistor') facts.push([`${partName(p.spec)} heat`, `${watts.toFixed(2)} W (limit 0.25 W)`]);
    }
    facts.push(['Parts burnt on the way', String(this.burnt)]);
    this.hud.showDone(this.job, facts);
  }

  private onFailure(e: FailureEvent) {
    this.brokeSinceFlip = true;
    const wasHere = this.professor.here;
    this.summon(() => {}); // something burnt: he can smell it from the corridor
    if (e.partId === 'meter') {
      const at = this.meter.screenCentre;
      this.sound.fusePop(); this.fx.sparks(at, 8); this.fx.smoke(at, 3);
      this.right.react('flinch', 0.5);
      if (wasHere) this.professor.react('tense', 1.5);
    } else {
      this.burnt++;
      const at = this.views.get(e.partId)!.group.position.clone().setY(GRIP_HEIGHT[(e.what as PartSpec).kind]);
      this.sound.pop();
      this.fx.sparks(at, 26); this.fx.smoke(at, 9, true);
      this.stage.shake(0.22);
      this.hud.flash();
      this.right.react('flinch', 0.95); this.left.react('flinch', 0.95);
      if (wasHere) this.professor.react('duck', 0.9);
    }
    this.after(1, () => this.say(explainFailure(e)));
  }

  // ---- looking ----

  private project(v: THREE.Vector3) {
    const p = v.clone().project(this.stage.camera);
    return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight };
  }

  /** Works out what the cursor is on. */
  private look() {
    this.ray.setFromCamera(this.pointer, this.stage.camera);
    const { origin, direction } = this.ray.ray;
    const t = direction.y < -0.02 ? (origin.y - 0.35) / -direction.y : 60;
    this.onBench.copy(origin).addScaledVector(direction, Math.min(t, 60));
    this.onBench.set(Math.max(DESK.minX, Math.min(DESK.maxX, this.onBench.x)), 0.35, Math.max(DESK.minZ, Math.min(DESK.maxZ, this.onBench.z)));
    this.onThing.copy(this.onBench);
    this.hover = this.findHover();
  }

  private findHover(): Hover {
    if (!this.started || this.locked || this.hud.modalOpen) return { kind: 'none' };
    const holding = this.wiring !== null || this.tool !== 'hands';
    if (this.petting || this.treat) { // one thing at a time: she would notice
      const roots = this.petting ? [this.mozi.group] : [this.mozi.group, this.mozi.jar];
      const hit = this.ray.intersectObjects(roots, true)[0];
      if (!hit) return { kind: 'none' };
      this.onThing.copy(hit.point);
      return { kind: hit.object.userData.cat ? 'cat' : 'treats' };
    }
    const inHand = !this.carry;
    if (inHand) {
      let best = holding ? SNAP.holding : SNAP.idle, found: string | null = null;
      for (const view of this.views.values()) for (const [i, term] of view.terminals.entries()) {
        if (term.id === this.wiring?.from) continue;
        const s = this.project(view.terminalWorld(i));
        const d = Math.hypot(s.x - this.px.x, s.y - this.px.y);
        if (d < best) { best = d; found = term.id; }
      }
      if (found) return { kind: 'terminal', id: found };
      if (this.wiring) return { kind: 'none' };
    }

    const wire = this.carry || this.tool !== 'hands' ? null : this.nearestWire();
    const roots: THREE.Object3D[] = [...this.room.clickable, this.professor.group, this.meter.group, this.meter.probes.red.model, this.meter.probes.black.model];
    if (!this.carry && this.tool === 'hands') roots.push(this.mozi.group, this.mozi.jar);
    for (const b of this.room.bins) roots.push(b.group);
    for (const v of this.views.values()) if (v !== this.carry?.view) roots.push(v.body);
    const hit = this.ray.intersectObjects(roots, true)[0];
    // Whatever is in front wins, except that a lead never blocks the switch.
    const overSwitch = hit?.object.userData.partId && this.bench.part(hit.object.userData.partId)?.spec.kind === 'switch';
    if (wire && !overSwitch && wire.distance < (hit ? 10 : 18) && (!hit || wire.depth < hit.distance + 0.15)) return { kind: 'wire', id: wire.id };
    if (hit) {
      this.onThing.copy(hit.point);
      const u = hit.object.userData;
      if (u.bin !== undefined) return { kind: 'bin', index: u.bin };
      if (this.carry) return { kind: 'none' };
      if (u.partId) return { kind: 'part', id: u.partId };
      if (u.probe) return { kind: 'probe', colour: u.probe };
      if (u.meter) return { kind: 'meter' };
      if (u.ticket) return { kind: 'ticket' };
      if (u.notes) return { kind: 'notes' };
      if (u.professor) return { kind: 'professor' };
      if (u.cat) return { kind: 'cat' };
      if (u.treats) return { kind: 'treats' };
    }
    return { kind: 'none' };
  }

  private nearestWire() {
    let best: { id: string; distance: number; depth: number } | null = null;
    for (const [id, lead] of this.leads) {
      const pts = lead.points.map((p) => this.project(p));
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dy = b.y - a.y;
        const f = Math.max(0, Math.min(1, ((this.px.x - a.x) * dx + (this.px.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
        const distance = Math.hypot(a.x + dx * f - this.px.x, a.y + dy * f - this.px.y);
        if (!best || distance < best.distance) best = { id, distance, depth: lead.points[i].distanceTo(this.stage.camera.position) };
      }
    }
    return best;
  }

  // ---- every frame ----

  private update(dt: number) {
    this.time += dt;
    const due = this.timers.filter((t) => t.at <= this.time);
    this.timers = this.timers.filter((t) => t.at > this.time);
    for (const t of due) t.run();

    this.stage.update(dt, this.started ? this.pointer : new THREE.Vector2(), this.time);
    this.look();
    for (const e of this.bench.tick(dt)) this.onFailure(e);

    this.updateParts(dt);
    this.updateLeads(dt);
    this.updateMeter(dt);
    this.updateMozi(dt);
    this.updateHands(dt);
    this.room.update(dt);
    this.dismissProfessor();
    this.professor.update(dt, this.time, this.onThing, this.calm);
    this.fx.update(dt);
    this.updateHud(dt);
  }

  private updateParts(dt: number) {
    const hotPart = this.hover.kind === 'part' ? this.hover.id : null;
    let brightest: PartView | null = null;
    this.smokeClock -= dt;
    for (const [id, view] of this.views) {
      const p = this.bench.part(id)!;
      const carried = this.carry?.id === id;
      if (!carried) this.settle(view, p.x, 0, p.z, p.rot, dt, 20);
      view.setHot(id === hotPart || carried);
      view.update(dt, p, this.bench.state(id), this.time, this.calm);
      if (view.brightness > (brightest?.brightness ?? 0.01)) brightest = view;
      if (p.stress > 0.2 && !p.failed && this.smokeClock <= 0) {
        this.fx.smoke(view.group.position.clone().setY(GRIP_HEIGHT[p.spec.kind]), 1 + Math.round(p.stress * 2), p.stress > 0.6);
        this.sound.sizzle();
      }
    }
    if (this.smokeClock <= 0) this.smokeClock = 0.14;
    if (this.flipping) {
      const f = this.flipping;
      f.time += dt;
      const strain = Math.min(f.time / f.wait, 1);
      this.views.get(f.id)?.setLeverPull(0.22 * strain + (this.calm ? 0 : Math.sin(this.time * 55) * 0.05 * strain));
    }
    if (this.carry) {
      const c = this.carry;
      this.settle(c.view, this.onBench.x + c.offset.x, 0.55, this.onBench.z + c.offset.z, c.rot, dt, 26);
      if (!c.id) c.view.setHot(true);
    }
    // The room dims a little around a lit LED, so its glow has something to push against.
    if (!this.flipping) this.stage.dim(1 - 0.42 * Math.min(brightest?.brightness ?? 0, 1));
    const light = this.stage.ledLight;
    light.intensity = ease(light.intensity, brightest ? brightest.brightness * 9 : 0, 25, dt);
    light.visible = light.intensity > 0.02; // an unlit light still costs time
    if (brightest) { light.color.set(brightest.glow); light.position.copy(brightest.group.position).setY(1.9); }
  }

  private settle(view: PartView, x: number, y: number, z: number, rot: number, dt: number, rate: number) {
    const g = view.group;
    g.position.set(ease(g.position.x, x, rate, dt), ease(g.position.y, y, rate, dt), ease(g.position.z, z, rate, dt));
    g.rotation.y = ease(g.rotation.y, -rot * TURN, 18, dt);
  }

  private updateLeads(dt: number) {
    blocks.length = 0;
    for (const view of this.views.values()) {
      const bulk = BULK[view.spec.kind], g = view.group;
      if (bulk) blocks.push({ x: g.position.x, z: g.position.z, turn: g.rotation.y, hx: bulk[0], hz: bulk[1], h: bulk[2] + g.position.y });
    }
    // Leads sharing a terminal fan out so each clip stays visible.
    const crowd = new Map<string, string[]>();
    for (const w of this.bench.wires) for (const t of [w.a, w.b]) crowd.set(t, [...(crowd.get(t) ?? []), w.id]);
    const fan = (t: string, id: string) => { const all = crowd.get(t)!; return (all.indexOf(id) - (all.length - 1) / 2) * 0.6; };
    for (const w of this.bench.wires) {
      const lead = this.leads.get(w.id)!;
      lead.setHot(this.hover.kind === 'wire' && this.hover.id === w.id);
      lead.update(dt, this.terminalAt(w.a), this.terminalAt(w.b), fan(w.a, w.id), fan(w.b, w.id));
    }
    const snap = this.hover.kind === 'terminal' ? this.hover.id : '';
    if (this.wiring) this.wiring.lead.update(dt, this.terminalAt(this.wiring.from), snap ? this.terminalAt(snap) : this.onBench);
    if (snap && snap !== this.lastSnap) this.sound.tick();
    this.lastSnap = snap;

    // Rings: every possible target while something is in hand, a big one on the current target.
    const holding = this.wiring !== null || this.tool !== 'hands';
    let n = 0;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    for (const view of this.views.values()) for (const [i, term] of view.terminals.entries()) {
      const aimed = term.id === snap;
      if (n >= 64 || (!aimed && (!holding || term.id === this.wiring?.from))) continue;
      const size = aimed ? 1.25 + (this.calm ? 0 : Math.sin(this.time * 12) * 0.12) : 0.72;
      this.rings.setMatrixAt(n++, m.compose(view.terminalWorld(i), q, s.setScalar(size)));
    }
    this.rings.count = n;
    this.rings.instanceMatrix.needsUpdate = true;
  }

  private updateMeter(dt: number) {
    const { meter } = this.bench;
    const reading = this.bench.reading();
    this.lcdClock -= dt;
    if (this.lcdClock <= 0) {
      this.lcdClock = 0.28; // real displays refresh about 3 times a second
      const wobble = !Number.isFinite(reading.value) || reading.value === 0 ? 0 : reading.live ? Math.round((Math.random() - 0.5) * 90) : Math.round((Math.random() - 0.5) * 2.4);
      this.meter.drawLcd(meter.mode, { ...reading, ...formatReading(reading.value, meter.mode, wobble) });
    }
    this.sound.beep(reading.beep);
    const tip = (c: 'red' | 'black') => {
      if (this.tool === c) return { at: this.hover.kind === 'terminal' ? this.terminalAt(this.hover.id) : this.onBench.clone(), held: true };
      return meter[c] ? { at: this.terminalAt(meter[c]), held: false } : null;
    };
    this.meter.update(dt, meter.mode, { red: tip('red'), black: tip('black') });
    this.meter.hover(this.hover.kind === 'meter', this.hover.kind === 'probe' ? this.hover.colour : null);
  }

  private updateHands(dt: number) {
    const { right, left } = this;
    const snapped = this.hover.kind === 'terminal' ? this.terminalAt(this.hover.id) : null;
    right.target.copy(snapped ?? this.onThing);
    right.touch = null;
    if (this.flipping) {
      const v = this.views.get(this.flipping.id)!;
      right.pose = 'pinch';
      right.target.copy(v.group.position).add(new THREE.Vector3(-0.55, 1.45, 0.1));
    } else if (this.carry) {
      right.pose = 'grip';
      right.target.copy(this.carry.view.group.position).add(new THREE.Vector3(0.1, GRIP_HEIGHT[this.carry.spec.kind] + 0.15, 0.1));
    } else if (this.treat) {
      const near = this.treat.given || this.hover.kind === 'cat';
      right.pose = near ? 'feed' : 'offer';
      if (near) right.touch = { surface: this.mozi.feel(), rest: false };
      if (near) this.mozi.nose(right.target); else right.target.add(new THREE.Vector3(0, 0.45, 0.2));
    } else if (this.mood.phase === 'eat' && this.hover.kind === 'cat') {
      right.pose = 'feed'; // she finishes off the palm
      right.touch = { surface: this.mozi.feel(), rest: false };
      this.mozi.nose(right.target);
    } else if (this.stroking) {
      right.pose = 'stroke';
      const surface = this.mozi.feel();
      this.mozi.strokeSpot(right.target.copy(this.stroking.last), surface);
      right.touch = { surface, rest: true };
    } else if (this.tool !== 'hands') {
      right.pose = 'pinch';
      right.target.copy(this.meter.probes[this.tool].model.localToWorld(new THREE.Vector3(0.1, 1.1, 0)));
    } else if (this.wiring) {
      right.pose = 'pinch';
      right.target.add(new THREE.Vector3(0.12, 0.32, 0.3));
    } else {
      right.pose = 'point';
      right.target.add(new THREE.Vector3(0.1, this.hover.kind === 'none' ? 0.05 : 0.22, 0.16));
    }
    const held = this.wiring && this.terminalAt(this.wiring.from);
    if (held && held.x < -0.6) { // further right, the left arm would lie across the work
      left.pose = 'pinch';
      left.target.copy(held).add(new THREE.Vector3(-0.16, 0.34, 0.26));
    } else {
      left.pose = 'rest';
      left.target.set(-4.4 + this.onBench.x * 0.12, 0.55, 4.9 + this.onBench.z * 0.06);
    }
    if (!this.started) { right.pose = 'rest'; right.target.set(4.2, 0.55, 4.9); }
    right.update(dt, this.stage.camera, this.calm, this.treat?.given || this.stroking ? 14 : 45);
    if (this.treat) { right.fingertip(this.treat.model.position); if (right.pose === 'feed') this.treat.model.position.y += 0.16; }
    left.update(dt, this.stage.camera, this.calm, 11);
  }

  private updateHud(dt: number) {
    this.hud.update(dt);
    const h = this.hover;
    this.room.hover(h.kind === 'bin' && !this.carry ? h.index : null, h.kind === 'ticket', h.kind === 'notes');
    const mouth = this.project(this.professor.mouth(new THREE.Vector3()));
    this.hud.placeBubble(mouth.x, mouth.y);

    let label: string | null = null, at = this.onThing.clone();
    if (h.kind === 'terminal') {
      const view = this.views.get(partOf(h.id))!;
      label = view.terminals.find((t) => t.id === h.id)!.label;
      at = this.terminalAt(h.id);
    } else if (h.kind === 'part') {
      const p = this.bench.part(h.id)!;
      label = this.describe(p.spec) + (p.failed ? ', burnt out' : p.stress > 0.2 ? ', getting hot!' : '');
      at = this.views.get(h.id)!.group.position.clone().setY(GRIP_HEIGHT[p.spec.kind] + 0.3);
    } else if (h.kind === 'bin' && !this.carry) { label = this.describe(this.room.bins[h.index].spec); at = this.room.bins[h.index].group.position.clone().setY(1.4); }
    else if (h.kind === 'meter') { const mode = this.meter.modeAt(this.onThing); label = mode ? MODE_NAMES[mode] : 'Click for a closer look'; }
    else if (h.kind === 'probe') label = `${h.colour === 'red' ? 'Red' : 'Black'} probe`;
    else if (h.kind === 'cat') { label = this.stroking && this.stroking.time > 1 ? null : 'Mozi'; at = this.mozi.above(at); }
    else if (h.kind === 'treats') label = 'Treat jar';
    const s = this.project(at);
    this.hud.label(this.started ? label : null, s.x, s.y - 26);

    const near = this.project(this.meter.screenCentre);
    this.hud.fuse(this.bench.meter.fuseBlown, near.x - 30, near.y - 88);
    this.hud.tip(this.advice());
  }

  private describe(spec: PartSpec) {
    return spec.kind === 'resistor' ? `${partName(spec)} (${colourBands(spec.ohms).join(', ')})` : partName(spec);
  }

  private advice(): string {
    const h = this.hover;
    if (this.locked) return '';
    if (this.carry) return 'Click the mat to put it down. R turns it, right-click lets go.';
    if (this.treat) return this.treat.given ? '' : 'Click Mozi to give it to her. Esc puts it back.';
    if (this.petting) return '';
    if (this.wiring) return h.kind === 'terminal' ? 'Click to clip on here.' : 'Now click the metal loop you want to join it to. Esc lets go.';
    if (this.tool !== 'hands') return `Click a metal loop to touch it with the ${this.tool} probe. Esc puts it away.`;
    switch (h.kind) {
      case 'terminal': return 'Click to start a clip lead here.';
      case 'bin': return 'Click to take one.';
      case 'part': return this.bench.part(h.id)?.spec.kind === 'switch' ? 'Click to flip it. Drag to move it.' : 'Click to pick it up. R turns it, right-click bins it.';
      case 'wire': return 'Right-click to unclip it. C changes its colour.';
      case 'probe': return 'Click to pick up this probe.';
      case 'meter': return 'Click a symbol to turn the dial.';
      case 'ticket': return 'Click to read the ticket.';
      case 'notes': return 'Click to write in your notebook.';
      case 'cat': return 'Move over her to stroke her.';
      case 'treats': return 'Click to take a treat.';
    }
    if (!this.bench.parts.some((p) => p.spec.kind === 'led')) return 'Take an LED from the shelf at the back.';
    if (this.bench.wires.length === 0) return 'Click a metal loop, then another, to clip a lead between them.';
    return this.celebrated ? '' : 'Think it is ready? Flip the switch.';
  }

  private countFrame(seconds: number) {
    const f = this.frames;
    f.count++; f.time += seconds; f.worst = Math.max(f.worst, seconds);
    if (f.time < 0.5) return;
    const { render } = this.stage.renderer.info;
    this.hud.fps(`${Math.round(f.count / f.time)} fps, slowest frame ${Math.round(f.worst * 1000)} ms, ${render.calls} draws, ${Math.round(render.triangles / 1000)}k triangles`);
    this.frames = { count: 0, time: 0, worst: 0 };
  }
}
