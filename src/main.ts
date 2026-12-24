import '@fontsource-variable/grandstander/wght.css';
import './ui/style.css';
import { JOBS } from './content/jobs';
import { Game } from './game/game';
import { loadSettings } from './save/settings';

// Textures are painted with this font, so it has to be ready first.
await Promise.all([600, 700, 800, 900].map((w) => document.fonts.load(`${w} 20px "Grandstander Variable"`))).catch(() => {});

const game = new Game(document.getElementById('view') as HTMLCanvasElement, JOBS[0], loadSettings());
game.run();
if (import.meta.env.DEV) Object.assign(window, { game });
