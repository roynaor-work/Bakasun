"""CC0-1.0. Orthographic CPU preview of the adapted v4 geometry."""
import numpy as np
from PIL import Image

from atlas import SIZE
from colors import encode, linear, rgb, simulate

SUPERSAMPLE = 4
ANGLES = {'front': 0, 'quarter': 30, 'back': 180}
HEIGHTS = (48, 65, 85)
WIDTH_RATIO = .49
V4_SEGMENTS = ('abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg')
FLOOR = {'soccer': '#30564e', 'hoops': '#6c4d40'}
LOOK = {0: '#ba805f', 4: '#222735', 5: '#e2ddd1', 6: '#f7f2ed',
        7: '#382920', 9: '#815b3b', 10: '#713f39', 11: '#201c1d',
        12: '#fff5dd', 13: '#b3aea4'}


def canvas_width(height):
    return round(height * WIDTH_RATIO)


def v4_active_segments(number):
    slots = [(0, number)] if number < 10 else list(zip((1, 2), divmod(number, 10)))
    return {face * 21 + slot * 7 + 'abcdefg'.index(ch) + 1
            for face in range(2) for slot, n in slots for ch in V4_SEGMENTS[n]}


def pose_maps(body, height, view, lod=0, legacy_kit=None):
    scale = SUPERSAMPLE
    width = canvas_width(height)
    shape = (height * scale, width * scale)
    depth = np.full(shape, -np.inf)
    sampled_uv = np.full((*shape, 2), -1.)
    albedo = np.zeros((*shape, 3))
    light = np.ones(shape)
    regions = np.full(shape, -1, dtype=int)
    angle = np.deg2rad(ANGLES[view])
    c, s = np.cos(angle), np.sin(angle)
    right, forward = np.array([c, 0, -s]), np.array([s, 0, c])
    palette = {r: linear(rgb(hex_color)) for r, hex_color in LOOK.items()}
    active_digits = set()
    if legacy_kit:
        primary, accent, _, number = legacy_kit
        base, trim = linear(rgb(primary)), linear(rgb(accent))
        palette.update({1: base, 2: base * .65, 3: trim, 8: trim, 14: trim})
        active_digits = v4_active_segments(number)
    for position, normals, color, region, faces, segment, uv in body.draw_parts(lod):
        pixels_per_meter = (shape[0] - .1) / body.doc['extras']['canonicalHeightMeters']
        xp = position @ right * pixels_per_meter + shape[1] / 2
        yp = (body.doc['extras']['canonicalHeightMeters'] + body.doc['extras']['canonicalFloorY'] - position[:, 1]) * pixels_per_meter
        zp = position @ forward
        normal_light = .73 + .27 * np.clip(normals @ (forward * .87 + right * -.27 + [0, .41, 0]), 0, 1)
        for face in faces:
            code = segment[face[0]]
            digit = 1 <= code <= 42
            if digit and code not in active_digits:
                continue
            x, y, z = xp[face], yp[face], zp[face]
            x0, y0 = max(0, int(np.floor(x.min()))), max(0, int(np.floor(y.min())))
            x1, y1 = min(shape[1], int(np.ceil(x.max()))), min(shape[0], int(np.ceil(y.max())))
            if x0 >= x1 or y0 >= y1:
                continue
            det = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0])
            if abs(det) < 1e-10:
                continue
            py, px = np.ogrid[y0:y1, x0:x1]
            dx, dy = px + .5 - x[0], py + .5 - y[0]
            b = ((y[2] - y[0]) * dx - (x[2] - x[0]) * dy) / det
            c_weight = ((x[1] - x[0]) * dy - (y[1] - y[0]) * dx) / det
            a = 1 - b - c_weight
            pixel_depth = a * z[0] + b * z[1] + c_weight * z[2]
            area = np.s_[y0:y1, x0:x1]
            take = (a >= 0) & (b >= 0) & (c_weight >= 0) & (pixel_depth > depth[area])
            if not take.any():
                continue
            weights = np.stack((a[take], b[take], c_weight[take]), axis=-1)
            depth[area][take] = pixel_depth[take]
            light[area][take] = weights @ normal_light[face]
            material_region = 14 if digit else int(region[face[0]])
            regions[area][take] = material_region
            if uv is None:
                sampled_uv[area][take] = -1
                tint = palette[material_region]
                albedo[area][take] = tint if legacy_kit and material_region in (1, 2, 3, 8, 14) else (weights @ color[face]) * tint
            else:
                sampled_uv[area][take] = weights @ uv[face]
    return sampled_uv, albedo, light, regions


def frame(maps, atlas, labels, sport):
    uv, albedo, light, regions = maps
    albedo = albedo.copy()
    texture = uv[..., 0] >= 0
    # Supersampling supplies texture and geometry antialiasing in each output pixel.

    semantic = np.zeros(regions.shape, dtype=np.uint8)
    torso = np.isin(regions, [1, 3])
    if texture.any():
        tx, ty = np.moveaxis(np.clip((uv[texture] * SIZE).astype(int), 0, SIZE - 1), -1, 0)
        albedo[texture] = linear(atlas[ty, tx])
        semantic[texture] = labels[ty, tx]
        semantic[~torso] = 0
    else:
        semantic[regions == 1] = 1
        semantic[regions == 14] = 3
    shaded = albedo * light[..., None]
    # Use the ground backing in the final sRGB pixel averaging.
    shaded[regions < 0] = linear(rgb(FLOOR[sport]))
    return shaded, semantic


def shrink(values):
    h, w = values.shape[:2]
    n = SUPERSAMPLE
    return values.reshape(h // n, n, w // n, n, *values.shape[2:]).mean(axis=(1, 3))


def pixels(shaded, mode):
    return np.round(shrink(encode(simulate(shaded, mode)))).astype(np.uint8)


def add_preview(sheet, origin_x, origin_y, values):
    sheet.paste(Image.fromarray(values), (origin_x, origin_y))
