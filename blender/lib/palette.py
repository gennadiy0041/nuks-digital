"""Colours: blender/palette.json (measured on the reference) x blender/calib.json (render calibration).

calib.json stores per-material multiplicative factors in linear RGB, written by blender/tools/calibrate.py:
the material's mean colour in our render is compared with the reference colour and the albedo is nudged
so the render matches the sheet. Missing entries mean factor 1.0.
"""
import json
import os

from .core import hex_rgb, srgb_to_lin

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_pal = None
_cal = None
REGISTRY = {}   # material name -> (character, palette key) for the calibration pass


def _load():
    global _pal, _cal
    if _pal is None:
        with open(os.path.join(HERE, "palette.json"), encoding="utf-8") as f:
            _pal = json.load(f)
        p = os.path.join(HERE, "calib.json")
        _cal = {}
        if os.path.exists(p):
            with open(p, encoding="utf-8") as f:
                _cal = json.load(f)


def lin_to_srgb(c):
    c = max(0.0, min(1.0, c))
    return c * 12.92 if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055


def ref(ch, key):
    _load()
    return _pal[ch][key]


def col(ch, key, mat=None, fallback=None):
    """Calibrated albedo hex for a palette entry. `mat` registers the material for calibration."""
    _load()
    h = _pal.get(ch, {}).get(key, fallback)
    name = mat or "%s.%s" % (ch, key)
    REGISTRY[name] = (ch, key)
    k = _cal.get(name)
    if not k:
        return h
    r, g, b = (srgb_to_lin(c) for c in hex_rgb(h))
    r, g, b = r * k[0], g * k[1], b * k[2]
    return "#%02x%02x%02x" % tuple(round(lin_to_srgb(c) * 255) for c in (r, g, b))


def col_as(ch, key, as_mat):
    """Palette colour corrected with the calibration factor of another (similar) material, not registered.
    Used for colour regions painted inside another felt (face masks, chest bibs)."""
    _load()
    h = _pal[ch][key]
    k = _cal.get(as_mat)
    if not k:
        return h
    r, g, b = (srgb_to_lin(c) for c in hex_rgb(h))
    r, g, b = r * k[0], g * k[1], b * k[2]
    return "#%02x%02x%02x" % tuple(round(lin_to_srgb(c) * 255) for c in (r, g, b))
