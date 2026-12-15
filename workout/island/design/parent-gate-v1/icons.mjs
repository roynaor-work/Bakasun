// Original geometric symbols, no font, sprite sheet or third-party assets.
const paths = {
  lock: '<rect x="7" y="11" width="18" height="16" rx="5"/><path d="M11 11V8a5 5 0 0 1 10 0v3M16 17v4"/>',
  family: '<circle cx="12" cy="9" r="4"/><circle cx="23" cy="15" r="3"/><path d="M4 27v-5a8 8 0 0 1 16 0v5m0-5a5 5 0 0 1 9 3v2"/>',
  close: '<path d="m9 9 14 14M23 9 9 23"/>',
  back: '<path d="m19 7-9 9 9 9M10 16h17"/>',
  check: '<path d="m7 16 6 6L26 9"/>',
  clock: '<circle cx="16" cy="16" r="11"/><path d="M16 9v7l5 3"/>',
  sun: '<circle cx="16" cy="16" r="5"/><path d="M16 2v3m0 22v3M2 16h3m22 0h3M6 6l2 2m16 16 2 2M6 26l2-2M24 8l2-2"/>',
  game: '<rect x="4" y="8" width="24" height="17" rx="7"/><path d="M9 16h7m-3.5-3.5v7M22 14v.1M24 19v.1"/>',
  seed: '<path d="M16 28V17C5 18 5 9 5 8c9 0 11 5 11 9m0 5c0-10 8-12 11-12 0 7-3 12-11 12M9 28h14"/>',
  trash: '<path d="M5 8h22M12 8V4h8v4M8 8l2 20h12l2-20M14 13v10m4-10v10"/>',
  touch: '<circle cx="16" cy="16" r="10"/><circle cx="16" cy="16" r="3"/>',
  arrow: '<path d="M16 26V6M8 14l8-8 8 8"/>',
  rotate: '<path d="M7 21a10 10 0 1 1 19-5M21 12l5 5 4-5"/>',
  empty: '<rect x="5" y="7" width="22" height="20" rx="5"/><path d="M11 17h10"/>',
};
export function icon(name, cls = '') {
  if (!Object.hasOwn(paths, name)) throw new RangeError('icon');
  return `<svg class="icon ${cls}" viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
}
