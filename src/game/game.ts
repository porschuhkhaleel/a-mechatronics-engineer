import * as THREE from 'three';
import { ALL_JOBS, JOBS, RANKS, jobFor, rankOf, type JobData, plcPrograms } from '../content/jobs';
import { LESSONS, See, lessonFor, lessonPicture, type Lesson } from '../content/lessons';
import { MACHINES } from '../content/machines';
import { DESK_AT, FRAMES, LIGHTS_AT, MATS, ORNAMENTS, PICTURE_AT, PLACES as STANDS, earned, onDesk, place, putOut, takeAway, usable, type Decor } from '../content/decor';
import { nightShift } from '../content/nightShift';
import { GOODS, goods } from '../content/shop';
import { PAGES, page } from '../content/notebook';
import { Antar } from '../render/antar';
import { Mozi, treatModel } from '../render/cat';
import { Effects } from '../render/fx';
import { Flow, type Path } from '../render/flow';
import { Berta } from '../render/berta';
import { Jette } from '../render/jette';
import { POOF, Payoff } from '../render/payoff';
import { Rosalinde } from '../render/rosalinde';
import { Tilo } from '../render/tilo';
import { Hand, wearGloves, type Glove } from '../render/hands';
import { voltColour } from '../render/look';
import { MODE_NAMES, MeterView, clampModel, gaugeModel } from '../render/meterView';
import { BULK, FOOTPRINT, GRIP_HEIGHT, PartView, targetRing } from '../render/partViews';
import { blocks } from '../render/ropes';
import { Professor } from '../render/professor';
import { MAT, Room, shortName } from '../render/room';
import { pictureOf } from '../render/thumbs';
import { DESK, ease } from '../render/sculpt';
import { Stage } from '../render/stage';
import { loadDecor, loadPicture, saveDecor, savePicture } from '../save/decor';
import { type Stars, buy, dueLesson, exportSave, freshProgress, importSave, isOpen, loadProgress, nextJob, openEarly, recordJob, recordNight, resale, saveProgress, sell, starCount, use } from '../save/progress';
import type { Settings } from '../save/settings';
import { shrink, toImage } from '../ui/picture';
import { Bench, partOf, type FailureEvent, type WireColour } from '../sim/bench';
import { BOARD, holeAt, holeName, isHole, nearestHole, overBoard, seatFrom, seatOn, stripHoles, type Seat } from '../sim/board';
import { applyFault, pickFaults, present, proofText, repair, reportFor, type Applied, type Candidate, type Question } from '../sim/faults';
import { helpFor } from '../sim/hints';
import { heatSpots } from '../sim/heat';
import { engineOf, isEngine, lookAtPlug, mend, teethText, type EngineSpare } from '../sim/engine';
import { cylinderAt } from '../render/carViews';
import { cylinderOf, feel, theMachine, type MachineSpot, type Spot } from '../sim/machineJudge';
import { fitFor, rpm } from '../sim/mechanics';
import { acrossText, ampsText, clamped, explainFailure, forLab, forMachine, judge, measured, meterAcross, type MeasureTask, type Verdict } from '../sim/judge';
import { TestRun, buttonNamed } from '../sim/labJudge';
import { ENGINE } from '../content/engineData';
import { AIR, COIL, PWM } from '../content/labData';
import { layOut, terminalOf, type Tags } from '../sim/layout';
import { starve, starved } from '../sim/links';
import { burnSteps, stepsFor, type Act, type Step } from '../sim/moves';
import { jobChecks, type Check } from '../sim/selfCheck';
import { LEAD_HINTS, waitingHints, type Three } from '../content/leadHints';
import { HintBook } from './hintBook';
import { formatReading, type MeterMode } from '../sim/multimeter';
import { MOTOR3, OVERLOAD } from '../content/plantData';
import { placeAt, type PlaceId } from '../content/viewpoints';
import { isMain, mainOn } from '../sim/plant';
import { TERMINALS, colourBands, isBattery, isSpare, partName, type Part as BenchPart, type PartSpec } from '../sim/parts';
import type { Rung } from '../sim/plc';
import { networksOf } from '../sim/instructions';
import { toolsFor } from '../sim/ladderGrid';
import { Rng } from '../sim/rng';
import { Ladder } from '../ui/ladder';
import { Sound } from '../ui/audio';
import { Hud, type Tool } from '../ui/hud';
import { actionFor, keyName, keyOf } from '../ui/keys';
import { Scope } from '../ui/scope';
import { Attempt } from './attempt';
import { wayBack } from '../ui/back';
import { AntarMood } from './antarMood';
import { CatMood } from './catMood';
import { ColourPick } from './colourPick';
import { Demo, type Cue } from './demo';
import type { Hover } from './hover';
import { Floor } from './floor';
import { petAt } from './petting';
import { freeSpot } from './placement';
import { provenDead, risk } from './safety';
import { Shift, nameOf, orderSaid, shiftPay } from './shift';
import { DOWNTIME, bill, downtime, experience, payslip } from './wallet';
import { DuctView, LeadView, endFor, inTrunking, type Lead } from './wireViews';

const TURN = Math.PI / 4;
/** Pixels. Generous when a lead or probe is in hand, tighter when just looking. */
const SNAP = { idle: 30, holding: 72 };
const DRAG = 7;
/** Seconds the electricity view stays on where it is rationed. */
const GOGGLES = 9;
const ORDER = ALL_JOBS.map((j) => j.id);
/** What the big machines move. */
const LOADS: Record<string, string> = { crates: 'Crate conveyor', packer: 'Star wheel for the jars', elevator: 'Shelves of the elevator', wrapper: 'Pallet on the turntable', cooler: 'Fan wheel', compressor: 'Screws of the compressor' };
const SPOT_NAMES: Record<MachineSpot, string> = { motor: 'Motor', belt: 'Belt', bearing: 'Bearing', gears: 'Gears', load: 'Load', jam: 'A bolt that does not belong there', screw: 'Tension screw' };
const minus = (text: string) => text.replace('-', '−');
const BOARD_AREA = { minX: BOARD.x - BOARD.halfW, maxX: BOARD.x + BOARD.halfW, minZ: BOARD.z - BOARD.halfD, maxZ: BOARD.z + BOARD.halfD };
const clockText = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const anySeed = () => (Math.random() * 2 ** 31) | 0;

const least = (kind: PartSpec['kind']) => (kind === 'overload' ? OVERLOAD.min : kind === 'engine4' ? -ENGINE.teeth : 0);

interface Carry { view: PartView; id: string | null; spec: PartSpec; rot: number; offset: THREE.Vector3; /** Was pulled out of the breadboard to be carried. */ unplugged?: boolean }

/** What each workplace is about, for the list of jobs. */
const PLACES: Record<string, { note: string; skip: string }> = {
  student: { note: 'Professor Wattnot\'s lab: circuits on nine volts.', skip: '' },
  intern: { note: 'Berta Knopf\'s repair shop: motors, relays, gears and belts. Jobs here pay, and there is a tool shop.', skip: 'I know this already, skip to the workshop' },
  engineer: { note: 'Rosalinde Schicht\'s pickle factory: 400 V, three phases, contactors and machines that are waiting. Every minute the line stands costs money.', skip: 'I know this already, skip to the factory' },
  lead: { note: 'Works 2 at the harbour: new machines, several tickets at once, and one ship that leaves on time. What you mend first is up to you.', skip: 'I know this already, skip to lead engineer' },
  junior: { note: 'Tilo Takt\'s control lab: sensors, PLC programs and compressed air on 24 V. There are deadlines, and nobody dies of them.', skip: 'I know this already, skip to the control lab' },
};
/** Minutes it takes to watch a whole rank being solved. */
const WATCHING: Record<string, number> = { student: 4, intern: 4, junior: 5, engineer: 10, lead: 18 };
/** Parts that belong to the lab: there is no second one, unless the shelf has it. */
const FIXED: PartSpec['kind'][] = ['psu', 'plc', 'air', 'valve', 'island', 'cylinder', 'gantry', 'belt', 'mixer', 'pwm', 'sensor', 'lamp', 'horn', 'button', 'grid', 'isolator', 'fuses', 'contactor', 'overload', 'motor3', 'press', 'accu', 'engine4', 'engine8', 'distributor'];
const KNOBS: Partial<Record<PartSpec['kind'], { step: number; max: number; words: (set: number) => string }>> = {
  pwm: { step: PWM.step, max: 1, words: (s) => `Speed knob: on for ${Math.round(s * 100)} % of the time` },
  air: { step: AIR.step, max: AIR.maxSet, words: (s) => `Regulator: set to ${s.toFixed(1)} bar` },
  overload: { step: 0.1, max: OVERLOAD.max, words: (s) => `Dial: lets go above ${s.toFixed(1)} A` },
  engine4: { step: 1, max: ENGINE.teeth, words: (s) => `Cam wheel: ${teethText(s)}` },
  cylinder: { step: 0.1, max: 1, words: (s) => `Flow screw: ${Math.round(s * 100)} % open` },
};

/** Things on the test page that show one part of the game at once. */
const TRICKS = [
  { heading: 'Mozi and people', rows: [{ id: 'stretch', name: 'Mozi stretches' }, { id: 'pet', name: 'Pet Mozi' }, { id: 'feed', name: 'Give her a treat' }, { id: 'boss', name: 'The boss comes in' }, { id: 'jette', name: 'Jette gets paid' }, { id: 'party', name: 'A job well done' }, { id: 'promotion', name: 'Promotion' }] },
  { heading: 'Unlock and try', rows: [{ id: 'decor', name: 'All decorations' }, { id: 'tools', name: 'All tools' }, { id: 'money', name: '500 € for the shop' }, { id: 'burn', name: 'Burn an LED' }, { id: 'tutorial', name: 'Tutorials' }, { id: 'night', name: 'A night shift' }, { id: 'ending', name: 'The ending' }, { id: 'fresh', name: 'Start as a new player' }] },
];

export class Game {
  private bench = new Bench({ seed: 1 });
  private job: JobData = JOBS[0];
  private progress = loadProgress();
  /** Test mode: what the player had before, and the way back to it. */
  private trial: { back(): void } | null = null;
  /** Jobs still to be watched, one after the other. */
  private tour: string[] = [];
  private checks: Check[] = [];
  private decor = loadDecor(this.progress.using);
  private picture = loadPicture();
  /** A save file that was opened but not yet accepted. */
  private pending: ReturnType<typeof importSave> = null;
  private attempt = new Attempt();
  private faults: Applied[] = [];
  /** Readings taken so far, by task. */
  private readings = new Map<string, string>();
  private holding = { task: '', time: 0, value: 0 };
  private told = new Set<string>();
  /** Several tickets at once: who waits, what it costs, and every bench that was left behind. */
  private shift: Shift | null = null;
  private desks: ((() => void) | undefined)[] = [];
  private seen = new Set<number>();
  private report: { facts: [string, string][]; questions: Question[] } | null = null;
  private flow = new Flow();
  private flowOn = false;
  private flowLeft: number | null = null;
  private flowUntil = Infinity;
  /** Where a carried part would plug in. */
  private seat: Seat | null = null;
  private stage: Stage;
  private room: Room;
  /** Whoever hands out the jobs of this rank. */
  private professor = new Professor();
  private bosses: Record<string, Professor> = { student: this.professor };
  /** The tutorial that is running, and the job that waits for it to end. */
  private lesson: { data: Lesson; tags: Record<string, string>; step: number; held: number; said: string; /** The job waiting behind the first tutorials, which cannot be skipped. */ intro: string | null } | null = null;
  private stash: (() => void) | null = null;
  /** Somebody else's hands solving the job, while the player watches. */
  private demo: Demo | null = null;
  private tags: Tags = {};
  private startIds: string[] = [];
  private clamp = clampModel();
  private gauge = gaugeModel();
  /** The factory, and where you stand in it. */
  private floor: Floor;
  /** Measured dead since the padlock went on, and how long the meter has been showing it. */
  private tested = false;
  private testingDead = 0;
  private ladder: Ladder;
  /** The test run that is going on. */
  private testing: TestRun | null = null;
  /** Seconds spent on this job, for the deadline. */
  private clock = 0;
  private freshTray = 0;
  private puff = 0;
  private thermalOn = false;
  private scopeOn = false;
  private scope!: Scope;
  private seenKick = 0;
  /** °C on screen for each place, which lags behind like a real warm thing. */
  private warmth = new Map<string, number>();
  private relays = new Map<string, boolean>();
  private idleHoist = 0;
  private right = new Hand(1);
  private left = new Hand(-1);
  private mozi = new Mozi();
  private mood = new CatMood();
  private antar = new Antar();
  private antarMood = new AntarMood();
  /** A treat between the fingers, and whether it is being held out to her. */
  private treat: { model: THREE.Mesh; given: boolean } | null = null;
  /** The hand is busy petting her: seconds of rubbing so far, where it is on her head, and whether it has arrived there. */
  private petting: { time: number; side: number; on: boolean; at: THREE.Vector3 } | null = null;
  /** Seconds the button over her stays, so the pointer can get to it. */
  private petOffer = 0;
  private chew = 0;
  private meter: MeterView;
  private fx: Effects;
  private payoff = new Payoff();
  private sound = new Sound();
  private hud: Hud;
  private rings = targetRing();

  private views = new Map<string, PartView>();
  private leads = new Map<string, Lead>();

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
  /** The wheel is choosing a lead colour. */
  private picking: ColourPick | null = null;
  private wiring: { from: string; lead: LeadView } | null = null;
  private carry: Carry | null = null;
  private press: { x: number; y: number; moved: boolean; part: string | null; spot?: Spot } | null = null;

  private started = false;
  private locked = false;
  private flipToken = 0;
  private flipping: { id: string; time: number; wait: number } | null = null;
  private brokeSinceFlip = false;
  /** The circuit has passed at least once, and the whole job is done. */
  private works = false;
  private celebrated = false;
  /** The last measurement is in and being talked about; the celebration follows by itself. */
  private finishing = false;
  private benchCount = 0;
  private idleLine = 0;
  /** The professor stays at least until this time. */
  private stayUntil = 0;
  private lastHint = '';
  private solutionSeen = false;
  /** In the last rank: which of the three hints were given for this machine. */
  private hintBook = new HintBook();
  private time = 0;
  /** A message about what just happened. It takes the place of the usual advice for a moment. */
  private notice = { text: '', until: 0 };
  private timers: { at: number; run: () => void }[] = [];
  private lcdClock = 0;
  private smokeClock = 0;
  private frames = { count: 0, time: 0, worst: 0 };

  constructor(canvas: HTMLCanvasElement, settings: Settings) {
    this.stage = new Stage(canvas);
    this.room = new Room(this.stage.shadow.target.texture);
    const { scene } = this.stage;
    scene.add(this.room.group, this.right.group, this.left.group, this.rings, this.flow.dots);
    this.rings.count = 0; this.rings.renderOrder = 5; this.rings.frustumCulled = false; this.rings.raycast = () => {};
    this.meter = new MeterView(scene);
    this.fx = new Effects(scene); scene.add(this.payoff.group);
    this.floor = new Floor(this.stage, this.room, this.meter, this.mozi, this.antar, (i, out) => this.inBag(i, out));
    this.floor.rig.add(this.professor.group);
    scene.add(this.clamp, this.gauge.group);
    canvas.classList.add('titled');

    this.hud = new Hud({
      test: () => this.testRun(), program: () => this.toggleProgram(),
      tool: (t) => this.setTool(t),
      pickColour: () => this.pickColour(),
      pet: () => this.pet(),
      undo: () => this.undo(false), redo: () => this.undo(true),
      fuse: () => { this.bench.replaceMeterFuse(); this.sound.clipSnap(); },
      restart: () => { if (this.shift) this.startShift(this.shift.job); else this.startJob(this.job.id); },
      board: () => this.showBoard(), goTo: (i) => this.goTo(i), night: () => { if (this.started) this.startJob('night'); else this.begin('night'); },
      hint: () => this.hint(),
      solution: () => this.showSolution(),
      solve: () => this.solveForMe(), askSolve: () => this.askSolve(), pause: () => this.pauseDemo(), nextStep: () => { this.demo?.next(); this.showDemo(); }, keepDemo: () => this.keepDemo(), stopDemo: () => this.stopDemo(),
      flow: () => this.toggleFlow(),
      jobs: () => this.showJobs(),
      lessons: () => { if (!this.started && dueLesson(this.progress)) this.begin(nextJob(this.progress, ORDER)); else this.showLessons(); },
      lesson: (id) => this.startLesson(id, null),
      leaveLesson: () => this.leaveLesson(),
      againLesson: () => { if (this.lesson) this.startLesson(this.lesson.data.id, this.lesson.intro); },
      shop: () => { this.selling = false; this.showShop(); },
      hire: (i) => this.hire(i),
      sellFor: () => { this.selling = true; this.showShop(); }, toBoard: () => { this.selling = false; this.showBoard(); },
      sell: (id) => { const was = this.progress; this.progress = sell(was, goods(id)!); if (was !== this.progress) { this.sound.coins(); this.save(); if (goods(id)!.kind === 'desk') this.setDecor(takeAway(this.decor, id)); this.useGoods(); } this.showShop(); },
      buy: (id) => { const was = this.progress; this.progress = buy(was, goods(id)!, GOODS, this.promised); if (was !== this.progress) { this.sound.coins(); this.save(); if (goods(id)!.kind === 'desk') this.setDecor(putOut(this.decor, id)); this.useGoods(); } this.showShop(); },
      use: (id, on) => { this.progress = use(this.progress, goods(id)!, GOODS, on); this.sound.pick(); this.save(); if (goods(id)!.kind === 'desk') this.setDecor((on ? putOut : takeAway)(this.decor, id)); this.useGoods(); this.showShop(); },
      skipTo: (id) => { this.progress = openEarly(this.progress, id); this.save(); this.useGoods(); if (this.started) this.startJob(id); else this.begin(id); },
      check: () => this.showChecks(), checkAll: () => void this.checkAll(), untest: () => this.leaveTest(), trick: (id) => { this.enterTest(); this.trick(id); },
      testJob: (id, solve) => { if (solve && jobFor(id).tickets) { this.startTour([id]); return; } this.enterTest(); this.startJob(id); if (solve) { this.hud.close('ticket-box'); this.solveForMe(); } },
      watchAll: (rank) => this.startTour(rank ? RANKS.find((r) => r.id === rank)!.jobs.map((j) => j.id) : ORDER),
      decorate: () => this.showDecor(),
      hangPicture: (file) => void this.hangPicture(file), takePictureDown: () => { this.picture = null; if (!this.trial) savePicture(null); this.sound.pick(); this.useDecor(); this.showDecor(); },
      put: (where, what) => { this.setDecor(place(this.decor, where, what)); this.sound.drop(); this.showDecor(); },
      dress: (change) => { this.setDecor({ ...this.decor, ...change }); this.sound.tick(); this.showDecor(); },
      stepBack: () => this.stepBack(), visit: (id) => this.visit(id as PlaceId), aim: (id) => { this.aimed = id as PlaceId | null; }, take: (i, at) => this.takeFromBag(i, at),
      thermal: () => this.toggleThermal(),
      scope: () => this.toggleScope(),
      pickJob: (id) => { if (this.started) this.startJob(id); else this.begin(id); },
      report: () => { if (this.demo) this.keepDemo(); else this.openReport(this.benchCount); },
      saveFile: () => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([exportSave(this.progress, this.hud.notes, this.decor)], { type: 'application/json' })); a.download = 'mechatronics-progress.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      },
      loadFile: (text) => {
        this.pending = importSave(text);
        return this.pending && `That file has ${starCount(this.pending.progress)} stars and ${Object.keys(this.pending.progress.jobs).length} finished jobs. Loading it replaces your ${starCount(this.progress)} stars and your notes.`;
      },
      replaceProgress: () => {
        if (!this.pending) return;
        this.progress = this.pending.progress; this.hud.notes = this.pending.notes; if (this.pending.decor) this.setDecor(this.pending.decor); this.pending = null;
        this.save(); this.showPages(); this.useGoods();
        if (this.started) this.startJob(nextJob(this.progress, ORDER)); else this.titleLine();
      },
      notes: (text) => this.room.showNotes(text),
      settings: (s) => this.applySettings(s),
    }, settings);
    this.scope = new Scope(this.hud.scopeCanvas);
    this.ladder = new Ladder(this.hud.ladderBox, { load: (p) => this.loadProgram(p), close: () => this.shiftView(), tick: () => this.sound.tick(), list: () => { this.shiftView(); this.learn('instructions'); } });
    this.hud.applySettings();
    this.room.showNotes(this.hud.notes);
    this.showPages();
    this.save();
    this.titleLine();
    this.layJob(nextJob(this.progress, ORDER));
    this.useGoods();
    this.stage.warmUp();
    this.listen(canvas);
    window.addEventListener('error', (e) => this.errors.push(e.message));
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

  // ---- jobs ----

  private titleLine() {
    const id = nextJob(this.progress, ORDER), rank = rankOf(id), n = rank.jobs.findIndex((j) => j.id === id) + 1;
    if (this.progress.jobs[id] && this.nightsOpen) { this.hud.onStart(`Up next: night shift ${this.progress.nights.worked + 1}`, () => this.begin('night'), () => this.showJobs()); return; }
    this.hud.onStart(dueLesson(this.progress) ? '' : `Up next, ${rank.title} job ${n} of ${rank.jobs.length}: ${jobFor(id).title}`, () => this.begin(nextJob(this.progress, ORDER)), () => this.showJobs());
  }
  /** Leaves the title page. Must run from a click, or browsers keep the sound off. */
  private enter() {
    this.started = true;
    this.hud.leaveTitle();
    this.stage.renderer.domElement.classList.remove('titled');
    this.sound.start();
    this.sound.jingle();
    this.stayUntil = this.time + 2;
  }
  private begin(id: string) {
    // Somebody who has never been here learns to hold the probes first, whatever job they picked.
    const first = dueLesson(this.progress);
    this.enter();
    if (first) { if (this.hud.settings.keys) this.startLesson(first, id); else this.hud.showKeys('Start the tutorial', () => this.startLesson(first, id)); return; }
    this.startJob(id);
    if (!this.progress.lessons.length) this.after(5, () => this.hud.slip('New: a tutorial for the multimeter', () => this.showLessons()));
    else if (!this.hud.settings.keys) this.after(5, () => this.hud.slip('New: choose your own keys', () => this.hud.showKeys()));
  }
  private startJob(id: string) {
    // A ticket of a shift has the name of its shift in front.
    const [top, own] = [id.split('/')[0], id.includes('/') ? id : undefined], night = id === 'night';
    if (night ? !this.nightsOpen : !isOpen(this.progress, ORDER, top)) return;
    this.endLesson(); this.stash = null;
    const job = night ? nightShift(anySeed(), this.progress.nights.worked) : jobFor(top);
    if (job.tickets) { this.startShift(job, own); return; }
    this.shift = null; this.desks = [];
    this.layJob(id);
    this.greet();
  }
  /** The ticket on the table, and whoever wrote it. */
  private greet() {
    this.job.pages.start?.forEach((p) => this.learn(p));
    this.hud.open('ticket-box');
    const bench = this.benchCount, greet = () => { if (bench !== this.benchCount) return; if (this.hud.modalOpen) this.after(0.3, greet); else this.summon(() => this.say(this.job.lines.intro)); };
    this.after(0.3, greet);
  }
  /** Puts a job on the desk: shelf, ticket, parts and hidden faults. */
  private layJob(id: string) {
    const job = jobFor(id, this.progress.jobs[id]?.plays ?? 0);
    this.lay(job.tickets?.[0].job ?? job);
  }
  private lay(job: JobData) {
    this.job = job;
    const { shelf, title, start, bandsOnly } = job, rank = rankOf(job.id);
    this.setBoss(rank.id);
    this.arrange(rank.id, start, job.site);
    this.setUpBench();
    this.room.setJob(shelf, title, 'OPEN', rank, { board: !!start.board, blankLabels: bandsOnly === 'all' }); this.pack();
    this.hud.setTicket(job, false, !!this.shift);
    this.labButtons();
    this.clock = 0;
    this.showTasks();
    this.stage.zoom = 0;
  }

  // ---- several tickets at once ----

  private get nightsOpen() { return !!this.progress.jobs[RANKS.at(-1)!.jobs.at(-1)!.id]; }
  /** own: only this ticket, with everybody else already helped. */
  private startShift(job: JobData, own?: string) {
    const s = this.shift = new Shift(job, anySeed(), this.progress.jobs[job.id]?.faults), at = Math.max(0, s.tickets.findIndex((t) => t.ticket.job.id === own));
    this.desks = []; this.seen.clear(); s.go(at);
    if (own) s.tickets.forEach((_, i) => { if (i !== at) s.file(i, [], []); });
    this.lay(s.here.ticket.job); this.linkUp();
    if (own) { this.seen.add(at); return; }
    job.pages.start?.forEach((p) => this.learn(p));
    this.showBoard(job.brief);
  }
  private showBoard(said: string[] = []) {
    const s = this.shift;
    if (!s || this.demo || this.testing || this.lesson) return;
    const relaxed = this.hud.settings.relaxed || !s.job.minutes, left = Math.ceil((s.job.minutes ?? 0) * 60 - s.clock);
    this.hud.showBoard({
      title: s.job.title, brief: said, relaxed,
      rows: s.tickets.map((t, i) => ({
        title: t.ticket.job.title, place: t.ticket.place, who: t.ticket.who, says: t.ticket.says, perMinute: t.ticket.perMinute, lost: Math.floor(t.lost),
        jette: t.helped ? 'did' : i === s.helping ? 'busy' : !s.whyNoHelp(i) ? 'can' : undefined,
        state: t.filed ? 'done' : t.runs ? 'paperwork' : i === s.at && this.seen.has(i) ? 'here' : this.seen.has(i) ? 'begun' : 'open',
        needs: (t.ticket.needs ?? []).map((n) => `Gets its ${n.what === 'air' ? 'air' : 'power'} from: ${s.tickets.find((x) => nameOf(x.ticket) === n.from)!.ticket.job.title}.`).join(' '),
      })),
      help: this.helpFacts,
      clock: relaxed ? 'No clock today. Take your time.' : left > 0 ? `The ship leaves in ${clockText(left)}. The clock stands still while you read this.` : 'The ship has left without us. The machines still have to run.',
    });
  }
  private get helpFacts() {
    const s = this.shift!, { money, owned } = this.progress, price = s.helpPrice;
    return { price, money, used: s.tickets.some((t) => t.helped) ? 'done' as const : s.helping !== null ? 'busy' as const : undefined, sells: owned.length > 0 };
  }
  /** Sends somebody else to a machine. They are paid when it runs. */
  private hire(i: number) {
    const s = this.shift;
    if (!s || this.demo || this.testing || this.locked || this.lesson || this.progress.money < s.helpPrice || !s.hire(i)) return;
    this.sound.stamp();
    const name = s.tickets[i].ticket.job.title;
    if (i !== s.at) { this.desks[i] = undefined; this.showBoard([`Jette is on her way to this one: ${name}. She needs about a minute, and you pay when it runs.`]); return; }
    // You stand in her way, so you go on to the next one. With nothing else to do, you wait, and that takes no time to play.
    const next = s.tickets.findIndex((t, k) => !t.filed && k !== i);
    this.hud.close('board-box');
    if (next < 0) { this.rushHelp(); return; }
    this.goTo(next); this.desks[i] = undefined;
  }
  private rushHelp() { const ready = this.shift?.rush() ?? null; if (ready !== null) this.helped(ready); }
  /** She is done: the machine runs, and the money goes. */
  private helped(i: number) {
    const s = this.shift!, price = s.helpPrice, { title } = s.tickets[i].ticket.job;
    this.desks[i] = undefined; this.linkUp();
    if (i === s.at) this.wakeUp();
    this.progress = { ...this.progress, money: Math.max(0, this.progress.money - price) };
    this.save(); this.useGoods();
    this.jettePaid(price, `${title} runs again. That makes ${price} €, please.`);
    if (!s.over) return;
    const wrapUp = () => { if (this.shift !== s) return; if (this.hud.modalOpen || this.payoff.busy || this.lesson || this.demo) this.after(0.4, wrapUp); else this.finishShift(); };
    this.after(4.2, wrapUp);
  }
  /** You stand in front of it, so you see it: everything mended, the power on, and a finger on Start. */
  private wakeUp() {
    const { bench } = this, main = bench.parts.find(isMain), start = bench.parts.find((p) => p.spec.kind === 'button' && p.spec.label === 'Start');
    for (const f of this.faults) repair(bench, this.tags, this.job.start, f);
    if (main) { bench.setLock(main.id, false); if (!main.closed) bench.setSwitch(main.id, true); }
    this.sync();
    if (start) this.after(0.4, () => { if (this.bench !== bench) return; bench.press(start.id, true); this.after(1.2, () => bench.press(start.id, false)); });
  }
  /** Walks in, says what it costs, and takes it. */
  private jettePaid(price: number, words: string) {
    this.summon(() => { this.say(words); this.after(this.calm ? 0.6 : 1.3, () => { this.payoff.start(`${price} €`); this.hud.spent(`−${price} €`, POOF.at); }); }, 'jette');
    this.stayUntil += 4;
  }
  /** Walks over to another ticket. The bench left behind waits, exactly as it is. */
  private goTo(i: number) {
    const s = this.shift;
    if (!s || this.demo || this.testing || this.locked || this.lesson || i === s.helping) return;
    const fresh = !this.seen.has(i);
    if (i !== s.at) {
      this.dropEverything(); this.setTool('hands');
      this.desks[s.at] = this.snapshot();
      s.go(i);
      const back = this.desks[i];
      if (back) back(); else this.lay(s.here.ticket.job);
    }
    this.seen.add(i); this.linkUp(); this.sound.tick();
    if (fresh) this.greet(); else if (this.report) this.openReport(this.benchCount);
  }
  /** Air and phases that come from the machine of another ticket: cut while that one is down, back as soon as it runs. */
  private linkUp() {
    const s = this.shift;
    if (!s || this.job !== s.here.ticket.job) return;
    const missing = s.missing(s.at);
    for (const { what } of s.here.ticket.needs ?? []) {
      const need = missing.find((m) => m.what === what);
      if (!!need !== starved(this.bench, what)) starve(this.bench, need ?? (what === 'air' ? { what } : { what, pole: 0 }), !!need);
    }
  }
  /** What this ticket waits for, and whose machine it comes from. */
  private get waiting() {
    const s = this.shift, need = s && !this.lesson && s.missing(s.at)[0];
    return need ? { what: need.what, from: s.tickets[need.from].ticket.job.title } : undefined;
  }
  private fileTicket(questions: Question[], chosen: number[]) {
    const s = this.shift!, { here, at } = s, { attempt, job } = this, right = questions.every((q, i) => q.options[chosen[i]].right);
    attempt.reported(right);
    here.attempt = attempt; here.costs = attempt.watched ? [] : bill(this.bench, this.startIds, attempt);
    s.file(at, questions, chosen);
    this.report = null; this.hud.setTicket(job, false, true); this.sound.stamp();
    for (const p of [...(job.pages.done ?? []), ...this.faults.map((f) => f.fault.page)]) this.learn(p);
    if (s.over) { this.finishShift(); return; }
    this.hud.close('report-box');
    if (s.onlyHelp) { this.rushHelp(); return; }
    const fed = s.tickets.filter((t) => !t.runs && t.ticket.needs?.some((n) => n.from === nameOf(here.ticket))).map((t) => t.ticket.job.title);
    this.showBoard([attempt.watched ? 'That one was done for you.' : right ? 'Your report holds up.' : 'That report does not hold up. The papers at the end say why.', ...(fed.length ? [`${job.title} runs, so it feeds the others again: ${fed.join(', ')}.`] : [])]);
  }
  private finishShift() {
    const s = this.shift!, { job, tickets, watched } = s, { id } = job, night = id === 'night', relaxed = this.hud.settings.relaxed, stars = s.stars, lost = tickets.reduce((n, t) => n + (t.attempt?.partsLost ?? 0), 0);
    const before = night ? undefined : this.progress.jobs[id], pay = shiftPay(s, before, relaxed), had = experience(this.progress), earnedBefore = this.jobsEarned, held = !watched && (relaxed || s.onTime);
    this.progress = night ? recordNight(this.progress, held) : recordJob(this.progress, id, stars, [...new Set(tickets.flatMap((t) => t.faults.map((f) => f.fault.id)))]);
    if (pay) this.progress = { ...this.progress, money: this.progress.money + pay.total };
    this.save(); this.useGoods();
    if (pay) this.after(0.9, () => this.sound.coins());
    job.pages.done?.forEach((p) => this.learn(p));
    this.unlocked(earnedBefore);
    stars.filter(Boolean).forEach((_, i) => this.sound.ding(0.35 + i * 0.22, i));
    const next = ORDER[ORDER.indexOf(id) + 1], last = !night && !next, xp = experience(this.progress), { nights } = this.progress, theirs = `${watched} of ${tickets.length} tickets were done for you, so there are no stars this time.`;
    const hers = tickets.find((t) => t.helped), jette = hers ? ` Jette mended this one for ${s.helpPrice} €: ${hers.ticket.job.title}.` : '';
    const run = !night ? '' : held ? ` ${nights.run === 1 ? 'That is one night in time' : `That is ${nights.run} nights in time, one after the other`}. Your best run is ${nights.best}.` : watched ? ' A night with help does not count for your run.' : ` The ship left without us, so your run starts again. Your best is ${nights.best}.`;
    this.hud.showResult(job.title, tickets.flatMap((t) => t.questions.map((q) => ({ ...q, question: `${t.ticket.job.title}: ${q.question}` }))), tickets.flatMap((t) => t.chosen), {
      stars,
      why: watched ? [theirs, theirs, theirs] : [stars[0] ? 'Every report holds up.' : 'Not every report held up. Look below.', stars[1] ? 'Everything you touched still works.' : `${lost} lost along the way.`, stars[2] ? 'Off before every change, on every machine.' : 'Somewhere, hands went in before it was safe.'],
      learned: job.learned, order: `${relaxed ? '' : orderSaid(s)}${jette}${run}`.trim() || undefined,
      pay: pay ? { ...pay, money: this.progress.money } : undefined, xp: { gained: xp - had, total: xp },
      promotion: last ? rankOf(id).promotion : undefined,
      next: night ? { title: '', name: 'Another night', go: () => this.startJob('night') } : last ? { title: '', name: 'Go outside, they are waiting', go: () => this.ending(relaxed || s.onTime) } : { title: jobFor(next).title, go: () => this.startJob(next) },
      redo: () => this.startShift(job),
    });
  }
  /** The ship leaves, and everybody has something to say. */
  private ending(onTime = true) {
    const { jobs, money, pages } = this.progress, done = ORDER.filter((id) => jobs[id]).length;
    this.sound.jingle(); this.cheer(0);
    this.hud.showEnding({
      onTime,
      lines: [
        { who: 'Rosalinde Schicht', says: onTime ? 'Forty jars a minute, and not one of them late. I am not crying, it is the vinegar.' : 'Late, but every single jar. The captain had two coffees and my biscuits. I am not crying, it is the vinegar.' },
        { who: 'Professor Wattnot', says: 'I taught you everything! Well. I taught you the LED. The LED was important.' },
        { who: 'Berta Knopf', says: 'You listened to the machines, and not to the people. That was the whole trick.' },
        { who: 'Tilo Takt', says: 'I have written a new note. It says: ask them first. It is the only one I am keeping.' },
      ],
      facts: [['Jobs finished', `${done} of ${ORDER.length}`], ['Stars', `${starCount(this.progress)} of ${ORDER.length * 3}`], ['Experience', String(experience(this.progress))], ['Money in your pocket', `${money} €`], ['Pages in your notebook', `${pages.length} of ${PAGES.length}`]],
      night: () => this.startJob('night'),
    });
  }

  private showJobs() {
    const { nights } = this.progress, n = nights.worked;
    this.hud.showJobs(RANKS.map((r) => ({
      heading: r.heading,
      note: PLACES[r.id].note,
      rows: r.jobs.map((j) => ({ id: j.id, title: j.title, stars: this.progress.jobs[j.id]?.stars ?? null, open: isOpen(this.progress, ORDER, j.id), current: this.started && !this.lesson && j.id === (this.shift?.job.id ?? this.job.id) })),
      skip: isOpen(this.progress, ORDER, r.jobs[0].id) ? undefined : { text: PLACES[r.id].skip, id: r.jobs[0].id },
    })), starCount(this.progress), this.nightsOpen ? { here: this.shift?.job.id === 'night', said: n ? `Random faults on random machines. ${n} ${n === 1 ? 'night' : 'nights'} so far, ${nights.run} in time in a row, and your best run is ${nights.best}.` : 'Random faults on random machines, and no two nights are the same. How many can you finish before the ship leaves, one after the other?' } : null);
  }
  /** Brings in the boss of a rank. The first time, they have to be built. */
  private setBoss(rank: string) {
    const next = (this.bosses[rank] ??= rank === 'jette' ? new Jette() : rank === 'engineer' ? new Rosalinde() : rank === 'junior' ? new Tilo() : new Berta());
    if (next === this.professor) return;
    const here = this.professor.here;
    this.professor.group.visible = false;
    this.professor = next;
    if (!next.group.parent) this.floor.rig.add(next.group);
    if (here) next.come(); else next.go();
  }

  // ---- the factory ----

  /** Puts up the hall or the desk, whichever a rank works at. Before any part is drawn: they look different on a wall. */
  private arrange(rank: string, start?: JobData['start'], site?: JobData['site']) {
    if (rank === 'engineer' && start) this.floor.enter(start.parts, site); else this.floor.leave();
    this.fx.wall = this.floor.open; this.hud.atFactory(this.floor.open);
  }
  /** Walks somewhere in the hall. */
  private visit(id: PlaceId) {
    if (!this.floor.open || this.locked || this.demo || id === this.floor.place) return;
    this.floor.go(id); this.stage.zoom = 0; this.sound.tick(); this.petting = null;
  }
  private stepBack() { if (this.stage.zoom > 0.02) this.stage.zoom = 0; else this.visit('hall'); }
  /** Off, lock, test: whether a hand may go in there now. If not, it says so, and sometimes it hurts. */
  private mayTouch(ends: string[] = [], wiring = true): boolean {
    if (!this.floor.open || this.demo || this.floor.garage) return true;
    const danger = risk(this.bench, ends, this.tested, wiring), live = mainOn(this.bench);
    if (!danger) return true;
    const count = !this.celebrated && this.report === null;
    if (danger === 'untested') {
      if (!this.told.has('untested')) { this.once('untested', () => { this.sound.unclip(); this.tell('It is locked, but is it dead? Meter on V~, and the probes on two of the upper terminals of the fuses. Then touch it.'); this.learn('lockout'); }); return false; }
      if (count && this.attempt.edited(true)) this.tell('You did not test it. This time it was dead, and the star for safe work is gone all the same.');
      this.tested = true; return true;
    }
    const first = count && this.attempt.edited(true);
    this.learn('lockout');
    if (danger === 'unlocked') {
      const main = this.bench.parts.find(isMain)!;
      this.bench.setSwitch(main.id, true); this.sound.clack(); this.sound.relay(true); this.right.react('flinch', 0.7);
      this.after(0.4, () => this.tell(`Somebody walked past, saw the isolator was off, and kindly switched it on again. That is what your padlock is for.${first ? ' You still have ten fingers, but not that star.' : ''}`));
      return false;
    }
    const at = this.onThing.clone();
    this.sound.yelp(); this.sound.pop(); this.fx.sparks(at, 16); this.fx.smoke(at, 5); this.hud.flash(); this.stage.shake(0.2);
    this.right.react('flinch', 1.1); this.left.react('flinch', 0.9);
    if (this.professor.here) this.professor.react('duck', 0.8);
    this.after(0.8, () => this.tell(!live ? 'Zzzt! Those three come straight from the street. They stay live whatever you switch off, so leave them alone.' : first ? 'Zzzt! Your hair stands up, and it is not a good look. Isolator off, padlock on, measure, and only then touch.' : 'Zzzt! It is still live. Isolator, padlock, meter, and then hands.'));
    return false;
  }
  /** Notices when the meter has shown that the locked cabinet is dead. */
  private watchLockout(dt: number) {
    if (!this.floor.open || this.floor.garage) return;
    if (mainOn(this.bench) || !this.bench.parts.some((p) => p.locked)) { this.tested = false; this.testingDead = 0; return; }
    if (this.tested) return;
    this.testingDead = this.tool !== 'red' && this.tool !== 'black' && provenDead(this.bench) ? this.testingDead + dt : 0;
    if (this.testingDead < 0.5) return;
    this.tested = true; this.sound.ding();
    if (!this.undone.some((t) => t.dead)) this.tell('0 V, and your lock keeps it that way. Now it is safe to touch.');
  }
  /** The padlock: on its hook, or on the isolator. */
  private toggleLock(id: string) {
    const p = this.bench.part(id)!;
    if (p.closed) { this.note('It only fits when the isolator is off.'); this.sound.unclip(); return; }
    this.bench.setLock(id, !p.locked); this.sound.clipSnap(); this.sound.ratchet();
    this.note(this.bench.part(id)!.locked ? 'Locked. The key goes into your pocket.' : 'Your padlock is off again.');
  }
  /** Things with screws in them stay on the wall until nothing holds them any more. */
  private bolted(id: string) { return this.floor.open && (this.wired(id) || this.stays(this.bench.part(id)!.spec)); }
  private updateSpots() {
    const { floor } = this;
    if (!floor.open) return;
    const on = this.started && !this.hud.modalOpen && !this.locked && !this.demo && this.stage.zoom < 0.05;
    const aimed = !on || !floor.far ? null : this.aimed ?? (this.hover.kind === 'place' ? this.hover.place : null), zone = floor.views.find((v) => v.id === aimed)?.zone;
    const corner = (x: number, z: number) => this.project(new THREE.Vector3(x, 0.35, z)); // where the cursor is measured too
    this.hud.frame(zone ? [corner(zone.minX, zone.minZ), corner(zone.maxX, zone.maxZ)] : null);
    this.stage.renderer.domElement.classList.toggle('pointing', this.started && floor.far); this.stage.renderer.domElement.classList.toggle('there', !!aimed);
    this.hud.bagOpen(this.started && !floor.far && !this.hud.modalOpen, this.carry && !this.carry.id ? this.room.bins.findIndex((b) => b.spec === this.carry!.spec) : -1);
    if (on && !floor.far && this.room.bins.length && !this.lesson && !this.hud.speaking && !this.progress.pages.includes('bag')) {
      this.learn('bag'); this.tell('No bench out here, and no shelf. The spares for this job are in your bag, on the left: click one, then click the old one it replaces.');
    }
    this.hud.spots(!on ? [] : floor.views.filter((v) => v.id !== floor.place && v.id !== 'hall').map((v) => ({ id: v.id, name: v.name, ...this.project(new THREE.Vector3(...v.sign)) })), !floor.far);
  }

  /** The sign the cursor is on. Signs are buttons, so the picture behind them does not know. */
  private aimed: PlaceId | null = null;

  /** Puts the spare parts of a job into the bag. At a desk they are in the drawers. */
  private pack() {
    const { open } = this.floor;
    this.aimed = null; if (!open) { this.hud.frame(null); this.stage.renderer.domElement.classList.remove('pointing', 'there'); }
    this.hud.bag(open ? this.room.bins.map(({ spec }) => ({ name: shortName(spec), full: partName(spec), picture: pictureOf(spec, this.stage.renderer) })) : null);
  }
  /** A click on something in the bag: it is in your hand. The same one again goes back. */
  private takeFromBag(index: number, at: { x: number; y: number }) {
    if (this.locked || this.demo) return;
    const had = this.carry && !this.carry.id ? this.carry.spec : null;
    if (this.carry || this.wiring || this.treat) this.dropEverything();
    if (had && had === this.room.bins[index]?.spec) return;
    if (this.tool !== 'hands') this.setTool('hands');
    this.pointer.set((at.x / innerWidth) * 2 - 1, 1 - (at.y / innerHeight) * 2); this.px = at; this.stage.zoom = 0;
    this.look(); this.press = { x: at.x, y: at.y, moved: false, part: null };
    this.takeFromBin(index);
  }
  /** The point behind something in the bag, for the hand that reaches there. */
  private inBag(index: number, out: THREE.Vector3) {
    const at = this.hud.bagSpot(index); if (!at) return out.set(...this.floor.view.at);
    this.ray.setFromCamera(new THREE.Vector2((at.x / innerWidth) * 2 - 1, 1 - (at.y / innerHeight) * 2), this.stage.camera);
    const { origin, direction } = this.ray.ray; return out.copy(origin).addScaledVector(direction, (origin.y - 1.2) / -direction.y);
  }

  // ---- tutorials ----

  private showLessons() {
    this.hud.showLessons(LESSONS.map((l) => ({ id: l.id, title: l.title, about: l.about, done: this.progress.lessons.includes(l.id) })), this.started);
  }
  /** Lays out a practice circuit. Whatever was on the bench is kept and comes back afterwards. */
  private startLesson(id: string, intro: string | null) {
    if (this.locked || !lessonFor(id)) return;
    if (!this.started) this.enter(); else if (!this.lesson && !this.stash) this.keepJob();
    const data = lessonFor(id)!;
    this.clearDesk(); this.arrange('student');
    this.professor.go();
    this.bench = new Bench({ seed: 4 });
    const tags = layOut(this.bench, data.start);
    this.bench.clearHistory();
    if (data.on) this.bench.setSwitch(tags.SW, true);
    this.lesson = { data, tags, step: 0, held: 0, said: '', intro };
    this.hud.tasks([]); this.hud.lab(false, false, false);
    this.room.setJob([], data.title, 'PRACTICE', RANKS[0], { board: false, blankLabels: false }); this.pack();
    this.job = { ...JOBS[0], title: data.title, start: data.start, tasks: undefined, faults: undefined, electricity: 'on', pages: {}, shelf: [] };
    this.flowLeft = null; this.setFlow(false); this.hud.scaleTop(9);
    this.stage.zoom = 0;
    this.useGoods();
    this.sync();
    this.showLessonStep();
  }
  private keepJob() { this.stash = this.snapshot(); }
  /** The bench as it is now, and a way to get it back. */
  private snapshot(): () => void {
    const { bench, job, faults, attempt, readings, told, report, works, celebrated, finishing, flowLeft, flowOn, lastHint, solutionSeen, hintBook, startIds, clock, tested, tags } = this;
    const rank = rankOf(job.id), { place } = this.floor;
    return () => {
      this.clearDesk(); this.setBoss(rank.id); this.arrange(rank.id, job.start, job.site); this.floor.go(place);
      Object.assign(this, { bench, job, faults, attempt, readings, told, report, works, celebrated, finishing, flowLeft, lastHint, solutionSeen, hintBook, startIds, clock, tested, tags });
      this.seenKick = bench.kick?.count ?? 0; // an old spike is not news
      this.room.setJob(job.shelf, job.title, 'OPEN', rank, { board: !!job.start.board, blankLabels: job.bandsOnly === 'all' }); this.pack();
      this.hud.setTicket(job, report !== null, !!this.shift);
      this.setFlow(flowOn && flowLeft === null); this.hud.scaleTop(bench.supply);
      this.labButtons();
      this.showTasks(); this.sync();
      if (finishing && !celebrated) this.after(1, () => this.finish());
    };
  }
  private endLesson() { if (this.lesson) { this.lesson = null; this.hud.lesson(null); } }
  private leaveLesson() {
    const intro = this.lesson?.intro;
    this.endLesson();
    const back = this.stash; this.stash = null;
    if (back && !intro) back(); else this.startJob(intro ?? nextJob(this.progress, ORDER));
  }
  private showLessonStep() {
    const l = this.lesson!, { steps, title } = l.data;
    this.hud.lesson({ title, step: l.step + 1, steps: steps.length, said: l.said, text: steps[l.step].text.replace(/\{(\w+)\}/g, (_, id) => (this.hud.keys[id] ? ` (key ${keyName(this.hud.keys[id])})` : ' (at the bottom of the screen)')), leave: l.intro ? (dueLesson(this.progress) ? null : 'To my first job') : this.stash ? 'Back to my job' : 'Leave' });
  }
  private updateLesson(dt: number) {
    const l = this.lesson;
    if (!l || l.step >= l.data.steps.length) return;
    const step = l.data.steps[l.step];
    l.held = !this.flipping && step.done(new See(this.bench, l.tags)) ? l.held + dt : 0;
    if (l.held > 0.45) {
      const reading = this.bench.reading();
      l.said = step.then?.replace('{value}', minus(`${reading.text} ${reading.unit}`)) ?? '';
      l.held = 0; l.step++;
      this.sound.ding();
      if (l.step < l.data.steps.length) this.showLessonStep(); else { this.hud.pointers([]); this.after(l.said ? 2.4 : 0.8, () => { if (this.lesson === l) this.finishLesson(); }); }
      if (l.step >= l.data.steps.length && l.said) this.tell(l.said);
      return;
    }
    this.hud.pointers(this.hud.modalOpen ? [] : this.aims(step.aim, l.tags).map((at) => this.project(at)));
  }
  /** Where the arrows go. Ends that have their probe need none, unless that would leave no arrow at all. */
  private aims(all: string[], tags: Record<string, string>) {
    const { red, black } = this.bench.meter, taken = (a: string) => { const [tag, pin] = a.split('.'), t = `${tags[tag]}.${pin}`; return !!pin && (red === t || black === t); };
    const free = all.filter((a) => !taken(a));
    return (free.length ? free : all).map((a) => this.aimAt(a, tags)).filter((v) => v !== null);
  }
  private aimAt(aim: string, tags: Record<string, string>): THREE.Vector3 | null {
    const [kind, what] = aim.split(':');
    if (kind === 'dial') return this.meter.dialSpot(what as 'dcv');
    if (kind === 'wire') { const lead = this.leads.get(tags[what]); return lead ? lead.points[lead.points.length >> 1].clone() : null; }
    const [tag, pin] = aim.split('.'), id = tags[tag];
    if (!this.bench.part(id)) return null;
    if (!pin) return this.views.get(id)!.group.position.clone().setY(1.3);
    return this.terminalAt(`${id}.${pin}`);
  }
  private finishLesson() {
    const { data, intro } = this.lesson!, next = LESSONS[LESSONS.indexOf(data) + 1];
    if (this.hud.modalOpen || this.wiring || this.carry) { const l = this.lesson; this.after(0.6, () => { if (this.lesson === l) this.finishLesson(); }); return; }
    this.progress = { ...this.progress, lessons: [...new Set([...this.progress.lessons, data.id])] };
    this.save(); this.learn(data.page);
    this.sound.jingle();
    this.right.react('thumbsUp', 1.6, this.thumbs(1));
    const home = { text: intro ? 'To my first job' : this.stash ? 'Back to my job' : 'To the jobs', run: () => this.leaveLesson() };
    const on = next && { text: `Next: ${next.title}`, run: () => this.startLesson(next.id, intro) };
    // At the start, volts and amps both have to be done; the rest can wait until it is needed.
    const due = intro && dueLesson(this.progress);
    this.hud.lessonDone(data.title, data.end, lessonPicture(data), !on ? [home] : due ? [{ text: `Next: ${lessonFor(due)!.title}`, run: () => this.startLesson(due, intro) }] : intro ? [home, on] : [on, home]);
  }

  // ---- shop ----

  private get inShop() { return isOpen(this.progress, ORDER, RANKS[1].jobs[0].id); }
  private has(id: string) { return this.progress.using.includes(id); }
  // ---- decorating ----

  private get jobsEarned() { return earned(this.progress); }
  /** A slip of paper when a finished job opened something new for the wall or the desk. */
  private unlocked(before: number) {
    const now = this.jobsEarned, gate = (at: number) => before < at && now >= at, thing = ORNAMENTS.find((o) => !o.shop && gate(o.at));
    const news = gate(PICTURE_AT) ? 'you can hang a picture on the wall' : gate(DESK_AT) ? 'the desk is yours to decorate' : gate(LIGHTS_AT) ? 'fairy lights for the parts rack' : thing ? `${thing.name.toLowerCase()} for your desk` : null;
    const tell = () => { if (this.hud.modalOpen || this.hud.slipShown) this.after(0.5, tell); else this.hud.slip(`New: ${news}`, () => this.showDecor()); };
    if (news) this.after(0.5, tell);
    this.useDecor();
  }
  private showDecor(said = '') {
    const { decor, jobsEarned: jobs } = this, owned = this.progress.owned, after = (at: number) => (jobs >= at ? undefined : `after ${at} jobs`);
    this.hud.showDecor({
      jobs, pictureAt: PICTURE_AT, deskAt: DESK_AT, picture: this.picture, frame: decor.frame, frames: FRAMES, said,
      places: STANDS.map((p) => ({ ...p, what: decor.places[p.id] ?? '', choices: ORNAMENTS.map((o) => ({ id: o.id, name: o.name, needs: usable(o.id, jobs, owned) ? undefined : o.shop ? 'from the tool shop' : after(o.at) })) })),
      mat: decor.mat, mats: MATS.map((m) => ({ id: m.id, name: m.name, needs: after(m.at) })), lights: decor.lights, lightsNeed: after(LIGHTS_AT),
    });
  }
  private setDecor(decor: Decor) { this.decor = decor; if (!this.trial) saveDecor(decor); this.useDecor(); }
  /** Shows what has been earned and put out. What was taken over from another progress file waits until it is earned here too. */
  private useDecor() {
    const { decor, jobsEarned: jobs, picture, room } = this, may = Object.entries(decor.places).filter(([, what]) => usable(what, jobs, this.progress.owned)), mat = MATS.find((m) => m.id === decor.mat)!;
    room.decor.show(Object.fromEntries(may), decor.lights && jobs >= LIGHTS_AT);
    room.decor.setFrame(decor.frame);
    room.setMat(jobs >= mat.at ? mat : MATS[0]);
    const want = jobs >= PICTURE_AT ? picture : null;
    if (want === this.hung) return;
    this.hung = want;
    if (!want) room.decor.setImage(null); else void toImage(want).then((i) => { if (this.hung === want) room.decor.setImage(i); });
  }
  private hung: string | null = null;
  private async hangPicture(file: Blob) {
    const small = await shrink(file);
    if (!small) { this.showDecor('That file is not a picture this browser can open. JPG, PNG, WebP and GIF work.'); return; }
    this.picture = small;
    const kept = !!this.trial || savePicture(small);
    this.sound.drop(); this.useDecor();
    this.showDecor(kept ? '' : 'It hangs, but this browser has no room to keep it. It will be gone next time.');
  }

  /** What somebody at work for you will want when they are done. */
  private get promised() { return this.shift && this.shift.helping !== null ? this.shift.helpPrice : 0; }
  /** The shop was opened from the board, to turn things into money. */
  private selling = false;
  private showShop() {
    const { money, owned, using } = this.progress, rows = (tool: boolean) => GOODS.filter((g) => (g.kind === 'tool') === tool).map((g) => ({ ...g,  owned: owned.includes(g.id), back: resale(g.price), using: g.kind === 'desk' ? onDesk(this.decor, g.id) : using.includes(g.id), afford: money - this.promised >= g.price }));
    const shelves = [{ heading: 'Measuring tools', rows: rows(true) }, { heading: 'Nice to have', rows: rows(false) }];
    this.hud.showShop({ money, promised: this.promised, selling: this.selling && this.shift ? this.shift.helpPrice : null }, this.selling ? shelves.map((s) => ({ ...s, rows: s.rows.filter((r) => r.owned) })).filter((s) => s.rows.length) : shelves);
  }
  /** Puts everything owned and switched on where it belongs. */
  private useGoods() {
    this.bench.meter.fine = this.has('fineMeter');
    wearGloves((GOODS.find((g) => g.kind === 'gloves' && this.has(g.id))?.id ?? null) as Glove);
    this.useDecor();
    if (!this.has('thermal')) this.thermalOn = false;
    if (!this.has('scope')) this.scopeOn = false;
    if (!this.has('clamp') && this.tool === 'clamp') this.setTool('hands');
    this.hud.gear(this.has('clamp'), this.has('thermal'), this.has('scope'));
    this.hud.lamps(this.thermalOn, this.scopeOn);
    this.hud.wallet(this.progress.money, this.inShop);
  }
  private toggleThermal() { if (!this.has('thermal')) return; this.thermalOn = !this.thermalOn; if (!this.thermalOn) this.hud.tags([]); this.sound.dial(); this.hud.lamps(this.thermalOn, this.scopeOn); }
  private toggleScope() { if (!this.has('scope')) return; this.scopeOn = !this.scopeOn; this.sound.dial(); this.hud.lamps(this.thermalOn, this.scopeOn); }
  private updateTools(dt: number) {
    const { kick, meter } = this.bench;
    if (this.has('thermal')) {
      const spots = heatSpots(this.bench);
      for (const h of spots) this.warmth.set(h.id, ease(this.warmth.get(h.id) ?? 22, h.celsius, 0.45, dt));
      if (this.thermalOn) this.hud.tags(this.hud.modalOpen ? [] : spots.flatMap((h) => {
        const view = this.views.get(h.part), t = this.warmth.get(h.id)!;
        return view ? [{ ...this.project(view.spotAt(h.spot === 'body' ? 'motor' : h.spot)), text: `${h.spot === 'bearing' ? 'Bearing ' : h.spot.startsWith('exhaust') ? `Exhaust ${cylinderOf(h.spot)}: ` : ''}${Math.round(t)} °C`, colour: `#${voltColour(t - 22, 80).getHexString()}` }] : [];
      }));
    }
    const fresh = kick && kick.count !== this.seenKick ? kick : null;
    this.seenKick = kick?.count ?? 0;
    if (this.scopeOn) {
      const { red, black } = meter, both = red !== null && black !== null;
      this.scope.push(dt, both ? this.bench.between(red, black) : 0, both && fresh ? fresh.between(red, black) : null);
      this.scope.draw(both);
    }
    this.updateLab(dt);
    for (const p of this.bench.parts) if (p.spec.kind === 'relay') { if (this.relays.has(p.id) && this.relays.get(p.id) !== p.closed) this.sound.relay(p.closed); this.relays.set(p.id, p.closed); }
    const m = theMachine(this.bench), w = m?.run, line = this.bench.parts.find((p) => p.spec.kind === 'motor3');
    if (line?.run && this.started) { const amps = this.bench.state(line.id).amps, spin = Math.abs(line.run.omega) / MOTOR3.syncRad; this.sound.machine(spin * 60 + (amps > 0.5 ? 14 : 0), amps / 8, line.run.slipping && spin > 0.1 ? 1 : 0, line.fit?.bearing === 'worn' ? spin : 0, 0); return; }
    const engine = engineOf(this.bench)?.go; this.sound.engine(engine?.kind === 'engine' && this.started ? engine.rpm : 0, engine?.kind === 'engine' ? engine.fires : [], engine?.kind === 'engine' && engine.cranking);
    if (!m || !w || !this.started) { const go = this.started ? this.bench.parts.find((p) => p.go?.kind === 'mixer' || p.go?.kind === 'belt')?.go : undefined, turn = go && 'speed' in go ? go.speed : 0; this.sound.machine(turn * 55, turn * 0.3, 0, 0, 0); return; }
    const { bearing, ratio } = MACHINES[m.spec.machine], turning = Math.min(1, Math.abs(w.out) * ratio / 60);
    this.sound.machine(Math.abs(w.omega), Math.abs(this.bench.state(m.id).amps) / 2, w.slipping && Math.abs(w.omega) > 5 ? 1 : 0, m.fit?.bearing === 'worn' && bearing[1] ? turning : 0, MACHINES[m.spec.machine].fan ? turning : 0);
    // Nobody wants to wait below: with the power off, the brake is let go and the hook comes down.
    const held = !!MACHINES[m.spec.machine].hoist && w.height > 0 && Math.abs(this.bench.state(m.id).amps) < 0.01 && !('both' in this.job.goal && this.job.goal.both);
    this.idleHoist = held ? this.idleHoist + dt : 0;
    if (this.idleHoist > 1.2) this.bench.tamperPart(m.id, { run: { ...w, omega: 0, out: -5, height: Math.max(0, w.height - dt * 0.5) } });
  }

  private save() {
    if (this.trial) return;
    const stars = starCount(this.progress);
    this.hud.progressSaid(saveProgress(this.progress) ? `${stars} ${stars === 1 ? 'star' : 'stars'}, kept in this browser.` : 'This browser will not keep your progress. Save it to a file before you leave.');
  }

  /** Writes a notebook page the first time its idea comes up. */
  private learn(id: string) {
    if (this.progress.pages.includes(id) || !page(id)) return;
    this.progress = { ...this.progress, pages: [...this.progress.pages, id] };
    this.save(); this.showPages();
    this.hud.newPage(page(id)!.title);
    this.sound.page();
  }
  private showPages() { this.hud.setPages(this.progress.pages.flatMap((id) => PAGES.filter((p) => p.id === id)).reverse()); }

  private get undone(): MeasureTask[] { return (this.job.tasks ?? []).filter((t) => !this.readings.has(t.id)); }
  private showTasks() {
    const { tasks } = this.job;
    this.hud.tasks(tasks ? [{ text: this.job.works ?? 'The LED glows', done: this.works }, ...tasks.map((t) => ({ text: t.text, done: this.readings.has(t.id), value: this.readings.get(t.id) }))] : []);
  }

  /** Watches the probes for the measurements a job asks for. A reading has to be held for a moment. */
  private updateTasks(dt: number) {
    const reading = this.bench.reading(), { meter } = this.bench, clip = this.tool === 'clamp' && this.hover.kind === 'wire' ? this.hover.id : null;
    if (this.lesson || this.locked || this.tool === 'red' || this.tool === 'black') { this.holding.time = 0; return; }
    let seen = '', value = 0, act = () => {};
    if (reading.live) { seen = 'live'; act = () => this.once('live', () => { this.learn('live'); this.tell('That number is nonsense: the circuit is still powered. Switch off before you measure resistance.'); }); }
    // Only worth working out when milliamps are really running through the meter.
    const robbed = meter.mode === 'ma' && Math.abs(reading.value) > 0.0005 ? meterAcross(this.bench) : null;
    if (robbed) { seen = 'across'; act = () => this.once('across', () => { this.learn('ammeter'); this.tell(acrossText(robbed)); }); }
    for (const task of this.undone) {
      const got = clip ? clamped(this.bench, clip, task) : measured(this.bench, task);
      if (!got) continue;
      seen = task.id + got.backwards; value = got.value;
      act = () => { if (got.backwards) this.once('minus', () => { this.learn('minus'); this.tell('Right place, but there is a minus sign. Your two probes are the other way round, so swap them.'); }); else this.took(task, task.mode === 'watch' ? `${Math.round(got.value)} rpm` : clip ? this.clampText(got.value) : `${reading.text} ${reading.unit}`); };
      break;
    }
    // A motor that is still speeding up has no number worth writing down yet.
    if (seen !== this.holding.task || Math.abs(value - this.holding.value) > 0.015 * Math.abs(value)) this.holding = { task: seen, time: 0, value };
    if (!seen) return;
    const before = this.holding.time;
    this.holding.time += dt;
    if (before < 0.6 && this.holding.time >= 0.6) act();
  }
  private clampText(amps: number) { const f = formatReading(Math.abs(amps), 'amp', 0, true); return `${f.text} ${f.unit}`; }
  private once(key: string, run: () => void) { if (!this.told.has(key)) { this.told.add(key); run(); } }
  private took(task: MeasureTask, value: string) {
    this.readings.set(task.id, value);
    this.showTasks();
    this.sound.ding();
    this.tell(task.done.replace('{value}', value));
    if (task.page) this.learn(task.page);
    if (this.undone.length) return;
    const lab = forLab(this.job.goal);
    if (!this.works && !lab && judge(this.bench, this.job.goal).passed) { this.works = true; this.showTasks(); }
    if (this.works) { this.finishing = true; this.after(3.5, () => this.finish()); }
    else this.after(3.5, () => this.tell(lab ? 'All measured. Now press Test run, so I can see it work.' : 'All measured. Now flip the switch once more, so I can see it work.'));
  }

  /** The circuit was changed by hand. Doing that with the power on costs the safety star, once explained. */
  private handled() {
    if (this.floor.open) return; // there the hands are stopped before they get that far
    const power = mainOn(this.bench);
    if (!this.lesson && this.report === null && !this.celebrated && this.attempt.edited(power)) {
      this.learn('isolate');
      this.after(0.4, () => this.tell(this.bench.supply > 9 ? 'You changed the wiring with the power on. Here things turn and leads melt, so switch off first.' : 'You changed the wiring with the power on. Nine volts forgives you, a factory will not: switch off first.'));
    }
  }

  // ---- set-up ----

  /** Takes everything off the desk, ready for the next layout. */
  private clearDesk() {
    this.pickColour(null); this.endDemo();
    this.dropEverything();
    this.testing = null; this.hud.testing(null); this.ladder?.close(); this.freshTray = 0;
    for (const v of this.views.values()) v.dispose();
    for (const l of this.leads.values()) l.dispose();
    this.views.clear(); this.leads.clear();
    this.timers = [];
    this.flipping = null; this.locked = false; this.hud.suspense(false); this.hud.hush();
    this.readings = new Map(); this.told = new Set(); this.report = null;
    this.works = this.celebrated = this.finishing = false;
    this.warmth.clear(); this.relays.clear(); this.seenKick = 0; this.idleHoist = 0;
    this.lastHint = ''; this.solutionSeen = false; this.hintBook = new HintBook();
    this.benchCount++;
    this.flipToken++;
    this.setTool('hands');
  }
  private setUpBench(same?: Candidate[]) {
    this.clearDesk();
    const seed = anySeed(), { start, faults, electricity } = this.job;
    this.bench = new Bench({ seed });
    const tags = this.tags = layOut(this.bench, start);
    const given = same ?? (this.shift && this.shift.here.ticket.job === this.job ? this.shift.here.faults : null);
    this.faults = given ? given.map((c) => applyFault(this.bench, tags, c)) : faults ? pickFaults(start, faults, new Rng(seed), this.progress.jobs[this.job.id]?.faults).map((c) => applyFault(this.bench, tags, c)) : [];
    this.bench.clearHistory();
    this.attempt = new Attempt();
    this.startIds = this.bench.parts.map((p) => p.id);
    this.useGoods();
    this.hud.scaleTop(this.bench.supply);
    this.flowLeft = typeof electricity === 'number' ? electricity : null;
    this.setFlow(electricity === 'on');
    this.sync();
  }

  // ---- the electricity view ----

  private setFlow(on: boolean) {
    this.flowOn = on;
    this.flowUntil = on && this.flowLeft !== null ? this.time + GOGGLES : Infinity;
    this.hud.flowState(this.job.electricity !== 0, on, this.flowLeft);
  }
  private toggleFlow() {
    if (this.job.electricity === 0 || (!this.flowOn && this.flowLeft === 0)) return;
    if (!this.flowOn && this.flowLeft !== null) this.flowLeft--;
    this.setFlow(!this.flowOn);
    this.sound.dial();
  }
  private updateFlow(dt: number) {
    if (this.flowOn && this.time > this.flowUntil) { this.setFlow(false); this.sound.unclip(); }
    if (!this.flowOn) { if (this.flow.dots.count) this.flow.update(dt, [], true); return; }
    const { bench } = this, paths: Path[] = [], full = bench.supply, colourAt = (t: string) => voltColour(bench.voltsAt(t) ?? 0, full);
    for (const w of bench.wires) {
      if (bench.isAir(w.a)) continue;
      const lead = this.leads.get(w.id);
      if (lead) paths.push({ id: w.id, points: [this.terminalAt(w.a), ...lead.points, this.terminalAt(w.b)], amps: bench.wireAmps(w.id), colour: colourAt(w.a) });
    }
    for (const [id, view] of this.views) {
      if (isBattery(view) || this.carry?.id === id) continue;
      const over = view.spec.kind === 'led' ? 0.25 : view.spec.kind === 'switch' ? 0.45 : view.spec.kind === 'fuse' ? 0.6 : 0.36;
      for (const path of bench.paths(id)) {
        const a = this.terminalAt(path.from), b = this.terminalAt(path.to), lift = (f: number) => a.clone().lerp(b, f).add(new THREE.Vector3(0, over, 0));
        const middle = view.spec.kind === 'motor' || view.spec.kind === 'motor3' ? [view.spotAt('motor').add(new THREE.Vector3(-0.2, 0.42, 0)), view.spotAt('motor').add(new THREE.Vector3(0.2, 0.42, 0))] : [lift(0.2), lift(0.8)];
        paths.push({ id: path.id, points: [a, ...middle, b], amps: path.amps, colour: colourAt(path.from) });
      }
    }
    for (const f of bench.stripFlows()) paths.push({ id: f.from + f.to, points: [f.from, f.to].map((h) => this.terminalAt(h).add(new THREE.Vector3(0, 0.03, 0))), amps: f.amps, colour: colourAt(f.from) });
    this.flow.update(dt, paths, this.calm);
    if (!this.thermalOn) this.hud.tags(this.started && !this.hud.modalOpen ? bench.nets().flatMap((net) => {
      if (net.volts === null) return [];
      // Loose terminals first, then the hole furthest back, where fewest things stand in front of it.
      const spot = net.terminals.map((t) => ({ hole: isHole(t), at: this.terminalAt(t) })).sort((p, q) => Number(p.hole) - Number(q.hole) || p.at.z - q.at.z)[0];
      return [{ ...this.project(spot.at.setY(spot.at.y + (spot.hole ? 0.5 : 0.2))), text: `${Math.abs(net.volts) < 0.05 ? '0' : net.volts.toFixed(1)} V`.replace('-', '−'), colour: `#${voltColour(net.volts, full).getHexString()}` }];
    }) : []);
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
      const span = p.holes ? Math.hypot(holeAt(p.holes[0]).x - holeAt(p.holes[1]).x, holeAt(p.holes[0]).z - holeAt(p.holes[1]).z) : 0;
      const old = this.views.get(p.id);
      if (old && Math.abs(old.span - span) < 1e-6) continue;
      const view = new PartView(p.spec, p.id, span); // legs are bent to fit, so plugging in needs a new model
      view.group.position.set(p.x, 0, p.z);
      view.group.rotation.y = -p.rot * TURN;
      if (old) { view.group.position.copy(old.group.position); view.group.rotation.copy(old.group.rotation); old.dispose(); }
      scene.add(view.group);
      this.views.set(p.id, view);
    }
    for (const [id, lead] of this.leads) if (!this.bench.wires.some((w) => w.id === id)) { lead.dispose(); this.leads.delete(id); }
    for (const w of this.bench.wires) {
      const lead = this.leads.get(w.id);
      if (lead) lead.recolour(w.colour);
      else {
        const thick = this.floor.garage && this.bench.thick(w) ? 2.3 : 1, a = this.terminalAt(w.a), b = this.terminalAt(w.b), ends: Lead['ends'] = [endFor(w.a, this.bench.isAir(w.a)), endFor(w.b, this.bench.isAir(w.b))];
        this.leads.set(w.id, this.floor.open && inTrunking(a, b) ? new DuctView(scene, w.colour, a, b, (Number(w.id.replace(/\D/g, '')) || 0) % 5, ends, thick) : new LeadView(scene, w.colour, a, b, this.bowFor(w.id), ends, thick));
      }
    }
    const plc = this.plc; if (plc) this.ladder.follow(plc.program ?? []);
    this.hud.tools(this.tool, this.colour, this.bench.canUndo, this.bench.canRedo);
  }
  private bowFor(id: string) { const n = Number(id.replace(/\D/g, '')) || 0; return ((n % 3) - 1) * 0.35 + 0.12; }

  private terminalAt(id: string, out = new THREE.Vector3()) {
    if (isHole(id)) { const h = holeAt(id); return out.set(h.x, BOARD.top, h.z); }
    const view = this.views.get(partOf(id));
    const i = view?.terminals.findIndex((t) => t.id === id) ?? -1;
    return view && i >= 0 ? view.terminalWorld(i, out) : out.set(0, 0, 0);
  }

  // ---- speech and timing ----

  private say(text: string) { this.hud.say(text); this.sound.mumble(text, this.professor.voice); this.professor.speak(Math.min(2.6, text.length / 28)); }
  /** Feedback that is not worth fetching the professor for: his words if he is here, otherwise a slip of paper. */
  private tell(text: string, foot = '') { if (this.professor.here && !foot) this.say(text); else this.hud.say(text, 'note', foot); }

  /** Calls the professor in, then does something once he is standing there. */
  private summon(then: () => void, who?: string) {
    if (who || this.professor === this.bosses.jette) this.setBoss(who ?? rankOf(this.job.id).id);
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
    if (this.locked || this.lesson || this.demo) return;
    if (this.job.hints === 'three') { this.threeHints(); return; }
    if (this.solutionSeen) { this.showSolution(); return; }
    const { nudge, look } = helpFor(this.bench, this.job.goal, { plan: this.job.start, faults: this.faults, task: this.undone[0], waiting: this.waiting });
    this.sound.tick();
    if (this.job.hints === 'nudge') { this.tell(nudge, 'This is the exam, so that is all I may say. If nothing helps, Solve it for me does the rest.'); return; }
    // Same bench, same hint: a second click means they want more than a nudge.
    if (nudge === this.lastHint) {
      this.hud.warn(look, this.faults.length
        ? 'Or see the solution: it names the fault and shows the measurement that proves it. The diagnosis star goes to whoever finds it, so this time it would be mine.'
        : 'Or see the solution: the whole job, step by step. You will not be able to unsee it, and working it out yourself is most of the fun.');
      return;
    }
    this.lastHint = nudge;
    this.job.pages.fail?.forEach((p) => this.learn(p));
    this.tell(nudge, 'Still stuck? Ask for a hint again.');
  }
  /** The last rank: three hints for each problem, one at a time, and that is all. */
  private threeHints(more = false) {
    const { waiting, job, bench, faults } = this, f = faults.find((x) => present(bench, job.start, x)), three: Three | undefined = waiting ? waitingHints(waiting.what, waiting.from) : f && LEAD_HINTS[f.fault.id];
    this.sound.tick();
    // The trouble of the ticket is mended. What is left is the player's own doing, and saying so is free.
    if (!three) { this.tell(helpFor(bench, job.goal, { plan: job.start, faults, task: this.undone[0] }).nudge); return; }
    job.pages.fail?.forEach((p) => this.learn(p));
    const problem = waiting ? waiting.what : `${f!.fault.id} ${f!.tag} ${f!.pole ?? ''}`;
    this.hud.showHints({ title: job.title, ...this.hintBook[more ? 'next' : 'open'](problem, three) }, () => this.threeHints(true));
  }
  private showSolution() {
    const { solution, title, start, drawing } = this.job;
    this.solutionSeen = true;
    if (solution) { this.hud.showSolution({ ...solution, title: `One way to do it: ${title}` }); return; }
    this.attempt.sawAnswer();
    this.hud.showSolution({ title: 'What is wrong with it', diagram: drawing!, steps: this.faults.flatMap((f) => [`${f.what}.`, f.fault.fix(f.name, !!start.board)]), why: `The proof: ${this.faults.map((f) => proofText(start, f)).join(' ')}` });
  }

  // ---- solve it for me ----

  private askSolve() {
    if (this.locked || this.lesson || this.demo || !this.started) return;
    if (this.job.hints === 'three') { this.tell('In this rank nobody solves it for you. The Hint button has three hints for every problem.'); return; }
    if (this.held()) return;
    this.hud.askSolve(this.faults.length ? 'It also shows what is broken here, so the diagnosis star of this round goes to me.' : '');
  }
  /** Nobody can mend here what is missing from somewhere else. */
  private held() {
    const { waiting } = this;
    if (waiting) this.tell(waiting.what === 'air' ? `There is no air here, and it comes from the ticket “${waiting.from}”. Have that one solved first.` : `One phase never gets here, and the power comes through the ticket “${waiting.from}”. Have that one solved first.`);
    return !!waiting;
  }
  /** A fresh bench with the same job and the same faults, and hands that know what to do. The player's own bench waits. */
  private solveForMe() {
    if (this.locked || this.lesson || this.demo || !this.started || this.held()) return;
    const { colour, faults } = this;
    if (faults.length) this.attempt.sawAnswer();
    this.keepJob();
    this.setUpBench(faults);
    this.attempt.watched = true;
    this.watchSteps(stepsFor(this.job, this.faults), colour);
  }
  private show: { title: string; words: string } | null = null;
  /** show: this is not the job being solved, but something else worth seeing. */
  private watchSteps(steps: Step[], colour: WireColour, show: { title: string; words: string } | null = null) {
    this.show = show;
    this.oldColour = colour;
    this.showTasks();
    this.professor.go();
    this.stage.zoom = 0;
    this.stage.renderer.domElement.classList.add('titled');
    this.demo = new Demo(steps, this.onBench, (s) => this.perform(s.act), () => this.showDemo());
  }
  private oldColour: WireColour = 'red';
  private showDemo() {
    const { demo } = this;
    if (!demo) return;
    if (!demo.done) { this.hud.watch({ title: this.show?.title ?? this.job.title, step: demo.index + 1, steps: demo.steps.length, words: demo.step!.words, paused: demo.paused }); return; }
    if (this.tour.length || this.touring) { this.tourStop(); return; }
    if (this.show) { this.hud.watch({ ...this.show, step: demo.steps.length, steps: demo.steps.length, paused: false, end: 'seen' }); return; }
    const why = this.job.solution?.why ?? 'Measure first, replace second. The measurement is what makes it a repair and not a guess.';
    this.hud.watch({ title: this.job.title, step: demo.steps.length, steps: demo.steps.length, words: why, paused: false, end: true });
  }
  private pauseDemo() { if (!this.demo || this.demo.done) return; this.demo.paused = !this.demo.paused; this.showDemo(); }
  private endDemo() {
    if (!this.demo) return;
    this.demo = null; this.setColour(this.oldColour); this.hud.watch(null);
    this.stage.renderer.domElement.classList.remove('titled');
  }
  /** Back to the player's own bench, exactly as it was. */
  private stopDemo() {
    if (!this.demo) return;
    this.tour = []; this.touring = false; const back = this.stash; this.stash = null; if (back) back(); else this.startJob(this.job.id); }
  // ---- test page ----

  private showChecks() {
    const good = this.checks.filter((c) => c.ok).length;
    this.hud.showChecks(RANKS.map((r) => ({ id: r.id, heading: r.heading, minutes: WATCHING[r.id], rows: r.jobs.map((j) => ({ id: j.id, title: `${ORDER.indexOf(j.id) + 1}. ${j.title}` })) })), ORDER.includes(this.job.id) ? this.job.id : ORDER[0], TRICKS, this.checks,
      this.checking ? 'Checking.' : this.checks.length ? `${good} of ${this.checks.length} fine.` : 'Solves every job with every kind of fault out of sight, then looks at saving, sound, pictures and speed. Takes a few seconds.');
  }
  private enterTest() {
    if (this.trial) return;
    if (this.lesson) this.leaveLesson(); else this.stopDemo();
    const { progress, decor, picture, shift, desks, seen } = this, bench = this.snapshot();
    this.desks = []; this.seen = new Set();
    this.trial = { back: () => { Object.assign(this, { progress, decor, picture, shift, desks, seen }); this.stash = null; bench(); this.showPages(); this.useGoods(); } };
    // Everything is open here, but nothing is earned: that has its own button.
    this.progress = { ...progress, opened: [...ORDER] };
    this.hud.testMode(true);
  }
  private leaveTest() {
    if (!this.trial) return;
    this.endLesson(); this.tour = []; this.touring = false; this.endDemo();
    const { back } = this.trial;
    this.trial = null; back();
    this.hud.testMode(false);
    this.tell('Test mode is over. This is your own bench again.');
  }
  private trick(id: string) {
    const all = (stars: boolean) => Object.fromEntries(ORDER.map((j) => [j, { stars: [stars, stars, stars] as Stars, plays: 1 }]));
    switch (id) {
      case 'stretch': this.mood.startStretch(); break;
      case 'pet': this.dropEverything(); this.setTool('hands'); this.petOffer = 1; this.pet(); break;
      case 'feed': this.takeTreat(); this.giveTreat(); break;
      case 'boss': this.summon(() => this.say(this.job.lines.intro)); break;
      case 'party': this.cheer(0); break;
      case 'tutorial': this.showLessons(); break;
      case 'burn': {
        const { colour } = this;
        this.startJob(ORDER[0]); this.hud.close('ticket-box'); this.stash = null;
        this.watchSteps(burnSteps(), colour, { title: 'An LED without a resistor', words: 'Nothing held the current back, so the LED took far more than its 30 mA. That is what the resistor is for.' }); break;
      }
      case 'promotion': {
        const last = rankOf(this.job.id).jobs.at(-1)!;
        this.hud.showResult(last.title, [], [], { stars: [true, true, true], why: ['Your report holds up.', 'Everything you touched still works.', 'Power off before every change.'], learned: last.learned, promotion: rankOf(last.id).promotion, xp: { gained: 0, total: experience(this.progress) }, redo: () => this.startJob(last.id) }); break;
      }
      case 'tools': this.progress = { ...this.progress, owned: GOODS.map((g) => g.id), using: GOODS.filter((g) => g.kind !== 'gloves').map((g) => g.id) }; this.useGoods(); this.tell('Clamp, thermal camera and oscilloscope are on the bench now. Keys 4, T and O.'); break;
      case 'jette': this.jettePaid(65, 'It runs again. That makes 65 €, please.'); break;
      case 'money': this.progress = { ...this.progress, money: this.progress.money + 500 }; this.useGoods(); this.sound.coins(); this.showShop(); break;
      case 'ending': this.progress = { ...this.progress, jobs: all(true) }; this.ending(); break;
      case 'night': this.progress = { ...this.progress, jobs: all(true) }; this.startJob('night'); break;
      case 'decor': this.progress = { ...this.progress, jobs: all(true) }; this.useGoods(); this.showDecor(); break;
      case 'fresh': this.progress = { ...freshProgress(), lessons: this.progress.lessons }; this.showPages(); this.useGoods(); this.startJob(ORDER[0]); break;
    }
  }
  private checking = false;
  private async checkAll() {
    if (this.checking) return;
    this.checking = true; this.checks = []; this.showChecks();
    const add = (name: string, ok: boolean, note: string) => { const c = { name, ok, note }; this.checks.push(c); this.hud.addCheck(c); }, breathe = () => new Promise((r) => setTimeout(r));
    for (const c of jobChecks()) { if (c) add(c.name, c.ok, c.note); await breathe(); }
    try { const k = 'mechatronics.check'; localStorage.setItem(k, 'yes'); const ok = localStorage.getItem(k) === 'yes'; localStorage.removeItem(k); add('Saving progress', ok, ok ? 'this browser keeps it' : 'this browser forgets it'); } catch { add('Saving progress', false, 'this browser does not allow it. Save to a file instead.'); }
    const back = importSave(exportSave(this.progress, 'notes', this.decor));
    add('Progress file', !!back && JSON.stringify(back.progress) === JSON.stringify(this.progress), back ? 'written and read back' : 'cannot be read back');
    add('Sound', this.sound.ready, this.sound.ready ? 'switched on and running' : 'the browser has not started it yet. Click somewhere and try again.');
    const lost = ORDER.flatMap((id) => { const job = jobFor(id); return [job, ...(job.tickets ?? []).map((t) => t.job)].flatMap(({ pages }) => [pages.start, pages.done, pages.fail]).flatMap((p) => p ?? []); }).filter((p) => !page(p));
    add('Notebook pages', !lost.length, lost.length ? `missing: ${lost.join(', ')}` : `${PAGES.length} pages, all there`);
    const spot = document.createElement('canvas'); spot.width = spot.height = 8;
    const picture = await shrink(await new Promise<Blob>((r) => spot.toBlob((b) => r(b!))));
    add('Picture for the wall', !!picture && !!(await toImage(picture)), picture ? 'can be read, made smaller and hung' : 'this browser cannot read pictures');
    await new Promise((r) => setTimeout(r, 1300)); // the checks themselves are heavy work, so let the picture settle first
    add('Drawing speed', this.speed < 5 || this.speed >= 40, this.speed >= 5 ? `${this.speed} frames a second` : 'not measured, the page is in the background');
    add('Errors since the start', this.errors.length === 0, this.errors.length ? this.errors[0] : 'none');
    this.checking = false;
    const bad = this.checks.filter((c) => !c.ok).length;
    this.hud.checkState(bad ? `${bad} of ${this.checks.length} need a look. They are marked with a cross.` : `All ${this.checks.length} fine.`);
    this.sound[bad ? 'fail' : 'stamp']();
  }
  private errors: string[] = [];
  private speed = 0;

  private touring = false;
  /** Solves these jobs one after the other, for watching. A shift is solved as a shift: every ticket, in an order that works. */
  private startTour(jobs: string[]) { this.enterTest(); this.endDemo(); this.checks = []; this.touring = false; this.tour = [...jobs]; this.nextOnTour(); }
  private nextOnTour() {
    let at = this.touring && this.shift ? this.shift.dearest() : null;
    if (at === null) {
      const id = this.tour.shift();
      if (!id) { this.touring = false; this.startJob(ORDER[0]); this.hud.close('ticket-box'); this.showChecks(); return; }
      this.startJob(id); this.touring = true; at = this.shift?.dearest() ?? null;
    }
    if (at !== null) { this.hud.close('board-box'); this.endDemo(); this.stash = null; this.goTo(at); }
    this.hud.close('ticket-box');
    this.solveForMe(); this.stash = null;
  }
  /** One job of the tour is over: note how it went, and on to the next. */
  private tourStop() {
    const ok = this.works && this.celebrated && !this.bench.parts.some((p) => p.failed), { demo } = this;
    const { shift, tour, job } = this; shift?.file(shift.at, [], []);
    const machines = shift?.tickets.filter((t) => !t.filed).length ?? 0, more = [machines && `${machines} more in this shift`, tour.length && `${tour.length} more ${tour.length === 1 ? 'job' : 'jobs'} to go`].filter(Boolean).join(', ');
    this.checks.push({ name: `Watched: ${shift ? `${shift.job.title}, ` : ''}${job.title}`, ok, note: ok ? 'solved on the bench' : 'did not end well' });
    this.hud.watch({ title: job.title, step: demo!.steps.length, steps: demo!.steps.length, words: `${ok ? 'Solved.' : 'That did not work.'} ${more ? `${more}.` : 'That was the last one.'}`, paused: false });
    this.after(2.5, () => { if (this.demo === demo) this.nextOnTour(); });
  }

  /** The bench stays as it is, finished, and the report is next. No stars and no pay for that. */
  private keepDemo() { if (!this.demo?.done) return; this.stash = null; this.endDemo(); this.shift?.finish(this.shift.at); if (this.report) this.openReport(this.benchCount); }

  /** One step, done by hand. Everything goes through the same code as the player's own clicks. */
  private *perform(act: Act): Generator<Cue> {
    const { tags } = this, V = THREE.Vector3, none: Hover = { kind: 'none' };
    const go = (to: () => THREE.Vector3, hover: Hover = none, seconds = 0.75): Cue => {
      const { floor } = this; if (!floor.open) return { to, hover, seconds };
      // In the factory you have to walk there first.
      const kit = hover.kind === 'bin' || hover.kind === 'meter', far = hover.kind === 'spot' && hover.spot !== 'motor' && !floor.garage, want = kit ? (floor.far ? 'panel' : floor.place) : far ? 'drive' : floor.placeOf(to().x, 'any');
      if (want === floor.place) return { to, hover, seconds };
      floor.go(want); return { to, hover, seconds: seconds + 0.9 };
    };
    const partAt = (id: string, y = 0.6) => () => this.views.get(id)!.group.position.clone().setY(y), end = (e: string) => terminalOf(tags, e);
    const onTerminal = (t: string, seconds = 0.8) => go(() => this.terminalAt(t), { kind: 'terminal', id: t }, seconds);
    const middle = (id: string) => () => { const { points } = this.leads.get(id)!; return points[points.length >> 1].clone(); };
    const same = (x: PartSpec, y: PartSpec) => JSON.stringify(x) === JSON.stringify(y);
    const reach = function* (this: Game, spec: PartSpec): Generator<Cue> {
      const index = this.room.bins.findIndex((b) => same(b.spec, spec));
      yield go(() => this.floor.drawer(index, 0.8), { kind: 'bin', index }, 0.8); yield 0.15;
      this.takeFromBin(index);
    }.bind(this);
    const power = function* (this: Game, on: boolean): Generator<Cue> {
      const id = this.bench.parts.find(isMain)?.id;
      if (!id || this.bench.part(id)!.closed === on) return;
      yield go(partAt(id, 1.1), { kind: 'part', id }, 0.7);
      this.flip(id);
      yield { until: () => this.bench.part(id)!.closed === on && !this.locked, limit: 4 };
      if (!on) yield { until: () => this.bench.parts.every((p) => Math.abs(p.run?.omega ?? 0) < 0.5 && !(p.go?.kind === 'engine' && p.go.rpm > 5)), limit: 12 }; // never reach into something that still turns
    }.bind(this);
    const probes = function* (this: Game, mode: MeterMode, red: string, black: string): Generator<Cue> {
      if (this.bench.meter.mode !== mode) { yield go(() => this.meter.dialSpot(mode), { kind: 'meter' }); this.bench.meter.mode = mode; this.lcdClock = 0; this.sound.dial(); yield 0.4; }
      for (const [c, t] of [['red', end(red)], ['black', end(black)]] as const) { this.setTool(c); yield onTerminal(t); this.touchProbe(c, t); yield 0.25; }
      this.setTool('hands');
    }.bind(this);

    if ('wire' in act) {
      const [a, b] = act.wire.map(end), hot = act.wire.some((e) => /\.\+$|24V$|^[TB]\+/.test(e)), cold = act.wire.some((e) => /\.-$|0V$|^[TB]-/.test(e));
      this.setColour(('colour' in act && act.colour) || (cold ? 'black' : hot ? 'red' : 'yellow'));
      yield onTerminal(a); this.startWire(a); yield 0.1;
      yield onTerminal(b, 1); this.finishWire(b);
      if (act.tag) tags[act.tag] = this.bench.wires.at(-1)!.id;
    } else if ('swap' in act) {
      yield* reach(act.part); yield go(partAt(tags[act.swap]), { kind: 'onto', id: tags[act.swap] }, 0.9); yield 0.15;
      this.putDown(); tags[act.swap] = this.bench.parts.at(-1)!.id;
    } else if ('part' in act) {
      const seat = act.at && seatFrom([`bb.${act.at[0]}`, `bb.${act.at[1]}`]);
      yield* reach(act.part);
      const r = FOOTPRINT[act.part.kind], clear = ([x, z]: number[]) => this.bench.parts.every((p) => Math.hypot(p.x - x, p.z - z) > FOOTPRINT[p.spec.kind] + r + 0.15);
      const [x, z] = seat ? [seat.x, seat.z] : [[2.6, 2.4], [1.7, 0], [-1.4, -1.3], [0.4, -1.6], [-0.2, 1], [0.4, 3], [1.3, 1.4]].find(clear) ?? [0, 0];
      if (seat && this.carry) this.carry.rot = seat.rot;
      yield go(() => new V(x, 0.35, z), none, 0.95); yield 0.2;
      this.putDown(); tags[act.tag] = this.bench.parts.at(-1)!.id;
    } else if ('fit' in act) {
      const id = tags[act.fit], view = this.views.get(id)!, engine = isEngine(view), spot = `${act.spare.kind}${act.cyl}` as Spot;
      yield* reach(act.spare); yield go(engine ? () => view.spotAt(act.spare.kind === 'gasket' ? 'plug2' : spot) : partAt(id), { kind: 'onto', id, ...(engine && act.cyl ? { cyl: act.cyl } : {}) }, 0.9); yield 0.15; this.putDown();
    } else if ('gates' in act) {
      const id = tags[act.gates];
      for (const [i, on] of act.on.entries()) if (this.bench.part(id)!.gates![i] !== on) { yield go(() => this.views.get(id)!.gateAt(i), { kind: 'gate', id, gate: i }, 0.45); this.bench.setGate(id, i, on); this.sound.relay(on); yield 0.2; }
    } else if ('remove' in act) {
      const id = tags[act.remove], lead = this.leads.has(id);
      yield go(lead ? middle(id) : partAt(id), { kind: lead ? 'wire' : 'part', id }, 0.8); yield 0.2; this.rightDown();
    } else if ('knob' in act) {
      const id = tags[act.knob], v = this.views.get(id)!;
      yield go(() => v.handleAt(), { kind: 'knob', id });
      for (let n = 0; n < 60 && Math.abs(this.bench.part(id)!.set! - act.to) > 0.001; n++) { this.turnKnob(id, Math.sign(act.to - this.bench.part(id)!.set!)); yield 0.13; }
    } else if ('load' in act) {
      yield go(partAt(tags[act.load], 0.9), { kind: 'part', id: tags[act.load] });
      this.toggleProgram(true); yield 0.9;
      for (let n = 1; n <= act.program.length; n++) { this.ladder.preview(act.program.slice(0, n)); this.sound.tick(); yield 1.4; }
      this.loadProgram(act.program); yield 2.2;
      this.ladder.close();
    } else if ('task' in act) {
      if (act.red) yield* probes(this.job.tasks!.find((t) => t.id === act.task)!.mode as MeterMode, act.red, act.black!);
      yield* power(true);
      yield { until: () => this.readings.has(act.task), limit: 15 }; yield 1.2;
    } else if ('probe' in act) { yield* probes(act.probe, act.red, act.black); yield 1.6; }
    else if ('lift' in act) { for (const c of ['red', 'black'] as const) { this.bench.placeProbe(c, null); this.sound.unclip(); yield 0.25; } }
    else if ('power' in act) yield* power(act.power);
    else if ('lock' in act) {
      const id = this.bench.parts.find((p) => p.spec.kind === 'isolator')!.id;
      if (!!this.bench.part(id)!.locked !== act.lock) { yield go(() => this.views.get(id)!.lockAt(), { kind: 'lock', id }); this.toggleLock(id); yield 0.6; }
    } else if ('push' in act) { const id = tags[act.push]; yield go(partAt(id, 1.1), { kind: 'part', id }); this.bench.tamperPart(id, { pressed: act.in, closed: act.in }); this.sound.relay(act.in); yield 1.2; }
    else if ('can' in act) {
      const id = tags[act.can], v = this.views.get(id)!;
      if (this.bench.part(id)!.near) return;
      yield go(() => v.handleAt(), { kind: 'can', id }); this.bench.tamperPart(id, { near: true }); this.sound.drop(); yield 0.4;
    } else if ('tension' in act) {
      const id = tags[act.tension];
      yield go(() => this.views.get(id)!.spotAt('screw'), { kind: 'spot', id, spot: 'screw' });
      for (let n = 0; n < 6 && this.bench.part(id)!.fit!.tension !== act.to; n++) { this.tryByHand(id, 'screw', Math.sign(act.to - this.bench.part(id)!.fit!.tension!)); yield 0.6; }
    } else if ('jam' in act) { const id = tags[act.jam]; yield go(() => this.views.get(id)!.spotAt('jam'), { kind: 'spot', id, spot: 'jam' }); yield 0.3; this.tryByHand(id, 'jam', 1); }
    else if ('look' in act && act.cyl && !!this.bench.part(tags[act.look]) && isEngine(this.bench.part(tags[act.look])!)) { const id = tags[act.look], spot = `plug${act.cyl}` as Spot; yield go(() => this.views.get(id)!.spotAt(spot), { kind: 'spot', id, spot }); yield 1; }
    else if ('look' in act) { const id = tags[act.look], machine = this.machineOf(id); yield go(this.leads.has(id) ? middle(id) : machine ? () => this.views.get(id)!.spotAt('bearing') : partAt(id, 0.9), machine && this.floor.open ? { kind: 'spot', id, spot: 'bearing' } : none); yield 1; }
    else if ('test' in act) { this.testRun(); yield { until: () => this.testing === null, limit: 90 }; yield { until: () => this.celebrated, limit: 6 }; }
    if (this.demo?.last) yield { until: () => this.celebrated || this.brokeSinceFlip, limit: 16 };
    if (this.brokeSinceFlip) yield 4;
  }

  private after(seconds: number, run: () => void) { this.timers.push({ at: this.time + seconds, run }); }

  // ---- input ----

  private listen(canvas: HTMLCanvasElement) {
    addEventListener('resize', () => { this.shiftView(); this.stage.resize(); });
    addEventListener('pointermove', (e) => {
      this.px = { x: e.clientX, y: e.clientY };
      this.covered = this.ladder.isOpen && e.target instanceof Element && this.hud.ladderBox.contains(e.target);
      this.pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
      const press = this.press;
      if (press && !press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) > DRAG) {
        press.moved = true;
        if (press.part) this.pickUp(press.part);
      }
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.started || this.demo) return;
      this.pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
      this.px = { x: e.clientX, y: e.clientY };
      this.look();
      if (e.button === 0) { this.press = { x: e.clientX, y: e.clientY, moved: false, part: null }; this.leftDown(); }
      if (e.button === 2) this.rightDown();
    });
    addEventListener('pointerup', (e) => { if (e.button === 0) { this.look(); this.leftUp(); this.press = null; } });
    addEventListener('contextmenu', (e) => { if (!(e.target instanceof HTMLTextAreaElement)) e.preventDefault(); });
    addEventListener('blur', () => { this.letGo(); this.press = null; });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (!this.started || this.locked) return;
      if (this.carry) { // what is in the hand turns, a step for every notch
        this.turned += e.deltaMode ? e.deltaY * 40 : e.deltaY;
        if (Math.abs(this.turned) >= 50) { this.rotate(Math.sign(this.turned)); this.turned = 0; }
        return;
      }
      if (this.floor.far) { if (e.deltaY < 0 && this.hover.kind === 'place') this.visit(this.hover.place); return; }
      const was = this.stage.zoom;
      this.stage.zoom = Math.max(0, Math.min(1, was - e.deltaY * 0.0014));
      if (this.stage.zoom > was) this.aimCamera(this.onBench, was === 0 ? 1 : 0.35);
    }, { passive: false });
    // While a colour is being chosen, the wheel and the next click belong to that, wherever the pointer is.
    addEventListener('wheel', (e) => { if (!this.picking) return; e.stopPropagation(); e.preventDefault(); if (this.picking.scroll(e.deltaMode ? e.deltaY * 40 : e.deltaY)) this.showPick(); }, { passive: false, capture: true });
    let taken = false;
    addEventListener('pointerdown', (e) => {
      if (!(taken = this.picking !== null)) return;
      e.stopPropagation();
      const chip = (e.target as HTMLElement).dataset?.colour as WireColour | undefined;
      this.pickColour(e.button === 0 ? chip ?? this.picking!.colour : null);
    }, true);
    addEventListener('click', (e) => { if (taken) { taken = false; e.stopPropagation(); e.preventDefault(); } }, true);
    addEventListener('keydown', (e) => this.key(e));
  }

  private aimCamera(at: THREE.Vector3, share = 1) {
    const goal = this.floor.open ? at.clone() : new THREE.Vector3(Math.max(-6.5, Math.min(7, at.x)), 0.3, Math.max(-3.4, Math.min(2.6, at.z)));
    this.stage.focus.lerp(goal, share);
  }

  /** How far the wheel has gone since the last step. A touchpad sends crumbs. */
  private turned = 0;
  private key(e: KeyboardEvent) {
    const at = e.target;
    if (e.key === 'Escape' && !e.repeat && this.started && !this.hud.modalOpen) { this.letBe(); return; } // whatever has the focus
    if (e.repeat || e.altKey || at instanceof HTMLTextAreaElement || at instanceof HTMLSelectElement || (at instanceof HTMLInputElement && !['radio', 'checkbox', 'range'].includes(at.type))) return;
    if (!this.started || this.hud.modalOpen) return; // pages are for the mouse, and the browser closes them on Esc
    const k = keyOf(e);
    if (e.ctrlKey || e.metaKey) {
      if (k === 'z' && !this.demo) { e.preventDefault(); this.undo(e.shiftKey); }
      if (k === 'y' && !this.demo) { e.preventDefault(); this.undo(true); }
      return;
    }
    if (this.demo) return; // only watching
    const act = actionFor(this.hud.keys, k);
    if (this.picking) { if (act === 'colour') { this.picking.step(1); this.showPick(); } return; }
    if (act && this.act(act, e.shiftKey)) e.preventDefault();
  }
  /** Esc: lets go of whatever is going on, one thing at a time. */
  private letBe() {
    const { hud, demo, lesson } = this;
    switch (wayBack({
      menu: hud.menuOpen, test: !!this.testing && !demo, demo: !!demo, colour: !!this.picking, hand: !!(this.wiring || this.carry || this.treat), tool: this.tool !== 'hands',
      program: this.ladder.isOpen, closer: this.stage.zoom > 0.02 && !this.flipping, place: this.floor.open && !this.floor.far, scope: this.scopeOn, thermal: this.thermalOn, speech: hud.speaking, lesson: !!lesson && (!lesson.intro || !dueLesson(this.progress)), trial: !!this.trial,
    })) {
      case 'menu': hud.menu(false); break;
      case 'test': this.testRun(); break;
      case 'demo': this.stopDemo(); break;
      case 'colour': this.pickColour(null); break;
      case 'hand': this.dropEverything(); break;
      case 'tool': this.setTool('hands'); break;
      case 'program': this.ladder.close(); break;
      case 'closer': case 'place': this.stepBack(); break;
      case 'scope': this.toggleScope(); break;
      case 'thermal': this.toggleThermal(); break;
      case 'speech': hud.hush(); break;
      case 'lesson': this.leaveLesson(); break;
      case 'trial': this.leaveTest(); break;
      default: hud.menu(true);
    }
  }
  /** Does what the player has put on a key. Most of it is a button on the screen; the rest is here. */
  private act(id: string, back: boolean): boolean {
    switch (id) {
      case 'switch': this.flipMain(); return true;
      case 'turn': this.rotate(back ? -1 : 1); return true;
      case 'remove': this.rightDown(); return true;
      case 'dial': this.turnDial(back ? -1 : 1); return true;
      case 'look': this.lookAtMeter(); return true;
      case 'zoom': this.stepBack(); return true;
    }
    return this.hud.press(id);
  }

  private flipMain() {
    const { hover } = this, over = hover.kind === 'part' ? this.bench.part(hover.id) : undefined;
    const main = over && isMain(over) ? over : this.bench.parts.find(isMain);
    if (this.locked || this.wiring || this.carry) return;
    if (this.floor.open && main && this.floor.place !== this.floor.placeOf(main.x, main.spec.kind)) { this.visit(this.floor.placeOf(main.x, main.spec.kind)); return; }
    if (main) this.flip(main.id); else this.note('There is no switch on the bench.');
  }
  private turnDial(by: number) {
    const modes = Object.keys(MODE_NAMES) as (keyof typeof MODE_NAMES)[], { meter } = this.bench;
    if (this.locked) return;
    meter.mode = modes[(modes.indexOf(meter.mode) + by + modes.length) % modes.length];
    this.lcdClock = 0; this.sound.dial(); this.note(`Meter: ${MODE_NAMES[meter.mode]}`);
  }

  private setTool(tool: Tool) {
    if (this.wiring || this.carry || this.treat) this.dropEverything();
    if ((tool === 'red' || tool === 'black') && this.bench.meter[tool]) this.bench.placeProbe(tool, null);
    if (tool !== this.tool && this.started) this.sound.pick();
    this.tool = tool;
    this.hud.tools(tool, this.colour, this.bench.canUndo, this.bench.canRedo);
  }

  private setColour(c: WireColour) {
    this.colour = c;
    this.wiring?.lead.recolour(c);
    this.hud.tools(this.tool, this.colour, this.bench.canUndo, this.bench.canRedo);
  }
  /** Without a colour it opens the choice; with one it takes that, and with null it leaves everything as it was. */
  private pickColour(take?: WireColour | null) {
    const { picking } = this;
    if (take === undefined) {
      if (picking || this.locked || this.carry || this.treat) return;
      const wire = this.hover.kind === 'wire' && !this.wiring ? this.bench.wires.find((w) => w.id === (this.hover as { id: string }).id) : undefined;
      if (wire && this.bench.isAir(wire.a)) { this.note('Air hoses only come in blue.'); return; }
      if (this.wiring && this.bench.isAir(this.wiring.from)) return;
      this.picking = new ColourPick(wire?.colour ?? this.colour, wire?.id ?? null);
      this.pickAt = { ...this.px };
      this.showPick();
      return;
    }
    if (!picking) return;
    this.picking = null; this.hud.colours(null);
    const colour = take ?? picking.was;
    if (picking.wire) { if (take && take !== picking.was) this.bench.recolourWire(picking.wire, take); this.leads.get(picking.wire)?.recolour(colour); this.sync(); } else this.setColour(colour);
    if (take) this.sound.pick(); else this.sound.unclip();
  }
  private pickAt = { x: 0, y: 0 };
  private showPick() {
    const { colour, wire } = this.picking!;
    if (wire) this.leads.get(wire)?.recolour(colour); else this.setColour(colour);
    this.hud.colours(colour, this.pickAt.x, this.pickAt.y - 34, wire ? 'This lead' : 'New leads');
    this.sound.tick();
  }

  private rotate(by: number) {
    if (this.carry) { this.carry.rot += by; this.sound.tick(); return; }
    const id = this.hover.kind === 'part' ? this.hover.id : this.hover.kind === 'terminal' ? partOf(this.hover.id) : null;
    const p = id ? this.bench.part(id) : null;
    if (!p || this.bolted(p.id)) return;
    if (p.holes) {
      // On the board it turns end for end in its own two holes. To turn it a quarter, lift it first.
      this.bench.movePart(p.id, p.x, p.z, (p.rot + 4) % 8, [p.holes[1], p.holes[0]]);
      this.handled();
      this.sync();
    } else this.bench.movePart(p.id, p.x, p.z, p.rot + by);
    this.views.get(p.id)!.bounce(0.6);
    this.sound.tick();
    this.sync();
  }

  private undo(redo: boolean) {
    if (this.locked || !(redo ? this.bench.canRedo : this.bench.canUndo) || !this.mayTouch()) return;
    this.dropEverything();
    if (redo ? this.bench.redo() : this.bench.undo()) { this.powerOff(); this.sound.unclip(); this.sync(); }
  }

  private leftDown() {
    if (this.locked) return;
    const h = this.hover;
    if (h.kind !== 'cat') this.petting = null; // work first
    if (this.wiring) { if (h.kind === 'terminal') this.finishWire(h.id); return; }
    if (this.carry) { this.putDown(); return; }
    if (this.treat) { if (h.kind === 'cat') this.giveTreat(); else if (h.kind === 'treats') this.dropEverything(); return; }
    if (this.tool !== 'hands') {
      if (h.kind === 'terminal' && this.tool !== 'clamp' && this.tool !== 'gauge') { this.touchProbe(this.tool, h.id); return; }
      const working = ((this.tool === 'gauge' || this.tool === 'clamp') && ['knob', 'can'].includes(h.kind)) || ((this.tool === 'gauge' || this.tool === 'clamp') && h.kind === 'part' && this.bench.part(h.id)?.spec.kind === 'button') || (this.tool === 'clamp' || this.tool === 'gauge') && (h.kind === 'gate' || (h.kind === 'part' && this.bench.part(h.id)?.spec.kind === 'switch'));
      if (!working && h.kind !== 'meter' && h.kind !== 'ticket' && h.kind !== 'notes' && h.kind !== 'professor' && h.kind !== 'probe') return;
    }
    switch (h.kind) {
      case 'terminal': this.startWire(h.id); break;
      case 'part': { this.press!.part = h.id; const s = this.bench.part(h.id)!.spec; if (s.kind === 'contactor' && this.floor.open) this.push(h.id); if (s.kind === 'button' && !s.stays) { this.bench.press(h.id, true); this.sound.dial(); } break; }
      case 'lock': this.toggleLock(h.id); break;
      case 'place': this.visit(h.place); break;
      case 'knob': this.turnKnob(h.id, 1); break;
      case 'can': this.bench.tamperPart(h.id, { near: !this.bench.part(h.id)!.near }); this.sound.drop(); break;
      case 'spot': this.press!.part = h.id; this.press!.spot = h.spot; break;
      case 'gate': { const p = this.bench.part(h.id)!; this.bench.setGate(h.id, h.gate, !p.gates![h.gate]); this.sound.relay(!!this.bench.part(h.id)!.gates![h.gate]); break; }
      case 'bin': this.takeFromBin(h.index); break;
      case 'wire': if (this.bench.isAir(this.bench.wires.find((w) => w.id === h.id)!.a)) break; this.bench.recolourWire(h.id, this.colour); this.sound.tick(); this.sync(); break;
      case 'probe': this.setTool(h.colour); break;
      case 'ticket': this.sound.pick(); this.hud.open('ticket-box'); break;
      case 'notes': this.sound.pick(); this.hud.openNotes(); break;
      case 'professor': this.say(this.job.lines.idle[this.idleLine++ % this.job.lines.idle.length]); break;
      case 'meter': this.useMeter(); break;
      case 'cat': this.pet(); break;
      case 'treats': this.takeTreat(); break;
    }
  }

  /** Pushes a contactor in by hand, for the beeper. */
  private push(id: string) {
    if (mainOn(this.bench)) { this.note('Not with the power on: that starts the motor behind everybody\'s back.'); this.sound.unclip(); return; }
    this.bench.tamperPart(id, { pressed: true }); this.sound.dial();
  }
  /** Takes the finger off a push button. */
  private letGo() {
    const p = this.press?.part ? this.bench.part(this.press.part) : null;
    if (p?.spec.kind === 'contactor' && p.pressed) this.bench.tamperPart(p.id, { pressed: false });
    if (p?.spec.kind === 'button' && !p.spec.stays && p.pressed && !this.testing) { this.bench.press(p.id, false); this.sound.tick(); }
  }
  private leftUp() {
    this.letGo();
    const press = this.press;
    if (!press || this.locked) return;
    if (press.moved) {
      if (this.wiring && this.hover.kind === 'terminal') this.finishWire(this.hover.id);
      else if (this.carry) this.putDown();
    } else if (press.part) {
      if (press.spot) this.tryByHand(press.part, press.spot, 1);
      else this.use(press.part);
    }
  }

  /** A click on a part, without dragging it. */
  private use(id: string) {
    const p = this.bench.part(id);
    if (!p) return;
    const { spec } = p;
    if (isMain(p)) this.flip(id);
    else if (spec.kind === 'button') { if (spec.stays) { const on = !p.pressed; this.bench.press(id, on); this.sound.relay(on); } }
    else if (spec.kind === 'plc') this.toggleProgram(true);
    else if (spec.kind === 'contactor' && this.floor.open) return; // it is pushed while the button is down
    else if (this.tool === 'hands') this.pickUp(id);
  }
  private turnKnob(id: string, by: number) {
    const p = this.bench.part(id)!, k = KNOBS[p.spec.kind]!, now = p.set ?? 0, want = Math.round(Math.max(least(p.spec.kind), Math.min(k.max, now + by * k.step)) * 100) / 100;
    if (want === now) { this.note(by > 0 ? 'It is all the way up.' : 'It is all the way down.'); this.sound.unclip(); return; }
    this.bench.setKnob(id, want); this.sound.dial();
  }

  /** The lead a right-click on a terminal takes off: the newest one there. */
  private clipped(terminal: string) { return [...this.bench.wires].reverse().find((w) => w.a === terminal || w.b === terminal); }

  private rightDown() {
    if (this.locked) return;
    if (this.wiring || this.carry || this.treat) { this.dropEverything(); return; }
    const h = this.hover, push = h.kind === 'part' ? this.bench.part(h.id)! : null;
    // One mouse has one finger: a right-click keeps a button pushed, so that there is a hand left for the second one, or for the gauge.
    if (push?.spec.kind === 'button' && !push.spec.stays) { this.bench.press(push.id, !push.pressed); if (push.pressed) this.sound.tick(); else this.sound.dial(); return; }
    if (h.kind === 'probe' || (this.tool !== 'hands' && h.kind !== 'terminal')) {
      if (h.kind === 'probe') this.bench.placeProbe(h.colour, null);
      this.setTool('hands');
      return;
    }
    if (h.kind === 'terminal') {
      const probe = (['red', 'black'] as const).find((c) => this.bench.meter[c] === h.id);
      if (probe) { this.bench.placeProbe(probe, null); this.sound.unclip(); return; }
      const wire = this.clipped(h.id);
      if (wire && this.mayTouch([wire.a, wire.b], !this.bench.isAir(wire.a))) { this.powerOff(); this.bench.removeWire(wire.id); this.sound.unclip(); this.sync(); }
      return;
    }
    if (h.kind === 'wire') { const w = this.bench.wires.find((x) => x.id === h.id); if (!w || !this.mayTouch([w.a, w.b], !this.bench.isAir(w.a))) return; this.powerOff(); this.bench.removeWire(h.id); this.sound.unclip(); this.sync(); }
    if (h.kind === 'spot' && (h.spot === 'screw' || h.spot === 'cam')) { this.tryByHand(h.id, h.spot, -1); return; }
    if (h.kind === 'spot' && isEngine(this.bench.part(h.id)!)) { this.tryByHand(h.id, h.spot, 1); return; }
    if ((h.kind === 'part' || h.kind === 'spot') && this.machineOf(h.id)) { this.note(this.floor.open ? 'That one weighs more than you do. It stays.' : 'That belongs to the customer. It stays.'); this.sound.unclip(); return; }
    if (h.kind === 'knob') { this.turnKnob(h.id, -1); return; }
    if (h.kind === 'can' || h.kind === 'place') return;
    if (h.kind === 'lock') { this.toggleLock(h.id); return; }
    if (h.kind === 'part' && this.bolted(h.id)) { this.note(this.stays(this.bench.part(h.id)!.spec) ? 'That is screwed on for good.' : 'Its leads still hold it. Set a new one down on top, and it takes them over.'); this.sound.unclip(); return; }
    if (h.kind === 'part' && this.stays(this.bench.part(h.id)!.spec)) { this.note(this.floor.open ? 'That stays here. There is no spare for it in your bag.' : 'That stays here. There is no second one on the shelf.'); this.sound.unclip(); return; }
    if (h.kind === 'part') {
      this.fx.smoke(this.views.get(h.id)!.group.position.clone().setY(0.5), 4);
      if (this.wired(h.id)) this.powerOff();
      this.bench.removePart(h.id); this.sound.drop(); this.sync();
    }
  }

  // ---- machines ----

  /** A hand on a piece of a machine: fine with the power off, a lesson with it on. */
  private tryByHand(id: string, spot: Spot, by: number) {
    const p = this.bench.part(id);
    if (p && isEngine(p)) { this.onEngine(p, spot, by); return; }
    if (!p?.run || (p.spec.kind !== 'motor' && p.spec.kind !== 'motor3')) return;
    const data = MACHINES[p.spec.machine], view = this.views.get(id)!, at = view.spotAt(spot);
    if (p.failed && spot === 'motor') {
      if (!this.mayTouch()) return;
      this.powerOff();
      const next = this.bench.swapPart(id, p.spec)!;
      for (const f of this.faults) if (f.id === id) f.id = next;
      this.sound.ratchet(); this.sync(); this.views.get(next)!.bounce(0.7);
      this.tell('New motor, same machine. Find out what it was fighting before you switch on again.');
      return;
    }
    if (Math.abs(p.run.omega) > 2 || Math.abs(this.bench.state(id).amps) > 0.05) {
      this.sound.yelp(); this.right.react('flinch', 1.1); this.left.react('flinch', 0.7); this.stage.shake(0.12);
      this.fx.sparks(at, 5);
      this.powerOff();
      const first = !this.celebrated && this.report === null && this.attempt.edited(true);
      this.after(0.5, () => this.tell(first ? 'Fingers! Count them for me. Never reach into a machine with the power on: switch off, wait until it stands still, then feel.' : 'Again? It nearly had your glove. Switch off first.'));
      return;
    }
    if (!this.mayTouch([], false)) return;
    if (spot === 'jam') { this.bench.fit(id, { jam: false }); this.sound.ratchet(); this.sync(); this.tell('Out it comes: a bolt, wedged in tight. Somebody is missing that.'); return; }
    if (spot === 'screw') {
      const now = p.fit!.tension!, want = Math.max(0, Math.min(4, now + by));
      if (want === now) { this.note(by > 0 ? 'It will not go any tighter.' : 'It will not go any looser.'); this.sound.unclip(); return; }
      this.bench.fit(id, { tension: want }); this.sound.ratchet(); this.sync();
      this.note(feel(this.bench.part(id)!, 'belt')); return;
    }
    this.sound.tick();
    this.tell(feel(p, spot) || (data.hoist ? `${p.fit?.kg} kg on the hook. Set another load on the hoist to change it.` : 'It turns freely by hand.'));
  }
  /** A hand on an engine: coils come off and go on while it runs, everything else waits until it stands still. */
  private onEngine(p: BenchPart, spot: Spot, by: number) {
    const go = p.go!; if (go.kind !== 'engine') return;
    const n = cylinderOf(spot), turning = go.rpm > 5, cap = p.spec.kind === 'engine8' ? 'cap' : 'coil';
    if (spot === 'cam') {
      if (turning || mainOn(this.bench)) { this.note('Not while the ignition is on. That belt takes fingers.'); this.sound.unclip(); return; }
      this.turnKnob(p.id, by); this.sound.ratchet(); this.note(`The mark is ${teethText(this.bench.part(p.id)!.set ?? 0)} now.`); return;
    }
    if (spot.startsWith('coil')) {
      const off = p.off ?? [], was = off.includes(n);
      this.bench.tamperPart(p.id, { off: was ? off.filter((x) => x !== n) : [...off, n] }); if (was) this.sound.clipSnap(); else this.sound.unclip();
      this.note(`${cap === 'cap' ? 'Cap' : 'Coil'} ${n} is ${was ? 'back on' : 'off'}.${turning && !was ? ' Now listen, and watch the speed.' : ''}`); return;
    }
    if (spot.startsWith('injector')) { this.sound.tick(); this.tell(!turning ? 'You cannot hear an injector when the engine stands still.' : p.bad?.includes(`injector${n}`) ? `You put a screwdriver on injector ${n} and your ear on the handle. Nothing. Not a tick.` : `You put a screwdriver on injector ${n} and your ear on the handle. Tick, tick, tick. That one works.`); return; }
    if (turning) { this.note('It has to stand still for that. The plugs are hot, and they bite.'); this.sound.unclip(); return; }
    this.sound.ratchet(); this.tell(lookAtPlug(p, n));
  }
  /** The cylinder below a point on an engine. */
  private cylinderNear(id: string, at: THREE.Vector3): number {
    const p = this.bench.part(id)!, count = p.go?.kind === 'engine' ? p.go.fires.length : 4;
    const far = (n: number) => { const [x, z] = cylinderAt(p.spec.kind, n); return Math.hypot(at.x - p.x - x, count === 8 ? at.z - p.z - z : 0); };
    return Array.from({ length: count }, (_, i) => i + 1).sort((a, b) => far(a) - far(b))[0];
  }
  /** Whether a part may not be thrown away, because the job could not be finished without it. */
  private stays(spec: PartSpec) { return (FIXED.includes(spec.kind) || this.floor.garage) && (spec.kind === 'island' || !this.job.shelf.some((s) => JSON.stringify(s) === JSON.stringify(spec))); }
  /** Sets what is carried onto a part: a spare onto a machine, or a new part in the place of an old one. */
  private putOnto(id: string) {
    const { carry } = this, p = this.bench.part(id)!, { spec } = carry!;
    if (!this.mayTouch([], !isSpare(spec) && spec.kind !== 'valve')) return;
    if (spec.kind === 'reed') {
      this.powerOff();
      this.bench.tamperPart(id, { dead: undefined });
      this.attempt.builtIn(spec);
      this.dropEverything(); this.sync(); this.views.get(id)!.bounce(0.4); this.sound.ratchet();
      this.note(p.spec.kind === 'press' ? 'New position sensor fitted at the lower end.' : 'New position sensor fitted at the home end.');
      return;
    }
    if (isSpare(spec) && isEngine(p)) {
      this.powerOff();
      const cyl = (this.hover.kind === 'onto' && this.hover.cyl) || 0;
      this.bench.tamperPart(id, { bad: mend(p.bad ?? [], spec.kind as EngineSpare, cyl), ...(spec.kind === 'gasket' || spec.kind === 'injector' ? {} : { off: (p.off ?? []).filter((n) => n !== cyl) }) });
      this.attempt.builtIn(spec);
      this.dropEverything(); this.sync(); this.sound.ratchet(); this.views.get(id)!.bounce(0.25);
      this.note(spec.kind === 'gasket' ? 'New head gasket, and the head is back on. You make that look easy.' : `New ${partName(spec).toLowerCase()} in cylinder ${cyl}.`);
      return;
    }
    if (isSpare(spec)) {
      const change = (p.spec.kind === 'motor' || p.spec.kind === 'motor3') && fitFor(p.spec.machine, p.fit!, spec as { kind: 'bearing' });
      if (!change) { this.note('That does not go on this one.'); this.sound.unclip(); return; }
      this.powerOff();
      this.bench.fit(id, change);
      if (spec.kind === 'bearing') this.attempt.builtIn(spec);
      else this.bench.tamperPart(id, { run: { ...p.run!, omega: 0, out: 0, height: 0 } });
      this.dropEverything(); this.sync();
      this.views.get(id)!.bounce(0.5); this.sound.ratchet();
      return;
    }
    if (this.wired(id)) this.powerOff();
    const next = this.bench.swapPart(id, spec)!;
    this.dropEverything(); this.sync();
    this.views.get(next)!.bounce(0.9); this.sound.drop(); this.sound.clipSnap();
  }

  // ---- wiring ----

  private note(text: string) { this.notice = { text, until: this.time + 3.5 }; }
  /** The switch goes off by itself when a wire or a connected part is taken out, so that never costs the safety star. */
  private powerOff() {
    if (this.floor.open && !this.floor.garage) return; // nobody does that for you in a factory
    if (!this.bench.powerOff()) return;
    this.flipToken++; // a verdict still on its way would be about a circuit that is gone
    this.sound.clack();
    this.note(this.floor.garage ? 'Ignition switched off for you, so you can work on it.' : 'Switched off for you, so you can work on it safely.');
  }
  /** Whether anything is connected to a part, so that moving it changes the circuit. */
  private wired(id: string) { return !!this.bench.part(id)?.holes || this.bench.wires.some((w) => partOf(w.a) === id || partOf(w.b) === id); }

  private startWire(aimed: string) {
    if (!this.mayTouch([aimed], !this.bench.isAir(aimed))) return;
    const from = this.bench.freeEnd(aimed);
    if (!from) { this.note('Every hole of this strip is full.'); this.sound.unclip(); return; }
    const at = this.terminalAt(from);
    const air = this.bench.isAir(from);
    const lead = new LeadView(this.stage.scene, air ? 'blue' : this.colour, at, this.onBench.clone(), 0.2, [endFor(from, air), air ? 'plug' : this.bench.board ? 'pin' : 'clip']);
    lead.bite(0);
    this.wiring = { from, lead };
    this.sound.clipOpen();
  }

  private finishWire(to: string) {
    const { wiring } = this;
    if (!wiring || to === wiring.from || !this.mayTouch([to], !this.bench.isAir(to))) return;
    const id = this.bench.addWire(wiring.from, to, this.bench.isAir(to) ? 'blue' : this.colour);
    this.wiring = null;
    if (!id) { wiring.lead.dispose(); this.sound.unclip(); this.note('That does not join anything new.'); return; }
    // The lead in hand becomes the finished one, still swinging, unless it needs a different end.
    const through = this.floor.open && inTrunking(this.terminalAt(wiring.from), this.terminalAt(to));
    if (!through && wiring.lead.ends[1] === endFor(to, this.bench.isAir(to))) this.leads.set(id, wiring.lead); else wiring.lead.dispose();
    this.sync();
    this.leads.get(id)!.bite(1);
    this.views.get(partOf(to))?.bounce(0.55);
    this.sound.clipSnap();
    this.handled();
  }

  private dropEverything() {
    if (this.wiring) { this.wiring.lead.dispose(); this.wiring = null; this.sound.unclip(); }
    if (this.carry) {
      const { id, view, unplugged } = this.carry;
      this.carry = null;
      if (!id) view.dispose();
      else if (unplugged) { this.bench.undo(); this.sync(); } // back into its holes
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
  /** A click on her or on the button above her, or the key for it. */
  private pet() {
    if (!this.started || this.locked || this.carry || this.wiring || this.tool !== 'hands') return;
    if (this.treat) { this.giveTreat(); return; }
    if (this.petOffer <= 0 && this.hover.kind !== 'cat') return;
    if (this.petting) return;
    this.mood.hurry();
    this.petting = { time: 0, side: 0, on: false, at: this.mozi.above(new THREE.Vector3()) };
  }
  private giveTreat() {
    if (this.treat && !this.treat.given && this.mood.feed()) this.treat.given = true;
  }

  private updateMozi(dt: number) {
    const { mood } = this;
    if (this.treat || this.carry || this.wiring || this.locked) this.petting = null;
    const { petting } = this;
    if (petting && !mood.stretch) {
      const skin = this.mozi.feel(), side = petAt(petting.time);
      this.mozi.crown(side ?? 0, skin, petting.at);
      petting.on ||= this.right.gap(skin) < 0.08; // the rubbing starts once the hand has arrived
      if (side === null) this.petting = null;
      else if (petting.on) { petting.time += dt; mood.stroke(Math.abs(side - petting.side) * 0.6); petting.side = side; }
    }
    const near = (this.hover.kind === 'cat' && this.tool === 'hands') || this.hud.overPet;
    this.petOffer = near ? 0.7 : Math.max(0, this.petOffer - dt);
    const free = this.started && !this.petting && !this.carry && !this.wiring && !this.locked && !this.hud.modalOpen && this.mood.phase === 'calm' && !this.treat?.given;
    const spot = this.project(this.mozi.above(new THREE.Vector3()));
    this.hud.pet(free && this.petOffer > 0 ? (this.treat ? 'Give Mozi the treat' : 'Pet Mozi') : null, spot.x, spot.y);
    mood.update(dt);
    this.chew -= dt;
    if (this.chew <= 0 && (mood.phase === 'eat' || mood.phase === 'sniff')) {
      if (mood.phase === 'eat') this.sound.crunch(); else this.sound.sniff();
      this.chew = mood.phase === 'eat' ? 0.21 : 0.26;
    }
    if (this.treat?.given && mood.phase !== 'sniff') { this.treat.model.removeFromParent(); this.treat = null; }
    this.sound.purr(mood.purr);
    this.mozi.update(dt, this.time, mood, this.petting?.on ? this.right : null, this.onThing, this.calm);
    this.mozi.hoverJar(this.hover.kind === 'treats');
  }

  /** He does what he likes. His name goes wherever he goes. */
  private updateAntar(dt: number) {
    this.antarMood.update(dt, this.calm); this.antar.update(dt, this.time, this.antarMood, this.calm);
    this.hud.nameTag(this.started ? this.project(this.antar.above(new THREE.Vector3())) : null); // the title card covers him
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
    const p = this.bench.part(id);
    if (!p || !this.views.has(id) || this.carry || this.tool !== 'hands' || p.pressed) return;
    if (this.bolted(id)) { if (p.spec.kind !== 'contactor') { this.note('That is screwed on. It stays where it is.'); this.sound.unclip(); } return; }
    const unplugged = !!p.holes;
    if (!isMain(p) && p.spec.kind !== 'button' && this.wired(id)) this.powerOff();
    if (unplugged) { this.bench.movePart(id, p.x, p.z, p.rot); this.sync(); } // out of its holes the moment it is lifted
    this.carry = { view: this.views.get(id)!, id, spec: p.spec, rot: p.rot, unplugged, offset: new THREE.Vector3(p.x - this.onBench.x, 0, p.z - this.onBench.z).clampLength(0, 0.8) };
    this.sound.pick();
  }
  private putDown() {
    const { carry } = this;
    if (!carry) return;
    if (this.hover.kind === 'onto') { this.putOnto(this.hover.id); return; }
    if (isSpare(carry.spec) && this.hover.kind !== 'bin' && this.onBench.z > this.mat.minZ - 0.7) { this.note(theMachine(this.bench) || this.floor.open || carry.spec.kind === 'reed' ? 'That goes onto the machine.' : 'Nothing here to put that on.'); if (this.press?.moved) this.dropEverything(); return; }
    const x = this.onBench.x + carry.offset.x, z = this.onBench.z + carry.offset.z;
    if (z < this.mat.minZ - 0.7) {
      // Dropped back on the shelf.
      if (carry.spec.kind === 'motor') { this.carry = null; this.note('That belongs to the customer. It stays.'); this.sound.unclip(); }
      else if (carry.id && this.stays(carry.spec)) { this.carry = null; this.note(this.floor.open ? 'That stays here. There is no spare for it in your bag.' : 'That stays here. There is no second one on the shelf.'); this.sound.unclip(); }
      else if (carry.id) { this.carry = null; if (this.wired(carry.id)) this.powerOff(); this.bench.removePart(carry.id); this.sound.drop(); this.sync(); }
      else if (this.press?.moved || this.hover.kind === 'bin') this.dropEverything();
      return;
    }
    const seat = this.seatFor(carry), over = this.bench.board && overBoard(x, z, 0.1);
    const others = this.bench.parts.filter((p) => p.id !== carry.id && !p.holes).map((p) => ({ x: p.x, z: p.z, r: FOOTPRINT[p.spec.kind] }));
    const plugs = carry.spec.kind === 'led' || carry.spec.kind === 'resistor';
    if (!seat && over && plugs) { this.note('No two free holes there. Try another spot on the board.'); this.sound.unclip(); return; }
    const spot = seat ?? freeSpot({ x, z, r: FOOTPRINT[carry.spec.kind] }, others, this.mat, this.bench.board ? BOARD_AREA : undefined);
    if (!spot) { this.note('No room there. Right-click something you do not need to clear it.'); return; }
    this.carry = null;
    const rot = seat ? Math.round(carry.rot / 2) * 2 : carry.rot;
    let id = carry.id;
    if (id) this.bench.movePart(id, spot.x, spot.z, rot, seat?.holes, carry.unplugged);
    else {
      const from = carry.view.group.position.clone();
      carry.view.dispose();
      id = this.bench.addPart(carry.spec, spot.x, spot.z, rot, seat?.holes);
      this.sync();
      this.views.get(id)!.group.position.copy(from);
    }
    this.sync();
    if (seat) this.handled();
    this.views.get(id)!.bounce(0.9);
    this.sound.drop();
    this.sync();
  }

  private seatFor(carry: Carry): Seat | null {
    return this.bench.board ? seatOn(carry.spec.kind, this.onBench.x + carry.offset.x, this.onBench.z + carry.offset.z, carry.rot, this.bench.takenHoles(carry.id ?? undefined)) : null;
  }

  // ---- meter ----

  private touchProbe(colour: 'red' | 'black', terminal: string) {
    if (this.bench.isAir(terminal)) { this.note('There is air in there, not electricity. The pressure gauge is the tool for that.'); this.sound.unclip(); return; }
    this.bench.placeProbe(colour, terminal);
    this.sound.clipOpen();
    const other = colour === 'red' ? 'black' : 'red';
    this.tool = this.bench.meter[other] ? 'hands' : other;
    this.hud.tools(this.tool, this.colour, this.bench.canUndo, this.bench.canRedo);
  }
  private useMeter() {
    const mode = this.meter.modeAt(this.onThing);
    if (mode) { this.bench.meter.mode = mode; this.lcdClock = 0; this.sound.dial(); return; }
    this.lookAtMeter();
  }
  private lookAtMeter() {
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
    if (part.locked) { this.note('Your padlock is still on it. Take that off first.'); this.sound.unclip(); return; }
    const lab = forLab(this.job.goal) && !this.lesson, wait = this.calm || lab ? 0.25 : 0.85;
    this.flipping = { id, time: 0, wait };
    this.locked = true;
    this.hud.hush();
    this.hud.suspense(true);
    this.stage.dim(0.5);
    const { zoom } = this.stage, focus = this.stage.focus.clone();
    if (!this.calm && !lab && zoom < 0.4) { this.stage.zoom = 0.3; this.aimCamera(new THREE.Vector3(part.x * 0.6, 0, part.z * 0.6)); }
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
      this.after(1.3, () => { if (this.flipToken !== token) return; if (!lab) this.reactToResult(); else if (!this.works && !this.brokeSinceFlip) this.once('power', () => this.tell('Power is on. Try it with your own fingers first, and press Test run when you like what you see.')); });
      this.after(1.6, () => { if (this.stage.zoom === 0.3) { this.stage.zoom = zoom; this.stage.focus.copy(focus); } });
    });
  }

  private reactToResult(verdict: Verdict = judge(this.bench, this.job.goal)) {
    if (this.brokeSinceFlip || this.lesson || (this.demo && !this.demo.last)) return; // the bang already told the story
    if (!verdict.passed) {
      this.tell(verdict.text);
      this.job.pages.fail?.forEach((p) => this.learn(p));
      if (['overdriven', 'switchBypassed', 'dependent', 'tooBright', 'notOnBoard', 'overload', 'wouldDie', 'fuseTooBig', 'noFuse', 'slips', 'tooSlow', 'wrongLoad'].includes(verdict.problem!)) { this.professor.react('tense', 2); this.sound.hum(); return; }
      this.sound.fail();
      this.right.react('droop', 1.3); this.left.react('droop', 1.3);
      return;
    }
    const first = !this.works;
    this.works = true;
    this.showTasks();
    if (this.undone.length) {
      // Half way: worth a thumb, not yet the confetti.
      if (!first) return;
      this.sound.ding();
      this.right.react('thumbsUp', 1.6, this.thumbs(1));
      const { mode, text } = this.undone[0], ask = `${text[0].toLowerCase()}${text.slice(1)}.`;
      this.tell(mode === 'watch' ? `The wiring is right. Now show me ${ask}` : `It works. Now the meter: ${ask}`);
      return;
    }
    if (this.celebrated) { this.cheer(1); return; }
    if (this.finishing) return;
    this.finish();
  }
  private thumbs(side: number) { return new THREE.Vector3(side * 2.1, -1.75, -5.4).multiplyScalar(this.stage.size).applyMatrix4(this.stage.camera.matrixWorld); }
  private cheer(line: number) {
    this.right.react('thumbsUp', 2.4, this.thumbs(1)); this.left.react('thumbsUp', 2.4, this.thumbs(-1));
    this.sound.jingle();
    this.fx.confetti(this.floor.open ? new THREE.Vector3(...this.floor.view.at).setY(3) : this.onBench.clone().set(0, 0.6, 0.5));
    this.summon(() => { this.professor.react('cheer', 3.4); this.say(this.job.lines.success[line]); });
  }

  /** Everything the ticket asks for is done: celebrate, then the paperwork. */
  private finish() {
    if (this.celebrated) return;
    this.celebrated = true;
    if (!this.demo) this.shift?.finish(this.shift.at);
    this.cheer(0);
    const { start, faults, check } = this.job, rng = new Rng(anySeed());
    const questions = faults ? reportFor(start, faults.pool, this.faults, rng, this.job.goal) : [{ ...check!, options: check!.options.map((o) => ({ o, at: rng.next() })).sort((a, b) => a.at - b.at).map(({ o }) => o) }];
    this.report = { facts: this.facts(), questions };
    this.hud.setTicket(this.job, true, !!this.shift);
    const bench = this.benchCount;
    this.after(3.4, () => this.openReport(bench));
  }
  private facts(): [string, string][] {
    const facts: [string, string][] = [];
    for (const t of this.job.tasks ?? []) facts.push([t.text, this.readings.get(t.id) ?? '']);
    for (const p of this.bench.parts) {
      if (p.spec.kind === 'plc') facts.push(['Program', `${networksOf(p.program ?? []).length} networks`]);
      if (p.go?.kind === 'air') facts.push(['Air pressure', `${p.go.gauge.toFixed(1)} bar`]);
      if (p.go?.kind === 'cylinder') facts.push(['Speed on arrival', `${p.go.arrived.toFixed(2)} m/s`]);
      const { amps, volts, watts } = this.bench.state(p.id);
      if (Math.abs(amps) < 1e-4 || facts.length > 5) continue;
      if (p.run && p.spec.kind === 'motor3') facts.push([partName(p.spec), `${ampsText(amps)} in each phase (made for ${MOTOR3.ratedAmps} A)`]);
      if (p.run && p.spec.kind === 'motor') facts.push([partName(p.spec), `${Math.round(Math.abs(rpm(p.run.out)))} rpm at ${ampsText(amps)} (motor limit 2 A)`]);
      if (p.spec.kind === 'relay') facts.push(['Relay coil', ampsText(amps)]);
      if (p.spec.kind === 'led') facts.push([`${partName(p.spec)}`, `${ampsText(amps)} at ${volts.toFixed(2)} V (limit 30 mA)`]);
      if (p.spec.kind === 'resistor' && !this.job.tasks) facts.push([`${partName(p.spec)}, heat`, `${watts.toFixed(2)} W (limit 0.25 W)`]);
    }
    return facts;
  }

  private openReport(bench: number) {
    if (bench !== this.benchCount || !this.report) return; // the bench was cleared in the meantime
    // Never interrupt somebody whose hands are full.
    if (this.demo || this.wiring || this.carry || this.flipping || this.press || this.treat || this.tool !== 'hands' || this.hud.modalOpen) { this.after(1, () => this.openReport(bench)); return; }
    const { facts, questions } = this.report;
    this.hud.showReport(facts, questions, (chosen) => this.fileReport(questions, chosen));
  }
  private fileReport(questions: Question[], chosen: number[]) {
    if (this.shift) { this.fileTicket(questions, chosen); return; }
    const { job, attempt } = this, id = job.id, right = questions.every((q, i) => q.options[chosen[i]].right);
    attempt.reported(right);
    const stars = attempt.stars(), { watched } = attempt;
    const earnedBefore = this.jobsEarned, before = this.progress.jobs[id], pay = watched ? null : payslip(job, stars, before, bill(this.bench, this.startIds, attempt), this.onTime, this.hud.settings.relaxed ? 0 : this.clock), had = experience(this.progress);
    this.progress = recordJob(this.progress, id, stars, job.faults && this.faults.map((f) => f.fault.id));
    if (pay) this.progress = { ...this.progress, money: this.progress.money + pay.total };
    this.save(); this.useGoods();
    if (pay) this.after(0.9, () => this.sound.coins());
    this.report = null;
    this.hud.setTicket(job, false);
    for (const p of [...(job.pages.done ?? []), ...this.faults.map((f) => f.fault.page)]) this.learn(p);
    this.sound.stamp();
    this.unlocked(earnedBefore);
    stars.filter(Boolean).forEach((_, i) => this.sound.ding(0.35 + i * 0.22, i));
    const next = ORDER[ORDER.indexOf(id) + 1], rank = rankOf(id), xp = experience(this.progress);
    this.hud.showResult(job.title, questions, chosen, {
      stars,
      why: watched ? ['This one was done for you, so it counts as done and no more.', 'Do it again with your own hands to earn it.', 'Do it again with your own hands to earn it.'] : [
        stars[0] ? 'Your report holds up.' : right ? 'You read the answer first, so this one was mine.' : 'The report did not hold up this time.',
        stars[1] ? 'Everything you touched still works.' : `${attempt.partsLost} lost along the way.`,
        stars[2] ? (this.floor.open && !this.floor.garage ? 'Off, locked and tested before you touched it.' : 'Power off before every change.') : this.floor.open && !this.floor.garage ? 'Hands went in before it was off, locked and tested.' : 'Hands went in with the power on.',
      ],
      learned: job.learned,
      pay: pay ? { ...pay, money: this.progress.money } : undefined, xp: { gained: xp - had, total: xp },
      promotion: rank.jobs.at(-1)!.id === id ? rank.promotion : undefined,
      next: next ? { title: jobFor(next).title, go: () => this.startJob(next) } : undefined,
      redo: () => this.startJob(id),
    });
  }

  private onFailure(e: FailureEvent) {
    const { kind } = e.what;
    this.brokeSinceFlip = true;
    const wasHere = this.professor.here, tame = !!this.lesson, free = kind === 'fuse' || kind === 'psu' || !!this.job.spares?.includes(kind as 'fuse');
    if (!tame && kind !== 'psu') this.attempt.burnt(e.what, free);
    if (this.testing) this.endTest(null);
    if (!free) this.learn(({ led: 'burn', resistor: 'heat', meterFuse: 'fuse', motor: 'stall', switch: 'relay' } as Record<string, string>)[kind] ?? 'short');
    if (kind === 'psu') { this.learn('short'); this.sound.clack(); this.professor.react('tense', 1.5); this.after(0.5, () => this.tell(explainFailure(e))); return; }
    if (kind === 'fuse' || kind === 'meterFuse') { // what fuses are for: a small pop, and nobody has to run
      const at = kind === 'fuse' ? this.views.get(e.partId)!.group.position.clone().setY(0.9) : this.meter.screenCentre;
      this.sound.fusePop(); this.fx.sparks(at, 8); this.fx.smoke(at, 3);
      this.right.react('flinch', 0.5);
      if (wasHere) this.professor.react('tense', 1.5);
      if (kind === 'meterFuse' && !tame) this.summon(() => {});
      this.after(1, () => this.tell(explainFailure(e)));
      return;
    }
    if (!tame) this.summon(() => {}); // something burnt: they can smell it from the corridor
    const lead = this.leads.get(e.partId), at = lead ? lead.points[lead.points.length >> 1].clone() : this.views.get(e.partId)!.spotAt('motor').setY(GRIP_HEIGHT[kind as PartSpec['kind']] ?? 0.6);
    if (lead) { this.bench.removeWire(e.partId); this.sync(); }
    this.sound.pop();
    this.fx.sparks(at, 26); this.fx.smoke(at, 9, true);
    this.stage.shake(0.22);
    this.hud.flash();
    this.right.react('flinch', 0.95); this.left.react('flinch', 0.95);
    if (wasHere) this.professor.react('duck', 0.9);
    this.after(1, () => (tame ? this.tell(explainFailure(e)) : this.say(explainFailure(e))));
  }

  // ---- looking ----

  private project(v: THREE.Vector3) {
    const p = v.clone().project(this.stage.camera);
    return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight };
  }

  /** A lead that was pulled out a moment ago cannot be pointed at any more. */
  private isThere(h: Hover) {
    if (h.kind === 'wire') return this.leads.has(h.id) && this.bench.wires.some((w) => w.id === h.id);
    if (h.kind === 'terminal') return this.bench.hasTerminal(h.id);
    return !('id' in h) || (this.views.has(h.id) && !!this.bench.part(h.id));
  }
  /** Works out what the cursor is on. */
  private look() {
    if (this.demo) {
      this.onThing.copy(this.demo.at); this.onBench.copy(this.demo.at).setY(0.35);
      this.hover = this.isThere(this.demo.hover) ? this.demo.hover : { kind: 'none' };
      return;
    }
    this.ray.setFromCamera(this.pointer, this.stage.camera);
    const { origin, direction } = this.ray.ray;
    const t = direction.y < -0.02 ? (origin.y - 0.35) / -direction.y : 60;
    this.onBench.copy(origin).addScaledVector(direction, Math.min(t, 60));
    const { desk } = this;
    this.onBench.set(Math.max(desk.minX, Math.min(desk.maxX, this.onBench.x)), 0.35, Math.max(desk.minZ, Math.min(desk.maxZ, this.onBench.z)));
    this.onThing.copy(this.onBench);
    this.hover = this.findHover();
  }

  private findHover(): Hover {
    if (!this.started || this.locked || this.hud.modalOpen || (this.covered && !this.press)) return { kind: 'none' };
    if (this.floor.far) { // too far away to touch anything: a click walks over
      const place = placeAt(this.floor.views, this.onBench.x, this.onBench.z);
      if (place) return { kind: 'place', place };
      return this.professor.group.visible && this.ray.intersectObject(this.professor.group, true).length ? { kind: 'professor' } : { kind: 'none' };
    }
    const holding = this.wiring !== null || this.tool === 'red' || this.tool === 'black', clamping = this.tool === 'clamp', gauging = this.tool === 'gauge';
    const air = this.wiring && this.bench.isAir(this.wiring.from);
    if (this.treat) { // one thing at a time: she would notice
      const hit = this.ray.intersectObjects([this.mozi.group, this.mozi.jar], true)[0];
      if (!hit) return { kind: 'none' };
      this.onThing.copy(hit.point);
      return { kind: hit.object.userData.cat ? 'cat' : 'treats' };
    }
    if (!this.carry && !clamping) {
      let best = holding ? SNAP.holding : SNAP.idle, found: string | null = null;
      for (const view of this.views.values()) for (const [i, term] of view.terminals.entries()) {
        if (view.span || term.id === this.wiring?.from || (this.wiring && this.bench.isAir(term.id) !== air) || (gauging && !this.bench.isAir(term.id))) continue; // a plugged leg is reached through its column
        const s = this.project(view.terminalWorld(i));
        const d = Math.hypot(s.x - this.px.x, s.y - this.px.y);
        if (d < best) { best = d; found = term.id; }
      }
      const hole = holding && this.bench.board ? nearestHole(this.onBench.x, this.onBench.z) : null;
      if (hole) {
        const s = this.project(this.terminalAt(hole));
        if (Math.hypot(s.x - this.px.x, s.y - this.px.y) < best) found = this.wiring ? this.bench.freeEnd(hole) ?? hole : hole;
      }
      if (found && found !== this.wiring?.from) return { kind: 'terminal', id: found };
      if (this.wiring) return { kind: 'none' };
    }

    const wire = this.carry || (this.tool !== 'hands' && !clamping) ? null : this.nearestWire();
    const roots: THREE.Object3D[] = [...(this.floor.open ? [] : this.room.clickable), ...(this.professor.group.visible && !this.carry ? [this.professor.group] : []), this.meter.group, this.meter.probes.red.model, this.meter.probes.black.model];
    if (!this.carry && this.tool === 'hands') roots.push(this.mozi.group, this.mozi.jar);
    if (!this.floor.open) for (const b of this.room.bins) roots.push(b.group);
    for (const v of this.views.values()) if (v !== this.carry?.view) roots.push(v.body);
    // A ray also hits hidden things, and the bolt of a machine that is not jammed is hidden.
    const hits = this.ray.intersectObjects(roots, true), first = hits.find(({ object: { userData: u } }) => u.spot !== 'jam' || this.bench.part(u.partId)?.fit?.jam);
    // A knob or the can sits inside the box around its part.
    const hit = (!this.carry && first?.object.userData.partId && hits.find(({ object: { userData: u } }) => u.partId === first.object.userData.partId && (u.knob || u.can || u.lock))) || first;
    // Whatever is in front wins, except that a lead never blocks the switch.
    const overSwitch = hit?.object.userData.partId && this.bench.part(hit.object.userData.partId)?.spec.kind.match(/^(switch|button|isolator)$/) || hit?.object.userData.lock || hit?.object.userData.knob || hit?.object.userData.can;
    if (wire && !overSwitch && wire.distance < (clamping ? 34 : hit ? 10 : 18) && (!hit || wire.depth < hit.distance + 0.15)) return { kind: 'wire', id: wire.id };
    if (hit) {
      this.onThing.copy(hit.point);
      const u = hit.object.userData;
      if (u.bin !== undefined) return { kind: 'bin', index: u.bin };
      if (this.carry) return u.partId && this.goesOnto(u.partId) ? { kind: 'onto', id: u.partId, ...(isEngine(this.bench.part(u.partId)!) ? { cyl: u.spot && cylinderOf(u.spot) || this.cylinderNear(u.partId, hit.point) } : {}) } : { kind: 'none' };
      if (u.lock) return { kind: 'lock', id: u.partId };
      if (u.knob) return { kind: 'knob', id: u.partId };
      if (u.can) return { kind: 'can', id: u.partId };
      if (u.partId && u.spot && this.tool === 'hands') return { kind: 'spot', id: u.partId, spot: u.spot };
      if (u.partId && u.gate !== undefined) return { kind: 'gate', id: u.partId, gate: u.gate };
      if (u.partId) return { kind: 'part', id: u.partId };
      if (u.probe) return { kind: 'probe', colour: u.probe };
      if (u.meter) return { kind: 'meter' };
      if (u.ticket) return { kind: 'ticket' };
      if (u.notes) return { kind: 'notes' };
      if (u.board) { const id = nearestHole(this.onBench.x, this.onBench.z); return id ? { kind: 'terminal', id } : { kind: 'none' }; }
      if (u.professor) return { kind: 'professor' };
      if (u.cat) return { kind: 'cat' };
      if (u.treats) return { kind: 'treats' };
    }
    return { kind: 'none' };
  }

  /** Whether what is carried can be set down on this part: a spare on a machine, or a new one of the same kind. */
  private goesOnto(id: string) {
    const { carry } = this, p = this.bench.part(id);
    return !!carry && !carry.id && !!p && !p.holes && (carry.spec.kind === 'reed' ? p.spec.kind === 'gantry' || p.spec.kind === 'press' : isSpare(carry.spec) ? (carry.spec.kind === 'bearing' || carry.spec.kind === 'gear' || carry.spec.kind === 'weight' ? p.spec.kind === 'motor' || p.spec.kind === 'motor3' : isEngine(p)) : p.spec.kind === carry.spec.kind && this.wired(id));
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

    if (this.demo && !this.hud.modalOpen) this.demo.update(dt);
    this.stage.update(dt, this.started ? this.pointer : new THREE.Vector2(), this.time);
    this.floor.follow(dt); this.updateSpots(); this.watchLockout(dt);
    this.look();
    if (this.testing) this.runTest(dt); else for (const e of this.bench.tick(dt)) this.onFailure(e);

    this.updateParts(dt);
    this.updateLeads(dt);
    this.updateMeter(dt);
    if (this.started) { this.updateTasks(dt); this.updateLesson(dt); }
    this.updateTools(dt);
    this.updateFlow(dt);
    this.updateMozi(dt); this.updateAntar(dt);
    this.updateHands(dt);
    this.room.update(dt); this.room.decor.update(this.time, this.calm);
    this.dismissProfessor();
    this.professor.update(dt, this.time, this.floor.open ? this.floor.rig.worldToLocal(this.onThing.clone()) : this.onThing, this.calm);
    if (this.professor.clapped) this.sound.clap();
    this.fx.update(dt);
    if (this.payoff.update(dt, this.stage.camera, this.calm)) this.sound.poof();
    this.updateHud(dt);
    this.ladder.live(this.plc, this.testing !== null);
    this.updateDeadline(dt);
  }

  private updateParts(dt: number) {
    const h = this.hover, hotPart = h.kind === 'part' || h.kind === 'onto' || h.kind === 'gate' || h.kind === 'knob' || h.kind === 'can' ? h.id : null;
    let brightest: PartView | null = null;
    this.smokeClock -= dt;
    for (const [id, view] of this.views) {
      const p = this.bench.part(id)!;
      const carried = this.carry?.id === id;
      if (!carried) this.settle(view, p.x, 0, p.z, p.rot, dt, 20);
      view.setHot((id === hotPart && !(this.floor.open && (this.machineOf(id) || isEngine(p)))) || carried); // a whole conveyor lighting up is no help
      view.setSpot(h.kind === 'spot' && h.id === id && !carried ? h.spot : h.kind === 'onto' && h.id === id && h.cyl && this.carry ? (`${this.carry.spec.kind}${h.cyl}` as Spot) : null);
      if (view.lab && (p.spec.kind === 'island' || p.spec.kind === 'valve')) view.lab.powered = (p.spec.kind === 'valve' ? ['+'] : ['Y0', 'Y1', 'Y2']).map((pin) => Math.abs(this.bench.between(`${id}.${pin}`, `${id}.${p.spec.kind === 'valve' ? '-' : '0V'}`)) > COIL.pullVolts);
      if (view.lab && p.spec.kind === 'psu') view.lab.powered = [this.bench.fed];
      view.update(dt, p, view.lab ? Math.abs(this.bench.state(id).amps) : this.bench.light(id), this.time, this.calm);
      if (view.brightness > (brightest?.brightness ?? 0.01)) brightest = view;
      if (p.stress > 0.2 && !p.failed && this.smokeClock <= 0) {
        if (p.spec.kind !== 'fuse') this.fx.smoke(p.spec.kind === 'motor' || p.spec.kind === 'motor3' ? view.spotAt('motor') : view.group.position.clone().setY(p.holes ? 0.9 : GRIP_HEIGHT[p.spec.kind]), 1 + Math.round(p.stress * 2), p.stress > 0.6);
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
    this.seat = this.carry ? this.seatFor(this.carry) : null;
    if (this.carry) {
      const c = this.carry;
      this.settle(c.view, this.onBench.x + c.offset.x, 0.55, this.onBench.z + c.offset.z, c.rot, dt, 26);
      if (!c.id) c.view.setHot(true);
    }
    // The room dims a little around a lit LED, so its glow has something to push against.
    if (!this.flipping) this.stage.dim(1 - 0.42 * Math.min(brightest?.brightness ?? 0, 1));
    const light = this.stage.ledLight;
    light.intensity = ease(light.intensity, brightest ? brightest.brightness * (brightest.span ? 5 : 9) : 0, 25, dt);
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
    if (this.bench.board) blocks.push({ x: BOARD.x, z: BOARD.z, turn: 0, hx: BOARD.halfW, hz: BOARD.halfD, h: BOARD.top });
    for (const view of this.views.values()) {
      const bulk = BULK[view.spec.kind], g = view.group;
      if (bulk) blocks.push({ x: g.position.x, z: g.position.z, turn: g.rotation.y, hx: bulk[0], hz: bulk[1], h: bulk[2] + g.position.y });
    }
    // Leads sharing a terminal fan out so each clip stays visible.
    const crowd = new Map<string, string[]>();
    for (const w of this.bench.wires) for (const t of [w.a, w.b]) crowd.set(t, [...(crowd.get(t) ?? []), w.id]);
    const fan = (t: string, id: string) => { const all = crowd.get(t)!; return (all.indexOf(id) - (all.length - 1) / 2) * 0.6; };
    const h = this.hover, lit = h.kind === 'wire' ? h.id : h.kind === 'terminal' && this.tool === 'hands' && !this.wiring && !this.bench.meter.red?.includes(h.id) && !this.bench.meter.black?.includes(h.id) ? this.clipped(h.id)?.id : undefined;
    for (const w of this.bench.wires) {
      const lead = this.leads.get(w.id)!;
      lead.setHot(w.id === lit);
      lead.update(dt, this.terminalAt(w.a), this.terminalAt(w.b), fan(w.a, w.id), fan(w.b, w.id));
    }
    const snap = this.hover.kind === 'terminal' ? this.hover.id : '';
    if (this.wiring) this.wiring.lead.update(dt, this.terminalAt(this.wiring.from), snap ? this.terminalAt(snap) : this.onBench);
    if (snap && snap !== this.lastSnap) this.sound.tick();
    this.lastSnap = snap;

    // Rings: every possible target while something is in hand, a big one on the current target.
    const holding = this.wiring !== null || this.tool === 'red' || this.tool === 'black';
    let n = 0;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    const ring = (at: THREE.Vector3, size: number) => { if (n < 64) this.rings.setMatrixAt(n++, m.compose(at, q, s.setScalar(size * Math.sqrt(this.stage.size)))); };
    if (this.seat) for (const h of this.seat.holes) ring(this.terminalAt(h), 0.62);
    if (isHole(snap)) { // the whole strip lights up: it is one piece of metal
      for (const h of stripHoles(snap)) if (h !== snap) ring(this.terminalAt(h), 0.36);
      ring(this.terminalAt(snap), 0.62);
    }
    for (const view of this.views.values()) for (const [i, term] of view.terminals.entries()) {
      if (view.span) continue;
      const aimed = term.id === snap;
      if ((!aimed && (!holding || term.id === this.wiring?.from))) continue;
      if (this.wiring && this.bench.isAir(term.id) !== this.bench.isAir(this.wiring.from)) continue;
      const size = aimed ? 1.25 + (this.calm ? 0 : Math.sin(this.time * 12) * 0.12) : 0.72;
      ring(view.terminalWorld(i), size);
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
      this.meter.drawLcd(meter.mode, { ...reading, ...formatReading(reading.value, meter.mode, wobble, meter.fine) });
    }
    this.sound.beep(reading.beep);
    const tip = (c: 'red' | 'black') => {
      if (this.tool === c) return { at: this.hover.kind === 'terminal' ? this.terminalAt(this.hover.id) : this.onBench.clone(), held: true };
      return meter[c] ? { at: this.terminalAt(meter[c]), held: false } : null;
    };
    this.meter.update(dt, meter.mode, { red: tip('red'), black: tip('black') });
    this.meter.hover(this.hover.kind === 'meter', this.hover.kind === 'probe' ? this.hover.colour : null);
  }

  /** Pixels from the cursor to a point. */
  private far(p: THREE.Vector3) { const q = this.project(p); return Math.hypot(q.x - this.px.x, q.y - this.px.y); }
  private updateHands(dt: number) {
    const { right, left } = this;
    // What is held in front of a wall is turned with you, so that its face still looks at you.
    const turn = new THREE.Quaternion(), size = this.stage.size; if (this.floor.open) this.stage.kit.decompose(new THREE.Vector3(), turn, new THREE.Vector3());
    this.clamp.visible = this.tool === 'clamp';
    if (this.clamp.visible) {
      const lead = this.hover.kind === 'wire' ? this.leads.get(this.hover.id) : null;
      const at = lead ? lead.points.reduce((a, b) => (this.far(b) < this.far(a) ? b : a)) : this.onBench.clone().setY(0.9);
      this.clamp.position.lerp(at, 1 - Math.exp(-22 * dt)); this.clamp.rotation.set(0.35, -0.3, -0.25); this.clamp.quaternion.premultiply(turn); this.clamp.scale.setScalar(0.8 * this.stage.size);
      this.clamp.updateMatrixWorld(true);
    }
    const snapped = this.hover.kind === 'terminal' ? this.terminalAt(this.hover.id) : null;
    this.gauge.group.visible = this.tool === 'gauge';
    if (this.gauge.group.visible) {
      this.gauge.group.position.lerp(snapped ?? this.onBench.clone().setY(0.7), 1 - Math.exp(-24 * dt)); this.gauge.group.rotation.set(-0.3, 0, 0); this.gauge.group.quaternion.premultiply(turn); this.gauge.group.scale.setScalar(this.stage.size);
      this.gauge.show(this.hover.kind === 'terminal' ? this.bench.air.get(this.hover.id) ?? 0 : 0, dt);
    }
    const act = this.testing?.act, worked = act && ('tap' in act ? act.tap : 'press' in act ? act.press : 'release' in act ? act.release : null);
    const pushed = worked ? buttonNamed(this.bench, worked) : act && 'can' in act ? this.bench.parts.find((p) => p.spec.kind === 'sensor') : undefined;
    right.target.copy(snapped ?? this.onThing);
    right.touch = null;
    if (pushed) { // the test run works the buttons with your hand
      const v = this.views.get(pushed.id)!;
      right.pose = 'point'; v.handleAt(right.target).add(new THREE.Vector3(0.05, 0.22, 0.12));
    } else if (this.flipping) {
      const v = this.views.get(this.flipping.id)!;
      right.pose = 'pinch';
      if (v.lab) v.handleAt(right.target).add(new THREE.Vector3(0.1, 0.5, 0.2)); else right.target.copy(v.group.position).add(new THREE.Vector3(-0.55, 1.45, 0.1));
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
    } else if (this.petting) {
      right.pose = 'stroke';
      right.target.copy(this.petting.at);
      right.touch = { surface: this.mozi.feel(), rest: this.petting.on };
    } else if (this.tool === 'gauge') {
      right.pose = 'pinch';
      right.target.copy(this.gauge.group.position).add(new THREE.Vector3(0.62, 0.42, 0.05).multiplyScalar(size).applyQuaternion(turn));
    } else if (this.tool === 'clamp') {
      right.pose = 'grip';
      right.target.copy(this.clamp.localToWorld(new THREE.Vector3(0.1, 1.05, 0.1)));
    } else if (this.tool !== 'hands') {
      right.pose = 'pinch';
      right.target.copy(this.meter.probes[this.tool].model.localToWorld(new THREE.Vector3(0.1, 1.1, 0)));
    } else if (this.wiring) {
      right.pose = 'pinch';
      right.target.add(new THREE.Vector3(0.12, 0.32, 0.3));
    } else if (this.hover.kind === 'cat') {
      right.pose = 'offer'; // an open hand beside her, never a finger in her face
      right.target.copy(this.floor.besideMozi(new THREE.Vector3(1.75, 0.95, 1.1)));
    } else {
      right.pose = 'point';
      right.target.add(new THREE.Vector3(0.1, this.hover.kind === 'none' ? 0.05 : 0.22, 0.16));
    }
    const held = this.wiring && this.terminalAt(this.wiring.from);
    const here = this.floor.open ? this.floor.view.at[0] : 0;
    if (held && held.x - here < -0.6 && Math.abs(held.x - here) < 14) { // further right, the left arm would lie across the work
      left.pose = 'pinch';
      left.target.copy(held).add(new THREE.Vector3(-0.16, 0.34, 0.26));
    } else {
      left.pose = 'rest';
      if (this.floor.open) left.target.set(-6.6 + (this.onBench.x - here) * 0.1, 0.55, 6.6).applyMatrix4(this.stage.kit); else left.target.set(-4.4 + this.onBench.x * 0.12, 0.55, 4.9 + this.onBench.z * 0.06);
    }
    if (!this.started) { right.pose = 'rest'; right.target.set(4.2, 0.55, 4.9).applyMatrix4(this.stage.kit); }
    const wall = this.floor.open, stroking = wall && !!right.touch ? this.floor.shelf.matrix : null;
    right.group.visible = left.group.visible = !this.floor.far;
    right.update(dt, this.stage.camera, this.calm, this.treat?.given || this.petting ? 14 : 45, wall, stroking, size);
    if (this.treat) { right.fingertip(this.treat.model.position); if (right.pose === 'feed') this.treat.model.position.y += 0.16; }
    left.update(dt, this.stage.camera, this.calm, 11, wall, null, size);
  }

  private updateHud(dt: number) {
    this.hud.update(dt);
    const h = this.hover;
    this.room.hover(h.kind === 'bin' && !this.carry ? h.index : null, h.kind === 'ticket', h.kind === 'notes');
    const mouth = this.project(this.professor.mouth(new THREE.Vector3()));
    this.hud.placeBubble(mouth.x, mouth.y);

    let label: string | null = null, at = this.onThing.clone();
    if (h.kind === 'terminal') {
      const volts = this.flowOn ? this.bench.voltsAt(h.id) : null;
      label = this.tool === 'gauge' ? `${this.terminalLabel(h.id)}: ${(this.bench.air.get(h.id) ?? 0).toFixed(1)} bar` : this.terminalLabel(h.id) + (volts === null ? '' : `: ${Math.abs(volts) < 0.05 ? '0' : volts.toFixed(1)} V`.replace('-', '−'));
      at = this.terminalAt(h.id);
    } else if (h.kind === 'part') {
      const p = this.bench.part(h.id)!;
      label = this.describe(p.spec, !!this.job.bandsOnly) + (p.failed ? (p.spec.kind === 'fuse' ? ', blown' : ', burnt out') : p.stress > 0.2 ? ', getting hot!' : '') + this.stateOf(h.id);
      at = this.views.get(h.id)!.group.position.clone().setY(GRIP_HEIGHT[p.spec.kind] + 0.3);
    } else if (h.kind === 'onto' && h.cyl && this.carry && isSpare(this.carry.spec)) { const { kind } = this.carry.spec; label = kind === 'gasket' ? 'Under the head' : `Cylinder ${h.cyl}`; at = this.views.get(h.id)!.spotAt(kind === 'gasket' ? 'plug2' : (`${kind}${h.cyl}` as Spot)); at.y += 0.4; }
    else if (h.kind === 'onto') { label = this.describe(this.bench.part(h.id)!.spec); at = this.views.get(h.id)!.group.position.clone().setY(GRIP_HEIGHT[this.bench.part(h.id)!.spec.kind] + 0.4); }
    else if (h.kind === 'knob') { const p = this.bench.part(h.id)!; label = KNOBS[p.spec.kind]!.words(p.set ?? 0); at = this.views.get(h.id)!.handleAt(); at.y += 0.5; }
    else if (h.kind === 'lock') { label = this.bench.part(h.id)!.locked ? 'Your padlock, on the isolator' : 'Your padlock'; at = this.views.get(h.id)!.lockAt(); at.y += 0.4; }
    else if (h.kind === 'can') { label = this.bench.part(h.id)!.near ? 'The can, in front of the sensor' : 'The can, out of reach of the sensor'; at.y += 0.4; }
    else if (h.kind === 'spot') { label = this.spotName(h.id, h.spot) + (forLab(this.job.goal) && this.bench.part(h.id)!.run ? `, ${Math.round(Math.abs(rpm(this.bench.part(h.id)!.run?.out ?? 0)))} rpm` : ''); at = this.views.get(h.id)!.spotAt(h.spot); at.y += 0.35; }
    else if (h.kind === 'gate') { const on = this.bench.part(h.id)!.gates![h.gate]; label = `Switch ${h.gate + 1}: ${['plus to M1', 'minus to M1', 'plus to M2', 'minus to M2'][h.gate]}, ${on ? 'closed' : 'open'}`; }
    else if (h.kind === 'bin' && !this.carry) { label = this.describe(this.room.bins[h.index].spec, this.job.bandsOnly === 'all'); at = this.floor.drawer(h.index, 1.4); }
    else if (h.kind === 'meter') { const mode = this.meter.modeAt(this.onThing); label = mode ? MODE_NAMES[mode] : 'Click for a closer look'; }
    else if (h.kind === 'probe') label = `${h.colour === 'red' ? 'Red' : 'Black'} probe`;
    else if (h.kind === 'wire' && this.tool === 'clamp') label = this.clampText(this.bench.wireAmps(h.id));
    else if (h.kind === 'wire') {
      const w = this.bench.wires.find((x) => x.id === h.id)!, hose = this.bench.isAir(w.a), ends = [w.a, w.b].filter(isHole).map((x) => x.slice(3));
      label = hose ? 'Air hose' : `${w.colour[0].toUpperCase()}${w.colour.slice(1)} wire${ends.length ? `, ${ends.length > 1 ? ends.join(' to ') : `into ${ends[0]}`}` : ''}`;
    }
    else if (h.kind === 'treats') label = 'Treat jar';
    const s = this.project(at);
    this.hud.label(this.started && !(this.floor.far && h.kind !== 'professor') ? label : null, s.x, s.y - (this.floor.open && (this.tool === 'gauge' || this.tool === 'clamp') ? 92 : 26)); // above the tool in the hand

    const near = this.project(this.meter.screenCentre);
    this.hud.fuse(this.bench.meter.fuseBlown, near.x - 30, near.y - 88);
    this.hud.tip(this.time < this.notice.until ? this.notice.text : this.advice());
  }

  private spotName(id: string, spot: Spot) {
    const p = this.bench.part(id)!;
    if (isEngine(p)) {
      const n = cylinderOf(spot), speed = this.stateOf(id);
      if (spot === 'cam') return `Cam wheel, mark ${teethText(p.set ?? 0)}`;
      if (spot.startsWith('coil')) return `${p.spec.kind === 'engine8' ? 'Cap on plug' : 'Coil'} ${n}, ${p.off?.includes(n) ? 'off' : 'on'}${speed}`;
      return `${spot.startsWith('plug') ? 'Spark plug' : 'Injector'} ${n}${speed}`;
    }
    if (p.spec.kind === 'motor3') { if (spot === 'motor') return p.failed ? 'Motor, burnt out' : p.stress > 0.2 ? 'Motor, getting hot!' : `Motor, ${MOTOR3.kilowatts} kW, 3 x 400 V, ${MOTOR3.ratedAmps} A`; return spot !== 'load' ? SPOT_NAMES[spot as MachineSpot] : LOADS[p.spec.machine] ?? 'What it drives'; }
    if (p.spec.kind !== 'motor') return '';
    if (spot === 'motor') return p.failed ? 'Motor, burnt out' : p.stress > 0.2 ? 'Motor, getting hot!' : 'Motor, 12 V, 2 A at most';
    if (spot !== 'load') return SPOT_NAMES[spot as MachineSpot];
    return p.fit?.kg ? partName({ kind: 'weight', kg: p.fit.kg }) : p.spec.machine === 'conveyor' ? 'Conveyor belt' : 'Fan wheel';
  }
  /** What a part of the lab is doing, in words, for everybody who cannot go by colour or sound. */
  private stateOf(id: string): string {
    const p = this.bench.part(id)!, { go } = p;
    if (p.spec.kind === 'psu') return p.tripped ? ', shut down' : '';
    if (p.spec.kind === 'isolator') return p.closed ? ', on' : p.locked ? ', off and locked' : ', off';
    if (p.spec.kind === 'contactor') return p.closed ? ', pulled in' : ', let go';
    if (p.spec.kind === 'overload') return p.tripped ? ', tripped' : ', ready';
    if (go?.kind === 'engine') return go.rpm < 5 ? ', standing still' : `, ${Math.round(go.rpm / 10) * 10} rpm`;
    if (go?.kind === 'press') return `, ${go.lidded} lids on tight, ${go.loose} loose`;
    if (p.spec.kind === 'lamp') return Math.abs(this.bench.state(id).volts) > 15 ? ', lit' : ', dark';
    if (p.spec.kind === 'horn') return Math.abs(this.bench.state(id).volts) > 12 ? ', sounding' : ', quiet';
    if (p.spec.kind === 'sensor') return p.on?.[0] ? ', feels something' : ', feels nothing';
    if (p.spec.kind === 'button') return p.spec.stays ? (p.pressed ? ', on' : ', off') : p.pressed ? ', pushed' : p.spec.nc ? ', closed at rest' : '';
    if (p.spec.kind === 'plc') return p.memory ? ', running' : ', no power';
    if (go?.kind === 'belt') return `, ${go.crate} in the crate`;
    if (go?.kind === 'mixer') return go.speed > 0.3 ? ', stirring' : ', standing still';
    if (go?.kind === 'cylinder') return go.broken ? ', broken eggs' : '';
    if (go?.kind === 'gantry') return `, ${go.placed} placed, ${go.dropped} dropped`;
    if (go?.kind === 'air') return `, ${go.gauge.toFixed(1)} bar`;
    return '';
  }
  private describe(spec: PartSpec, bandsOnly = false) {
    return spec.kind === 'resistor' ? `${bandsOnly ? 'Resistor' : partName(spec)} (${colourBands(spec.ohms).join(', ')})` : partName(spec);
  }
  private terminalLabel(id: string): string {
    if (!isHole(id)) return this.views.get(partOf(id))?.terminals.find((t) => t.id === id)?.label ?? '';
    const p = this.bench.parts.find((x) => x.holes?.includes(id));
    return holeName(id) + (p ? `. ${TERMINALS[p.spec.kind][p.holes!.indexOf(id)].label}` : '');
  }

  private advice(): string {
    const h = this.hover;
    if (this.picking) return 'Scroll to choose, click to take it.';
    if (this.testing) return 'Watch closely. Stop the test whenever you like.';
    if (this.locked) return '';
    if (this.carry && h.kind === 'onto') return isSpare(this.carry.spec) ? 'Click to fit it.' : 'Click to swap the two. The new one takes over the leads.';
    if (this.carry && isSpare(this.carry.spec)) return this.floor.garage ? `Set it down on the ${this.carry.spec.kind === 'gasket' ? 'engine' : 'cylinder it is for'}. Right-click lets go.` : 'Set it down on the machine. Right-click lets go.';
    if (this.carry && this.floor.open) return 'Set it down on the one it replaces. Right-click lets go.';
    if (this.carry) return this.seat ? 'Click to plug it into the two ringed holes. Scroll to turn it.' : `Click the mat${this.bench.board ? ' or the breadboard' : ''} to put it down. Scroll to turn it, right-click lets go.`;
    if (this.treat) return this.treat.given ? '' : 'Click Mozi to give it to her. Right-click puts it back.';
    if (this.wiring && this.bench.isAir(this.wiring.from)) return h.kind === 'terminal' ? 'Click to push the hose in here.' : 'Now click the port this hose should go to. Right-click lets go.';
    if (this.wiring) return h.kind === 'terminal' ? (isHole(h.id) ? 'Click to plug in here.' : 'Click to clip on here.') : `Now click the ${this.bench.board ? 'hole or metal loop' : 'metal loop'} you want to join it to. Right-click lets go.`;
    if (this.tool === 'gauge') return h.kind === 'terminal' ? '' : this.floor.garage ? 'Hold Start for a second, then hold this to the hole under a plug: it shows the best squeeze. Right-click puts it away.' : 'Hold it to the end of a hose to read the pressure there. Right-click puts it away.';
    if (this.tool === 'clamp') return 'Hold it over a lead to read the current in it. Right-click puts it away.';
    if (this.tool !== 'hands') return `Click a ${this.bench.board ? 'hole or metal loop' : 'metal loop'} to touch it with the ${this.tool} probe. Right-click puts it away.`;
    switch (h.kind) {
      case 'terminal': if (!isHole(h.id) && this.clipped(h.id)) return `Click to start another ${this.bench.isAir(h.id) ? 'hose' : 'lead'}. Right-click takes the marked one off.`; if (this.bench.isAir(h.id)) return 'Click to start a hose here.'; return isHole(h.id) ? (this.bench.takenHoles().has(h.id) ? 'Something is plugged in here. Right-click pulls out a wire.' : 'Click to start a wire here.') : 'Click to start a lead here.';
      case 'bin': return 'Click to take one.';
      case 'place': return 'Click to walk over there.';
      case 'lock': return this.bench.part(h.id)!.locked ? 'Click to take it off.' : this.bench.part(h.id)!.closed ? 'It fits once the isolator is off.' : 'Click to lock the isolator.';
      case 'knob': return 'Click for more, right-click for less.';
      case 'can': return 'Click to slide it in or out.';
      case 'part': { const s = this.bench.part(h.id)!.spec; if (s.kind === 'button') return s.stays ? 'Click to turn it on or off.' : this.bench.part(h.id)!.pressed && !this.press ? 'Click to let it go.' : 'Hold the mouse button to push it. Right-click keeps it pushed.'; if (s.kind === 'plc') return this.floor.open ? 'Click to open its program.' : 'Click to open its program. Drag to move it.'; if (s.kind === 'isolator') return `Click${this.hud.orKey('switch')} to turn it ${this.bench.part(h.id)!.closed ? 'off' : 'on'}.`; if (s.kind === 'contactor' && this.floor.open) return 'Hold the mouse button to push it in by hand.'; if (this.bolted(h.id)) return ''; if (this.stays(s)) return 'Drag to move it.'; }
      return this.bench.part(h.id)?.spec.kind === 'motor' ? 'Drag to move it.' : this.bench.part(h.id)?.spec.kind === 'switch' ? `Click${this.hud.orKey('switch')} to flip it. Drag to move it.` : 'Click to pick it up, right-click to bin it.';
      case 'spot': if (isEngine(this.bench.part(h.id)!)) return h.spot === 'cam' ? 'Click to turn it a tooth forward, right-click for a tooth back. Ignition off first.' : h.spot.startsWith('coil') ? `Click to ${this.bench.part(h.id)!.off?.includes(cylinderOf(h.spot)) ? 'push it back on' : 'pull it off'}. That is fine while it runs.` : h.spot.startsWith('plug') ? 'Click to take it out and look at it. The engine has to stand still.' : 'Click to listen to it while the engine runs.'; return h.spot === 'screw' ? 'Click to tighten the belt, right-click to loosen it.' : h.spot === 'jam' ? 'Click to pull it out.' : h.spot === 'motor' && this.bench.part(h.id)?.failed ? 'Click to fit a new motor.' : 'Click to feel it. Switch off first.';
      case 'gate': return 'Click to open or close this switch.';
      case 'wire': return this.hud.keys.colour ? `Right-click to unclip it. ${keyName(this.hud.keys.colour)} and the wheel change its colour.` : 'Right-click to unclip it.';
      case 'probe': return 'Click to pick up this probe.';
      case 'meter': return 'Click a symbol to turn the dial there. Scroll to look closer.';
      case 'ticket': return 'Click to read the ticket.';
      case 'notes': return 'Click to open your notebook.';
      case 'cat': return this.petting ? '' : `Click${this.hud.orKey('pet')} to pet Mozi.`;
      case 'treats': return 'Click to take a treat.';
    }
    if (this.lesson) return '';
    if (this.floor.far) return this.report ? 'Job done. Write the report when you are ready.' : 'Click where you want to go.';
    if (this.report) return 'Job done. Write the report when you are ready.';
    if (this.works && this.undone.length) return `Still to ${this.undone[0].mode === 'watch' ? 'show' : 'measure'}: ${this.undone[0].text[0].toLowerCase()}${this.undone[0].text.slice(1)}.`;
    if (!forMachine(this.job.goal) && !forLab(this.job.goal) && !this.bench.parts.some((p) => p.spec.kind === 'led')) return 'Take an LED from the shelf at the back.';
    if (this.bench.wires.length === 0) return 'Click a metal loop, then another, to clip a lead between them.';
    return this.celebrated ? '' : forLab(this.job.goal) ? this.floor.garage && !mainOn(this.bench) ? 'The ignition is off, so you can work on it. Turn it on to try it.' : this.floor.open && !mainOn(this.bench) ? (this.bench.parts.some((p) => p.locked) ? (this.tested ? 'Safe to touch. Take the padlock off when you are done.' : 'Locked. Now measure that it is dead: V~ between two phases.') : 'Off. Hang your padlock on it before you touch anything.') : 'Try it yourself, then press Test run.' : 'Think it is ready? Flip the switch.';
  }

  // ---- control lab ----

  private covered = false;
  /** Where parts may lie. */
  private get mat() { return this.floor.open ? this.floor.plate : MAT; }
  private get desk() { return this.floor.open ? this.floor.reach : DESK; }
  private machineOf(id: string) { const p = this.bench.part(id); return p?.spec.kind === 'motor' || p?.spec.kind === 'motor3' ? p : undefined; }
  private get plc() { return this.bench.parts.find((p) => p.spec.kind === 'plc'); }
  private labButtons() { const has = (k: PartSpec['kind']) => this.job.start.parts.some((p) => p.spec.kind === k); this.hud.lab(forLab(this.job.goal), has('plc'), has('air')); }
  private shiftView() { const { isOpen, width } = this.ladder, w = isOpen ? width + 12 : 0; this.stage.aside = w; this.hud.programOpen(isOpen, w); this.covered = false; }
  private toggleProgram(open = !this.ladder.isOpen) {
    const { plc } = this;
    if (!plc || this.lesson || !this.started) return;
    if (!open) { this.ladder.close(); return; }
    if (this.ladder.isOpen) return;
    this.ladder.open(plc.program ?? [], this.job.names ?? {}, toolsFor(plcPrograms(this.job)));
    this.sound.pick(); this.shiftView();
  }
  private loadProgram(program: Rung[]) {
    const { plc } = this;
    if (!plc || this.testing) return;
    this.bench.load(plc.id, program);
    this.sound.relay(true); this.note('Loaded. The PLC starts again from the beginning.');
    this.sync();
  }

  /** Works all the buttons in the order of the job, in front of everybody. */
  private testRun() {
    if (this.testing) { this.endTest(null); this.note('Test stopped.'); return; }
    const { goal } = this.job;
    if (!forLab(goal) || this.locked || this.lesson || this.hud.modalOpen) return;
    if (this.ladder.changed && this.ladder.isOpen) { this.note('Your changes are not in the PLC yet. Load them first, or drop them.'); this.sound.unclip(); return; }
    if (this.floor.open) {
      const main = this.bench.parts.find(isMain)!;
      if (!main.closed) { this.note(this.floor.garage ? 'Turn the ignition on, then test.' : main.locked ? 'Your padlock is still on the isolator. Take it off, switch on, then test.' : 'The isolator is off. Switch it on, then test.'); this.sound.unclip(); return; }
      this.ladder.close(); this.stage.zoom = 0; this.floor.go('hall');
    }
    this.setTool('hands'); this.hud.hush(); this.fingersOff();
    this.flipToken++; this.brokeSinceFlip = false;
    this.testing = new TestRun(this.bench, goal.script);
    this.locked = true;
    this.sound.clack();
    this.professor.react('tense', 1.5);
  }
  private fingersOff() { for (const p of this.bench.parts) if (p.spec.kind === 'button' && !p.spec.stays && p.pressed) this.bench.press(p.id, false); }
  private runTest(dt: number) {
    // Small, even steps: a slow computer must not fail anybody's timer.
    const n = Math.max(1, Math.ceil(dt / 0.02)), run = this.testing!, { goal } = this.job;
    for (let i = 0; i < n && !run.done; i++) {
      for (const e of this.bench.tick(dt / n)) this.onFailure(e);
      if (this.testing !== run) return;
      const before = run.act;
      run.step(dt / n);
      if (run.act !== before && run.act && !('see' in run.act) && !('wait' in run.act)) this.sound.dial();
    }
    if (run.done) this.endTest(run); else this.hud.testing({ words: run.words, step: run.steps, steps: forLab(goal) ? goal.script.length : 1 });
  }
  private endTest(run: TestRun | null) {
    this.testing = null; this.locked = false; this.hud.testing(null);
    this.fingersOff();
    if (run) this.reactToResult(run.failed ? { passed: false, problem: 'lab', text: run.failed.text } : { passed: true, problem: null, text: '' });
  }

  private get onTime() { const { minutes } = this.job; return !!minutes && !this.hud.settings.relaxed && this.clock <= minutes * 60; }
  /** Loose deadlines: early pays a little, late costs nothing. Reading and testing are free. */
  private updateDeadline(dt: number) {
    const { minutes } = this.job, { shift } = this;
    this.hud.tickets(shift && !this.lesson && !this.demo ? shift.left : null);
    if (shift) {
      this.linkUp();
      const { relaxed } = this.hud.settings, stopped = !this.started || !!this.lesson || !!this.demo, waits = this.hud.modalOpen || !!this.testing;
      this.floor.gone = !stopped && (shift.over || (!relaxed && !shift.onTime));
      if (!stopped && !waits && !this.locked) { const ready = shift.help(dt); if (ready !== null) this.helped(ready); }
      const { helpLeft } = shift, hers = helpLeft ? ` Jette needs ${clockText(helpLeft)} more.` : '';
      if (stopped || relaxed || !shift.left) { this.hud.deadline(!stopped && hers ? hers.trim() : null); return; }
      if (!waits) shift.tick(dt);
      const left = Math.ceil(shift.job.minutes! * 60 - shift.clock);
      this.hud.deadline(`${left > 0 ? `The ship leaves in ${clockText(left)}` : 'The ship has left'}. Standing still: ${shift.perMinute} € a minute, ${shift.lost} € so far.${hers}`, left <= 60);
      return;
    }
    if (!this.started || !minutes || this.lesson || this.demo || this.celebrated || this.hud.settings.relaxed) { this.hud.deadline(null); return; }
    if (!this.hud.modalOpen && !this.testing) this.clock += dt;
    if (this.floor.open) {
      const s = Math.floor(this.clock), cost = downtime(this.job, s);
      this.hud.deadline(`${this.floor.garage ? 'Delivery waiting' : 'Line standing'} for ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}. ${Math.floor((s * DOWNTIME.jars) / 60)} jars missed${cost ? `, ${cost} € off your fee` : ''}.`, s > minutes * 60);
      return;
    }
    const left = Math.ceil(minutes * 60 - this.clock);
    this.hud.deadline(left > 0 ? `Tilo said ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Past the deadline. Tilo has already moved it.', left <= 0);
  }

  private labWas = new Map<string, string>();
  /** Clicks, hisses and small disasters of the control lab. */
  private updateLab(dt: number) {
    const { bench } = this;
    let horn = false, pump = false, leak = 0;
    for (const p of bench.parts) {
      const { go, spec } = p, at = () => this.views.get(p.id)!.group.position.clone().setY(1);
      const news = (key: string, value: string, run: (was: string) => void) => { const k = `${p.id}.${key}`, was = this.labWas.get(k); this.labWas.set(k, value); if (was !== undefined && was !== value && this.started) run(was); };
      if (spec.kind === 'horn') horn = Math.abs(bench.state(p.id).volts) > 12;
      if (spec.kind === 'valve' || spec.kind === 'island') news('on', String(p.on), () => { this.sound.relay(true); this.sound.psst(); });
      if (spec.kind === 'contactor') news('closed', String(p.closed), () => this.sound.relay(p.closed));
      if (spec.kind === 'overload') news('tripped', String(p.tripped), () => { this.sound.clack(); if (p.tripped) { this.learn('overloadRelay'); if (!this.testing) this.note('The overload relay has let go. It resets itself once it has cooled down.'); } });
      if (go?.kind === 'press') { news('lidded', String(go.lidded), (was) => { if (go.lidded > Number(was)) this.sound.drop(); }); news('loose', String(go.loose), (was) => { if (go.loose > Number(was)) this.sound.unclip(); }); }
      if (spec.kind === 'plc') news('on', String(p.on), () => this.sound.tick());
      if (spec.kind === 'sensor') news('on', String(p.on), () => this.sound.tick());
      if (go?.kind === 'air') pump = go.pumping;
      if (go?.kind === 'belt') news('crate', String(go.crate), (was) => { if (go.crate > Number(was)) this.sound.drop(); });
      if (go?.kind === 'cylinder') {
        news('broken', String(go.broken), () => { if (go.broken) { this.sound.crack(); this.professor.react('duck', 0.7); } });
        // The chef brings the next tray once the pusher is back.
        this.freshTray = go.broken && go.rod.x < 0.02 && !this.testing ? this.freshTray + dt : 0;
        if (this.freshTray > 1) { bench.tamperPart(p.id, { go: { ...go, broken: false } }); this.note('A fresh tray of eggs. The chef is watching.'); }
      }
      if (go?.kind === 'gantry') {
        news('placed', String(go.placed), (was) => { if (go.placed > Number(was)) this.sound.drop(); });
        news('dropped', String(go.dropped), (was) => { if (go.dropped > Number(was)) { this.sound.drop(); this.sound.crack(); } });
        news('crashed', String(go.crashed), () => { if (go.crashed) { this.sound.ratchet(); this.stage.shake(0.12); this.fx.sparks(at(), 8); } });
      }
    }
    this.puff -= dt;
    for (const w of bench.wires) if (w.hose === 'leak') {
      const bar = bench.air.get(w.b) ?? 0, lead = this.leads.get(w.id);
      leak = Math.min(1, bar / 4);
      // Seen as well as heard: dust blown about where the cut is.
      if (lead && bar > 0.5 && this.puff <= 0) this.fx.smoke(lead.points[Math.floor(lead.points.length * 0.7)].clone(), 1);
    }
    if (this.puff <= 0) this.puff = 0.3;
    this.sound.labNoise(this.started && horn, this.started ? leak : 0, this.started && pump);
  }

  private countFrame(seconds: number) {
    const f = this.frames;
    f.count++; f.time += seconds; f.worst = Math.max(f.worst, seconds);
    if (f.time < 0.5) return;
    const { render } = this.stage.renderer.info;
    this.speed = document.hidden ? 0 : Math.round(f.count / f.time);
    this.hud.fps(`${this.speed} fps, slowest frame ${Math.round(f.worst * 1000)} ms, ${render.calls} draws, ${Math.round(render.triangles / 1000)}k triangles`);
    this.frames = { count: 0, time: 0, worst: 0 };
  }
}
