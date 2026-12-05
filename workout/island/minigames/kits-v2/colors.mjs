// Matches the color math in kits-v1/tools/colors.py (CC0-1.0).
// Machado et al. 2009, severity 1.0. Rows act on linear sRGB, followed by gamut clipping.
// Reference: https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html
const deficiencies = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.011820, 0.042940, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.303900],
  ],
};

export const MODES = Object.freeze(['normal', 'protanopia', 'deuteranopia', 'tritanopia', 'grayscale']);
const D65 = [0.95047, 1, 1.08883];
const XYZ = [
  [0.4124564, 0.3575761, 0.1804375],
  [0.2126729, 0.7151522, 0.0721750],
  [0.0193339, 0.1191920, 0.9503041],
];
const luminanceWeights = [0.2126, 0.7152, 0.0722];
const clamp = (value) => Math.max(0, Math.min(1, value));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const srgbToLinear = (value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
const linearToSrgb = (value) => value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055;

function profile(hex, mode) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new TypeError(`Invalid sRGB color: ${hex}`);
  if (!MODES.includes(mode)) throw new TypeError(`Unknown vision mode: ${mode}`);
  const linear = [1, 3, 5].map((start) => srgbToLinear(parseInt(hex.slice(start, start + 2), 16) / 255));
  if (mode === 'normal') return linear;
  if (mode === 'grayscale') return Array(3).fill(dot(linear, luminanceWeights));
  return deficiencies[mode].map((row) => clamp(dot(row, linear)));
}

function lab(linear) {
  const cut = 6 / 29;
  const [x, y, z] = XYZ.map((row, index) => {
    const value = dot(row, linear) / D65[index];
    return value > cut ** 3 ? Math.cbrt(value) : value / (3 * cut ** 2) + 4 / 29;
  });
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

function hueDistance(first, second) {
  const [, a1, b1] = first;
  const [, a2, b2] = second;
  // Below C*ab 12 a stable visual hue is not required.
  if (Math.min(Math.hypot(a1, b1), Math.hypot(a2, b2)) < 12) return null;
  const difference = Math.abs(Math.atan2(b1, a1) - Math.atan2(b2, a2)) * 180 / Math.PI;
  return Math.min(difference, 360 - difference);
}

export function colorMetrics(hexA, hexB, mode = 'normal') {
  const first = profile(hexA, mode);
  const second = profile(hexB, mode);
  const firstLight = dot(first, luminanceWeights);
  const secondLight = dot(second, luminanceWeights);
  const firstLab = lab(first);
  const secondLab = lab(second);
  return {
    contrast: (Math.max(firstLight, secondLight) + 0.05) / (Math.min(firstLight, secondLight) + 0.05),
    deltaE: Math.hypot(...firstLab.map((component, index) => component - secondLab[index])),
    hue: hueDistance(firstLab, secondLab),
  };
}

export function simulateColor(hex, mode = 'normal') {
  return '#' + profile(hex, mode).map((channel) =>
    Math.round(clamp(linearToSrgb(channel)) * 255).toString(16).padStart(2, '0'),
  ).join('').toUpperCase();
}
