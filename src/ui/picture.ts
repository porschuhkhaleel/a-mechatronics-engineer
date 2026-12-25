/** Longest side of a picture that is kept. It hangs on a wall across the room, and storage is small. */
const LONGEST = 1000;

/** Makes a picture from the player's computer small enough to keep. Null when the browser cannot read it. Nothing leaves this computer. */
export async function shrink(file: Blob): Promise<string | null> {
  try {
    const image = await createImageBitmap(file), scale = Math.min(1, LONGEST / Math.max(image.width, image.height)), canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale));
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#e2dac4'; g.fillRect(0, 0, canvas.width, canvas.height); // paper behind see-through pictures
    g.drawImage(image, 0, 0, canvas.width, canvas.height); image.close();
    return canvas.toDataURL('image/jpeg', 0.85);
  } catch { return null; }
}
export const toImage = (url: string) => new Promise<HTMLImageElement | null>((done) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(null); i.src = url; });
