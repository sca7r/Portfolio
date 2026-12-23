"""Zing and Ming for the site, step 1: the visible CAD parts in the site's striped paint, one file per link and colour.

    ../zing/.venv/bin/python tools/zing-parts.py <folder>      then: node tools/zing-glb.mjs <folder> robots/zing.glb

Reads ../mingle/demo/parts.npz (made from the CAD by mingle/demo/parts.py). One model serves both robots: the parts named
"tongue" are only Zing's and those named "socket" only Ming's; robots.js leaves out the other's and repaints Ming.
"""

import json, sys
import numpy as np

OUT = sys.argv[1]
Z = np.load("../mingle/demo/parts.npz")
JOINT = dict(base=(0, 0, 0), yoke=(0, 0, 0), arm_L=(0, 0, 0), arm_R=(0, 0, 0), steer_L=(0, 0.1575, -0.28), steer_R=(0, -0.1575, -0.28), wheel_L=(0, 0.1975, -0.37), wheel_R=(0, -0.1975, -0.37))
HEX = dict(navy="24457a", teal="1f9c9a", cream="fff0d2", amber="f8ab33", coral="ef5a45", alu="c7ccd4", black="141414", dark="404045", steel="999ea8", foam="4d4d4d", glass="8ca6bf", white="f2f2f2", led="12b76a", pcb="1a7340", tongue="c7ccd4", socket="f8ab33")
PLAIN = {"ALU": "alu", "BLACK": "black", "CHAR": "dark", "STEEL": "steel", "FOAM": "foam", "ORANGE": "amber", "PCB": "pcb", "LED": "led", "(.55,.65,.75)": "glass", "(.95,.95,.95)": "white"}      # YEL, the cables, is left out: too thin to see
BAND = ["navy", "teal", "cream", "amber", "coral"]


def cut(T, f):
    """Split the triangles where f (one value per corner) changes sign."""
    F = f(T)
    one = (F >= 0).all(1) | (F <= 0).all(1)
    out, T, F = [T[one]], T[~one], F[~one]
    if len(T):
        g = F > 0
        lone = np.where(g.sum(1) == 1, g.argmax(1), (~g).argmax(1))
        r, i = (lone[:, None] + np.arange(3)) % 3, np.arange(len(T))[:, None]
        T, F = T[i, r], F[i, r]
        a, b, c = T[:, 0], T[:, 1], T[:, 2]
        p = a + (b - a) * (F[:, 0] / (F[:, 0] - F[:, 1]))[:, None]
        q = a + (c - a) * (F[:, 0] / (F[:, 0] - F[:, 2]))[:, None]
        out += [np.stack([a, p, q], 1), np.stack([p, b, c], 1), np.stack([p, c, q], 1)]
    out = np.concatenate(out)
    return out[np.linalg.norm(np.cross(out[:, 1] - out[:, 0], out[:, 2] - out[:, 0]), axis=1) > 1e-12]


def stripes(T, f, levels, names, axis, grid):
    """Bands of colour; cut along a grid first, so that a wavy edge has corners to bend at."""
    for g in grid:
        T = cut(T, lambda t: t[..., axis] - g)
    for level in levels:
        T = cut(T, lambda t: f(t) - level)
    return T, np.array(names, dtype=object)[np.searchsorted(levels, f(T).mean(1))]


def paint(link, T):
    """The printed shells: (triangles, colour of each)."""
    if link == "base":
        leg = np.abs(T[..., 1]).min(1) > 0.128
        a, ca = stripes(T[leg], lambda t: -t[..., 2] + 0.012 * np.sin(t[..., 0] / 0.015), [0.06, 0.13, 0.205, 0.265], BAND, 0, np.arange(-0.045, 0.06, 0.012))
        b, cb = stripes(T[~leg], lambda t: np.abs(t[..., 1]), [0.052, 0.060, 0.066, 0.074, 0.080], ["navy", "amber", "navy", "cream", "navy", "coral"], 1, [0])
        return np.concatenate([a, b]), np.concatenate([ca, cb])
    if link.startswith("arm"):
        return stripes(T, lambda t: t[..., 0] + 0.007 * np.sin(t[..., 2] / 0.009), [0.13, 0.18, 0.23, 0.28], BAND, 2, np.arange(-0.03, 0.031, 0.006))
    return T, np.full(len(T), "coral" if link.startswith("steer") else "teal", dtype=object)


def wheel(T, side):
    """Black tyre, two-coloured hub."""
    R = lambda t: np.hypot(t[..., 0], t[..., 2] + 0.37)
    y = side * T[..., 1]
    flat = (np.ptp(y, axis=1) < 1e-4) & (R(T).max(1) < 0.047)
    hub = T[flat]
    for g in np.arange(-0.042, 0.043, 0.006):
        hub = cut(cut(hub, lambda t: t[..., 0] - g), lambda t: t[..., 2] + 0.37 - g)
    for r in (0.012, 0.034):
        hub = cut(hub, lambda t: R(t) - r)
    m, r = hub.mean(1), R(hub).mean(1)
    c = np.where(r > 0.034, "black", np.where(r < 0.012, "navy", np.where(m[:, 0] * (m[:, 2] + 0.37) > 0, "coral", "cream"))).astype(object)
    return np.concatenate([T[~flat], hub]), np.concatenate([np.full((~flat).sum(), "black", dtype=object), c])


key = lambda T: [t.tobytes() for t in np.round(np.sort(T.reshape(len(T), 9), axis=1), 4)]
files = []
for k in Z.files:
    who, link, word = k.split("|")
    if who != "zing" or word == "YEL":
        continue
    T = Z[k].astype(float)
    if link.startswith("wheel"):
        T, col = wheel(T, 1 if link.endswith("L") else -1)
    elif word == "SHELL":
        if link.startswith("arm"):                                       # what only Ming's arm has is the socket
            mine, hers = set(key(T)), Z[k.replace("zing", "ming")].astype(float)
            extra = hers[[q not in mine for q in key(hers)]]
            print(link, "socket:", len(extra), "triangles", extra.reshape(-1, 3).min(0).round(3), extra.reshape(-1, 3).max(0).round(3))
        T, col = paint(link, T)
        if link.startswith("arm"):
            T, col = np.concatenate([T, extra]), np.concatenate([col, np.full(len(extra), "socket", dtype=object)])
    else:
        col = np.full(len(T), "tongue" if link.startswith("arm") and word == "ALU" else PLAIN[word], dtype=object)
    for c in sorted(set(col)):
        name = f"{link}.{word}.{c}.bin".replace("(", "").replace(")", "")
        (T[col == c] - JOINT[link]).astype("<f4").tofile(f"{OUT}/{name}")
        files.append(dict(link=link, color=c, file=name))
lin = lambda x: ((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92
json.dump(dict(joint=JOINT, files=files, rgb={c: [lin(int(h[i : i + 2], 16) / 255) for i in (0, 2, 4)] for c, h in HEX.items()}), open(f"{OUT}/parts.json", "w"))
