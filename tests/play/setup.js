// Development helper: the usual start of a play-through. Nothing is saved, everything is open.
Storage.prototype.setItem = () => {}; Storage.prototype.removeItem = () => {};
window.g = window.game; g.progress.lessons = ['volts', 'amps', 'resistance'];
[window.d, window.p, window.s] = await Promise.all(['drive', 'pictures', 'shift'].map((f) => import(`/tests/play/${f}.js`)));
g.enterTest();
export const said = () => document.getElementById('bubble').textContent;
