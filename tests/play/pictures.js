// Development helper: close-ups of the running game, several at once.
const g = window.game;
/** A picture of what is around a point of the screen, w pixels wide. */
export const shot = (px, py, w) => {
  const r = g.stage.renderer, c = g.stage.camera, h = (w * innerHeight) / innerWidth;
  c.setViewOffset(innerWidth, innerHeight, px - w / 2, py - h / 2, w, h); g.stage.scene.updateMatrixWorld(); g.stage.render();
  const u = r.domElement.toDataURL('image/jpeg', 0.92); c.clearViewOffset(); return u;
};
/** Shows pictures over the game, or takes them away again. */
export const show = async (urls = [], across = 2) => {
  document.getElementById('shots')?.remove(); if (!urls.length) return;
  const b = document.createElement('div'), rows = Math.ceil(urls.length / across); b.id = 'shots'; b.style.cssText = 'position:fixed;inset:0;z-index:99;background:#000;display:flex;flex-wrap:wrap';
  for (const u of urls) { const i = new Image(); i.src = u; i.style.cssText = `width:${100 / across}%;height:${100 / rows}%;object-fit:contain`; b.append(i); await i.decode(); }
  document.body.append(b);
};
