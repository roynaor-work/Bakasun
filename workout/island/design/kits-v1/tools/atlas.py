"""CC0-1.0. Original artwork and the atlas coordinate contract."""
import numpy as np

from colors import rgb

TILE = 128
PAD = 6
SPAN = TILE - 2 * PAD
SIZE = TILE * 2
INK = ('#10121b', '#fffaf0')
PATTERNS = {
    'sash': ('אלכסון', lambda x, y: np.abs(x + 1.55 * (y - .5)) < .27),
    'yoke': ('כתפיים', lambda x, y: y < .24 + .21 * np.abs(x)),
    'rail': ('פס אנכי', lambda x, y: np.abs(x) < .33),
    'bar': ('פס לרוחב', lambda x, y: (y > .39) & (y < .69)),
    'split': ('חצי חולצה', lambda x, y: x < 0),
    'wings': ('לוחות צד', lambda x, y: np.abs(x) > .36 + .20 * y),
    'hoops': ('שני פסים', lambda x, y: ((y > .21) & (y < .39)) | ((y > .61) & (y < .79))),
    'gate': ('טריז תחתון', lambda x, y: y > .44 + .31 * np.abs(x)),
}
# Block numerals were drawn for this atlas. Each has seven scanlines.
DIGITS = (
    ('01110','11011','11011','11011','11011','11011','01110'),
    ('00110','01110','00110','00110','00110','00110','01111'),
    ('11110','00011','00011','01110','11000','11000','11111'),
    ('11110','00011','00011','01110','00011','00011','11110'),
    ('11011','11011','11011','11111','00011','00011','00011'),
    ('11111','11000','11000','11110','00011','00011','11110'),
    ('01111','11000','11000','11110','11011','11011','01110'),
    ('11111','00011','00011','00110','00110','01100','01100'),
    ('01110','11011','11011','01110','11011','11011','01110'),
    ('01110','11011','11011','01111','00011','00011','11110'),
)


def digit_mask(x, y, number):
    digits = [np.array([list(row) for row in DIGITS[int(d)]]) == '1' for d in str(number)]
    cells = np.concatenate(digits if len(digits) == 1 else [digits[0], np.zeros((7, 1), bool), digits[1]], axis=1)
    width = .84 if len(digits) == 1 else 1.35
    u, v = (x / width + .5) * cells.shape[1], (y - .23) / .55 * 7
    bounds = (u >= 0) & (u < cells.shape[1]) & (v >= 0) & (v < 7)
    return bounds & cells[np.clip(v.astype(int), 0, 6), np.clip(u.astype(int), 0, cells.shape[1] - 1)]


def texture(kit, side, baseline=False):
    primary, accent, pattern, number = kit
    axis = (np.arange(TILE) + .5 - PAD) / SPAN
    x, y = np.meshgrid(np.clip(axis * 2 - 1, -1, 1), np.clip(axis, 0, 1))
    base, panel = rgb(primary), rgb(accent)
    cloth = np.empty((SIZE, SIZE, 3), dtype=np.uint8)
    labels = np.zeros((SIZE, SIZE), dtype=np.uint8)
    motif = PATTERNS[pattern][1](x, y) if not baseline else y < .12
    digits = digit_mask(x, y, number) if not baseline else digit_mask(x * 1.6, (y - .25) * 1.7 + .24, number)
    ink = rgb(INK[side] if not baseline else '#ffffff')
    torso = np.where(motif[..., None], panel, base)
    torso[digits] = ink
    for i in range(2):
        col = slice(i * TILE, (i + 1) * TILE)
        cloth[:TILE, col] = torso
        labels[:TILE, col] = np.where(digits, 3, np.where(motif, 2, 1))
    shorts = (np.abs(x) > .66) | (y > .86)
    socks = (y < .24) | ((y > .32) & (y < .44))
    cloth[TILE:, :TILE] = np.where(shorts[..., None], panel, base)
    cloth[TILE:, TILE:] = np.where(socks[..., None], panel, base)
    return cloth, labels


def mesh_uv(position, triangles, region):
    """One UV per triangle corner. Face splits keep front and back digits readable."""
    p = position[triangles]
    x, y, _ = np.moveaxis(p, -1, 0)
    rear = p[:, :, 2].mean(axis=1) < 0
    jersey = (region == 1) | ((region == 3) & (y.mean(axis=1) >= .92))
    sock = region == 8
    u = x / .48 + .5
    u = np.where((jersey & rear)[:, None], 1 - u, u)
    v = np.where(jersey[:, None], (1.41 - y) / .50,
                 np.where(sock[:, None], (.52 - y) / .46, (.97 - y) / .43))
    tiles_x = (jersey & rear) | sock
    tiles_y = ~jersey
    u = (tiles_x[:, None] * TILE + PAD + SPAN * np.clip(u, 0, 1)) / SIZE
    v = (tiles_y[:, None] * TILE + PAD + SPAN * np.clip(v, 0, 1)) / SIZE
    return np.stack((u, v), axis=-1).astype('<f4')
