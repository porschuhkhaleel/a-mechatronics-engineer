import '@fontsource/barlow-semi-condensed/latin-500.css';
import '@fontsource/barlow-semi-condensed/latin-600.css';
import '@fontsource/barlow-semi-condensed/latin-700.css';
import '@fontsource/covered-by-your-grace/latin-400.css';
import './ui/style.css';
import { JOBS } from './content/jobs';
import { Game } from './game/game';
import { FONT, HAND_FONT } from './render/look';
import { loadSettings } from './save/settings';

// Textures are painted with these fonts, so they have to be ready first.
await Promise.all([...[500, 600, 700].map((w) => `${w} 20px ${FONT}`), `400 20px ${HAND_FONT}`].map((f) => document.fonts.load(f))).catch(() => {});

const began = performance.now();
const game = new Game(document.getElementById('view') as HTMLCanvasElement, JOBS[0], loadSettings());
game.run();
if (import.meta.env.DEV) Object.assign(window, { game, buildTime: performance.now() - began });
