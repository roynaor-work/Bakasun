"""CC0-1.0. Orthographic CPU preview of the adapted v4 geometry."""
import numpy as np
from PIL import Image

from atlas import SIZE
from colors import encode, linear, rgb, simulate

SUPERSAMPLE = 4
ANGLES = {'front': 0, 'quarter': 30, 'back': 180}
HEIGHTS = (48, 65, 85)
WIDTH_RATIO = .60
FLOOR = {'soccer': '#30564e', 'hoops': '#6c4d40'}
LOOK = {0: '#ba805f', 4: '#222735', 5: '#e2ddd1', 6: '#f7f2ed',
        7: '#382920', 9: '#815b3b', 10: '#713f39', 11: '#201c1d',
        12: '#fff5dd', 13: '#b3aea4'}


def canvas_width(height):
    return round(height * WIDTH_RATIO)


def pose_maps(body, height, view, lod=0):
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
    for position, normals, color, region, faces, uv in body.draw_parts(lod):
        pixels_per_meter = (shape[0] - .1) / body.doc['extras']['canonicalHeightMeters']
        xp = position @ right * pixels_per_meter + shape[1] / 2
        yp = (body.doc['extras']['canonicalHeightMeters'] + body.doc['extras']['canonicalFloorY'] - position[:, 1]) * pixels_per_meter
        zp = position @ forward
        normal_light = .73 + .27 * np.clip(normals @ (forward * .87 + right * -.27 + [0, .41, 0]), 0, 1)
        for face in faces:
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
            material_region = int(region[face[0]])
            regions[area][take] = material_region
            if uv is None:
                sampled_uv[area][take] = -1
                tint = linear(rgb(LOOK.get(material_region, '#a89988')))
                albedo[area][take] = (weights @ color[face]) * tint
            else:
                sampled_uv[area][take] = weights @ uv[face]
    return sampled_uv, albedo, light, regions


def frame(maps, atlas, labels, sport):
    uv, albedo, light, regions = maps
    albedo = albedo.copy()
    texture = uv[..., 0] >= 0
    # Supersampling supplies texture and geometry antialiasing in each output pixel.
    tx, ty = np.moveaxis(np.clip((uv[texture] * SIZE).astype(int), 0, SIZE - 1), -1, 0)
    albedo[texture] = linear(atlas[ty, tx])
    semantic = np.zeros(regions.shape, dtype=np.uint8)
    torso = np.isin(regions, [1, 3])
    semantic[texture] = labels[ty, tx]
    semantic[~torso] = 0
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
