import * as THREE from 'three';

/**
 * The look of the whole game in one place: colours, surfaces, light levels and fonts.
 * Change a value here and every model, label and overlay that uses it follows.
 */

// ---- type ----
export const FONT = '"Barlow Semi Condensed", sans-serif'; // printed labels and UI
export const HAND_FONT = '"Covered By Your Grace", cursive'; // anything written by a person

// ---- light ----
export const LIGHT = {
  /** Where the lamp's light comes from. Shadows on the desk point away from here. */
  lamp: new THREE.Vector3(3.6, 8.6, -4.6),
  lampAim: new THREE.Vector3(0.7, 0, 0.5),
  lampColour: 0xffc98a, lampLevel: 6.4,
  sky: 0x8fa3bd, floor: 0x40352c, fillLevel: 1.5,
  shadow: 0.62, // 0 = no shadows, 1 = black
  /** Works 2 at the harbour: tubes instead of bulbs, and the moon. */
  night: { lampColour: 0xe3ecff, sky: 0x86b0e6, floor: 0x2a3644 },
};

// ---- surfaces ----
/** gloss: strength of the highlight. shine: how tight it is. metal: 1 reflects its own colour. */
const SURFACES = {
  matte: { gloss: 0.06, shine: 8, metal: 0 },
  wood: { gloss: 0.2, shine: 20, metal: 0 },
  metal: { gloss: 0.6, shine: 38, metal: 1 },
  plastic: { gloss: 0.3, shine: 30, metal: 0 },
  paint: { gloss: 0.34, shine: 24, metal: 0 },
  cloth: { gloss: 0.02, shine: 4, metal: 0 },
  skin: { gloss: 0.13, shine: 13, metal: 0 },
  paper: { gloss: 0.02, shine: 4, metal: 0 },
  rubber: { gloss: 0.16, shine: 14, metal: 0 },
  fur: { gloss: 0.05, shine: 6, metal: 0 },
} as const;
export type Surface = keyof typeof SURFACES;
const NAMES = Object.keys(SURFACES) as Surface[];
export const surfaceId = (s: Surface) => NAMES.indexOf(s);

/** A colour and what it is made of. */
export interface Finish { colour: number; surface: Surface }
const f = (colour: number, surface: Surface): Finish => ({ colour, surface });

// ---- palette ----
/** Quiet, slightly dirty tones for everything that is only scenery. */
export const PAINT = {
  walnut: f(0x5a3a26, 'wood'), walnutDark: f(0x3a2418, 'wood'), pencil: f(0xa8843c, 'wood'), rawWood: f(0xb08b62, 'wood'),
  steel: f(0x808486, 'metal'), darkSteel: f(0x5b5f61, 'metal'), brass: f(0xb18a47, 'metal'), copper: f(0x9a5f3c, 'metal'),
  hammertone: f(0x5c6b64, 'paint'), binGrey: f(0x66707a, 'paint'), rackGreen: f(0x424d43, 'paint'), lampGreen: f(0x2f4a3e, 'paint'),
  putty: f(0x9d9478, 'paint'), oxblood: f(0x6d2f29, 'paint'), navy: f(0x2a3444, 'paint'),
  charcoal: f(0x34353a, 'plastic'), black: f(0x1e1d1f, 'plastic'), ochre: f(0xa57a2c, 'rubber'), ivory: f(0xc9bd9f, 'plastic'),
  rubber: f(0x26262a, 'rubber'), paper: f(0xd8ceb4, 'paper'), card: f(0xa48a62, 'paper'), book: f(0x34485a, 'cloth'),
  mug: f(0xb9b2a0, 'plastic'),
  // things to decorate the desk with
  cactus: f(0x4d7a48, 'rubber'), clayPot: f(0x9a5638, 'matte'), moss: f(0x3f5a40, 'cloth'), snow: f(0xd9dde0, 'matte'), gold: f(0xd2a03c, 'metal'),
  skin: f(0xb07d5d, 'skin'), knuckle: f(0x9a6349, 'skin'), nail: f(0xcfa68c, 'plastic'),
  profSkin: f(0xd6a688, 'skin'), profShade: f(0xa2735d, 'skin'), profLip: f(0x8a5548, 'skin'), hair: f(0x857d74, 'fur'), hairLight: f(0xb3ada3, 'fur'),
  // Berta: headscarf, checked shirt, dungarees
  bertaSkin: f(0xd99a78, 'skin'), bertaShade: f(0xa66a50, 'skin'), bertaLip: f(0x9a4d44, 'skin'), ginger: f(0x9c5a34, 'fur'), gingerLight: f(0xb9a08c, 'fur'),
  scarf: f(0x8a3b34, 'cloth'), scarfDark: f(0x6b2c29, 'cloth'), checked: f(0xa9573f, 'cloth'), overall: f(0x3d5068, 'cloth'), overallDark: f(0x31425a, 'cloth'),
  // Tilo: polo shirt, lanyard, sticky notes
  tiloSkin: f(0xd2a183, 'skin'), tiloShade: f(0x9c705a, 'skin'), tiloLip: f(0x94594d, 'skin'), tiloHair: f(0x4a3a2e, 'fur'), tiloHairLight: f(0x6b5540, 'fur'), polo: f(0x3f6f72, 'cloth'), poloDark: f(0x2f5558, 'cloth'),
  // Rosalinde: silk dress, hi-vis vest, pearls and a dented hard hat
  roseSkin: f(0xe0a887, 'skin'), roseShade: f(0xc08a6e, 'skin'), roseLip: f(0xa83f3c, 'skin'), roseHair: f(0x9d9b99, 'fur'), roseHairLight: f(0xd2cfc8, 'fur'), roseFrame: f(0xa8322a, 'plastic'),
  // Jette: beanie, freckles, teal jacket over a boiler suit
  jetteSkin: f(0xe6b08f, 'skin'), jetteShade: f(0xc48d6e, 'skin'), jetteLip: f(0xae5548, 'skin'), jetteHair: f(0x8a4526, 'fur'), jetteHairLight: f(0xb0653a, 'fur'),
  beanie: f(0xd0692a, 'cloth'), beanieDark: f(0xb1551f, 'cloth'), jetteJacket: f(0x2f7d7a, 'cloth'), jetteSuit: f(0x36486a, 'cloth'),
  hivis: f(0xd88a26, 'cloth'), reflector: f(0xc9ccc4, 'metal'), knit: f(0x4f7a4c, 'cloth'), trousers: f(0x36404a, 'cloth'),
  gloveLeather: f(0xa8763f, 'cloth'), gloveBlue: f(0x4f8ac9, 'rubber'), gloveGold: f(0xd9a520, 'metal'), duck: f(0xe2b62a, 'plastic'), beak: f(0xc9642a, 'plastic'), tin: f(0x8d9a9c, 'metal'),
  shirt: f(0x5f7080, 'cloth'), shirtDark: f(0x4c5b69, 'cloth'), coat: f(0xb9b5a6, 'cloth'), coatShade: f(0x98947f, 'cloth'), tie: f(0x5b2a2c, 'cloth'), collar: f(0x8b9aa6, 'cloth'),
  // Antar: old iron gears under a circuit board that has seen things
  antarGear: f(0x5f564e, 'metal'), antarSmall: f(0x3f3833, 'metal'), antarSteel: f(0x827a72, 'metal'), antarBoard: f(0x2b2420, 'matte'), antarEdge: f(0xa9793a, 'metal'), antarDark: f(0x2a2522, 'matte'),
  // Mozi: charcoal grey, not black, with soft tabby shading
  catCoat: f(0x5b5b62, 'fur'), catDark: f(0x3b3b42, 'fur'), catWhite: f(0xe4dfd4, 'fur'), catPink: f(0xd08a86, 'skin'), catEar: f(0x9a736e, 'skin'), catEye: f(0xbccb4a, 'plastic'), tongue: f(0xd4736f, 'skin'), catMouth: f(0x4a1f22, 'matte'),
  biscuit: f(0xa9743c, 'matte'), jarRim: f(0x8fa39d, 'plastic'),
} satisfies Record<string, Finish>;

/** Strong colour is kept for things that matter. */
export const SIGNAL = {
  highlight: 0xffc65a, warning: 0xd9482b,
  ledPlastic: { red: 0xc42a20, green: 0x2f9a45, blue: 0x2f5ec4, white: 0xd8d6cc },
  ledGlow: { red: 0xff1a08, green: 0x14e846, blue: 0x1c48ff, white: 0xffe9c4 },
  wire: { red: 0xc92f22, black: 0x3d3c42, yellow: 0xdca91f, green: 0x3fa653, blue: 0x2f74c8, white: 0xe0dac8 },
  probe: { red: 0xc42b20, black: 0x38373d },
  band: {
    black: 0x1d1b1d, brown: 0x6d3a1c, red: 0xc42a20, orange: 0xe0701c, yellow: 0xe2bb1e, green: 0x2f8c40, blue: 0x2a5fb8,
    violet: 0x7a43b0, grey: 0x85858a, white: 0xe8e6de, gold: 0xb8892c,
  } as Record<string, number>,
  resistor: f(0xc9ab7c, 'plastic'),
  /** Electricity view: colour for 0 V, half way and a full battery. The number is always written next to it. */
  volts: [0x3f7fd0, 0xb9b2c0, 0xf07a2c],
};
const low = new THREE.Color(SIGNAL.volts[0]), mid = new THREE.Color(SIGNAL.volts[1]), high = new THREE.Color(SIGNAL.volts[2]);
export function voltColour(volts: number, full = 9, out = new THREE.Color()): THREE.Color {
  const t = Math.max(0, Math.min(1, volts / full));
  return t < 0.5 ? out.copy(low).lerp(mid, t * 2) : out.copy(mid).lerp(high, t * 2 - 1);
}

/** Colours for flat drawings on labels, paper and the wall. */
export const PRINT = {
  ink: '#24211f', faded: '#5e574c', paper: '#d8ceb4', card: '#e2dac4', stamp: '#8c3a2c', sticky: '#c9b45a',
  mat: '#2b4437', matLine: 'rgba(196,214,186,0.17)', panel: '#2b2c30', lcd: '#93a184', lcdOff: '#6b7466', lcdInk: '#1b2117',
};

// ---- code-generated detail textures, one layer per surface ----
const SIZE = 256;
let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/** Tiling value noise with px by py cells across the texture. */
function noise(px: number, py: number) {
  const grid = Float32Array.from({ length: px * py }, rnd);
  const s = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const u = (x / SIZE) * px, v = (y / SIZE) * py;
    const i = Math.floor(u), j = Math.floor(v), a = s(u - i), b = s(v - j);
    const g = (ii: number, jj: number) => grid[(ii % px) + (jj % py) * px];
    return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b;
  };
}

function detailTextures(): THREE.DataArrayTexture {
  const data = new Uint8Array(SIZE * SIZE * 4 * NAMES.length).fill(255);
  const cloud = noise(4, 4), blotch = noise(9, 9), grit = noise(128, 128), mid = noise(30, 30);
  const grain = noise(3, 60), pores = noise(14, 128), brush = noise(2, 128), brush2 = noise(5, 90), hair = noise(22, 100);
  // Scratches: short straight strokes, drawn once and shared.
  const scratch = new Float32Array(SIZE * SIZE);
  for (let i = 0; i < 46; i++) {
    let x = rnd() * SIZE, y = rnd() * SIZE;
    const a = rnd() * 6.3, n = 10 + rnd() * 60, strength = 0.3 + rnd() * 0.7;
    for (let k = 0; k < n; k++) { x += Math.cos(a); y += Math.sin(a); scratch[((x | 0) & 255) + ((y | 0) & 255) * SIZE] = strength; }
  }
  /** Returns brightness and gloss, both 1 = unchanged. */
  const looks: Record<Surface, (x: number, y: number, i: number) => [number, number]> = {
    matte: (x, y) => [0.86 + cloud(x, y) * 0.16 + grit(x, y) * 0.12, 1],
    wood: (x, y, i) => {
      const line = Math.abs(Math.sin((grain(x, y) * 3 + y * 0.09 + cloud(x, y) * 3) * 3.1));
      return [0.62 + line * 0.3 + grain(x, y) * 0.28 - (pores(x, y) > 0.8 ? 0.2 : 0) + scratch[i] * 0.25, 0.6 + line * 0.7];
    },
    metal: (x, y, i) => [0.76 + brush(x, y) * 0.26 + brush2(x, y) * 0.16 - (blotch(x, y) > 0.68 ? 0.16 : 0) + scratch[i] * 0.35, 0.55 + brush(x, y) * 0.8],
    plastic: (x, y, i) => [0.88 + cloud(x, y) * 0.14 + grit(x, y) * 0.07 + scratch[i] * 0.32, 1.1 - blotch(x, y) * 0.7],
    paint: (x, y, i) => {
      const chip = blotch(x, y) * 0.55 + mid(x, y) * 0.55;
      return [chip > 0.915 ? 1.4 : chip > 0.895 ? 0.7 : 0.84 + cloud(x, y) * 0.2 + grit(x, y) * 0.1 + scratch[i] * 0.3, chip > 0.915 ? 1.9 : 0.6 + mid(x, y) * 0.8];
    },
    cloth: (x, y) => [0.78 + ((x >> 1) + (y >> 1)) % 2 * 0.1 + grit(x, y) * 0.12 + cloud(x, y) * 0.22, 1],
    skin: (x, y) => [0.9 + mid(x, y) * 0.09 + blotch(x, y) * 0.09 + grit(x, y) * 0.03, 0.7 + mid(x, y) * 0.6],
    paper: (x, y) => [0.86 + cloud(x, y) * 0.15 + grit(x, y) * 0.09 - (blotch(x, y) > 0.8 ? 0.1 : 0), 1],
    rubber: (x, y) => [0.84 + cloud(x, y) * 0.24 + grit(x, y) * 0.1, 0.6 + mid(x, y) * 0.7],
    fur: (x, y) => [0.66 + hair(x, y) * 0.42 + grit(y, x) * 0.14 + mid(x, y) * 0.1, 0.5 + hair(x, y)],
  };
  NAMES.forEach((name, layer) => {
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const [bright, gloss] = looks[name](x, y, x + y * SIZE), at = (layer * SIZE * SIZE + y * SIZE + x) * 4;
      data[at] = Math.max(0, Math.min(255, bright * 127));
      data[at + 1] = Math.max(0, Math.min(255, gloss * 127));
    }
  });
  const t = new THREE.DataArrayTexture(data, SIZE, SIZE, NAMES.length);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 1; t.needsUpdate = true;
  return t;
}
const details = detailTextures();
/** gloss, shine, metal per surface. Looked up per vertex: doing it per pixel is very slow on Direct3D. */
const surfaceTable = { value: NAMES.map((n) => new THREE.Vector3(SURFACES[n].gloss, SURFACES[n].shine, SURFACES[n].metal)) };

/**
 * The one material nearly everything uses. Each vertex says which surface it is, so a model
 * mixing steel, plastic and rubber is still a single draw call.
 */
export function solidMaterial(options: THREE.MeshPhongMaterialParameters = {}): THREE.MeshPhongMaterial {
  const m = new THREE.MeshPhongMaterial({ vertexColors: true, ...options });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.details = { value: details };
    shader.uniforms.surfaceTable = surfaceTable;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float surface; uniform vec3 surfaceTable[${NAMES.length}]; flat out vec4 vSurface; out vec2 vDetailUv;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurface = vec4(surface, surfaceTable[int(surface + 0.5)]); vDetailUv = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray details; flat in vec4 vSurface; in vec2 vDetailUv;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 worn = texture(details, vec3(vDetailUv, vSurface.x)).rg * 2.0;
        diffuseColor.rgb *= worn.r;`)
      .replace('#include <specularmap_fragment>', 'float specularStrength = vSurface.y * worn.g;')
      .replace('#include <lights_phong_fragment>', `#include <lights_phong_fragment>
        material.specularColor = mix(vec3(0.5), diffuseColor.rgb * 1.6, vSurface.w);
        material.specularShininess = vSurface.z;`)
      // Metal gets a painted-on room: warm from the lamp above, cool from the side.
      .replace('#include <opaque_fragment>', `if (vSurface.w > 0.5) {
          vec3 mirror = reflect(-normalize(vViewPosition), normal);
          float above = dot(mirror, normalize((viewMatrix * vec4(0.3, 1.0, -0.35, 0.0)).xyz));
          outgoingLight += diffuseColor.rgb * worn.g * (vec3(1.0, 0.76, 0.5) * smoothstep(0.35, 0.95, above) * 0.42 + vec3(0.32, 0.4, 0.5) * smoothstep(-0.2, 0.5, -mirror.x) * 0.3);
        }
        #include <opaque_fragment>`);
  };
  return m;
}
export const solid = solidMaterial();

/** The desk top: a painted map, fine grain on top, and the soft lamp shadow falling across it. */
export function deskMaterial(map: THREE.Texture, shadow: THREE.Texture): THREE.MeshPhongMaterial {
  const m = new THREE.MeshPhongMaterial({ map, specular: 0x4a4036, shininess: 16 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { details: { value: details }, fallen: { value: shadow }, dark: { value: LIGHT.shadow } });
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray details; uniform sampler2D fallen; uniform float dark;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float lit = textureLod(fallen, vMapUv, 1.4).r * 0.5 + textureLod(fallen, vMapUv, 3.0).r * 0.5;
        vec2 worn = texture(details, vec3(vMapUv * vec2(9.0, 5.6), 3.0)).rg * 2.0;
        diffuseColor.rgb *= worn.r * mix(1.0, lit, dark);`)
      .replace('#include <specularmap_fragment>', 'float specularStrength = worn.g * lit * (0.35 + 1.4 * diffuseColor.r);');
  };
  return m;
}
