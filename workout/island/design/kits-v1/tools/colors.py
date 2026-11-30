"""CC0-1.0. sRGB, Machado (2009) severity 1, WCAG ratio and CIE76 D65."""
import numpy as np

MATRICES = {
    'protanopia': [[.152286, 1.052583, -.204868], [.114503, .786281, .099216], [-.003882, -.048116, 1.051998]],
    'deuteranopia': [[.367322, .860646, -.227968], [.280085, .672501, .047413], [-.011820, .042940, .968881]],
    'tritanopia': [[1.255528, -.076749, -.178779], [-.078411, .930809, .147602], [.004733, .691367, .303900]],
}
MODES = ('original', *MATRICES, 'gray')
LUMA = np.array([.2126, .7152, .0722])
XYZ = np.array([[.4124564, .3575761, .1804375],
                [.2126729, .7151522, .0721750],
                [.0193339, .1191920, .9503041]])
WHITE_D65 = np.array([.95047, 1., 1.08883])


def rgb(hex_color):
    return np.array(list(bytes.fromhex(hex_color.lstrip('#'))), dtype=np.uint8)


def linear(srgb):
    c = np.asarray(srgb, dtype=float) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def encode(linear_rgb):
    c = np.clip(linear_rgb, 0, 1)
    return np.round(255 * np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)).astype(np.uint8)


def simulate(linear_rgb, mode):
    if mode == 'original':
        return linear_rgb
    if mode == 'gray':
        return np.repeat((linear_rgb @ LUMA)[..., None], 3, axis=-1)
    return np.clip(linear_rgb @ np.array(MATRICES[mode]).T, 0, 1)


def lab(linear_rgb):
    xyz = linear_rgb @ XYZ.T / WHITE_D65
    d = 6 / 29
    fx, fy, fz = np.moveaxis(np.where(xyz > d ** 3, np.cbrt(xyz), xyz / (3 * d ** 2) + 4 / 29), -1, 0)
    return np.stack((116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)), axis=-1)


def compare(a, b):
    """Inputs are 8-bit sRGB. Return unrounded arrays for all modes."""
    a, b = linear(a), linear(b)
    results = {}
    for mode in MODES:
        ca, cb = simulate(a, mode), simulate(b, mode)
        ya, yb = ca @ LUMA, cb @ LUMA
        ratio = (np.maximum(ya, yb) + .05) / (np.minimum(ya, yb) + .05)
        difference = np.linalg.norm(lab(ca) - lab(cb), axis=-1)
        results[mode] = (ratio, difference)
    return results
