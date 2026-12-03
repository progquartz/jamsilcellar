"""Extract bottle silhouettes and front print from local product photography.

Python 3.10+ with Pillow and NumPy. Rebuild the selected wines:
  python scripts/prepare_bottle_photos.py --catalog dist/catalog.js --out dist/bottle-assets
Use --ids to add or refresh individual original catalog IDs.

White or nearly uniform studio backdrops work best. Every measurement is made
from the supplied photograph. Low-confidence photos keep their original
cutout without synthesizing label art, back print, capsule marks or geometry.
"""

from __future__ import annotations

import argparse
from contextlib import contextmanager
import hashlib
import json
import math
import os
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory, gettempdir
from typing import NamedTuple

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps


class Silhouette(NamedTuple):
    left: np.ndarray
    right: np.ndarray
    top: int
    bottom: int
    alpha: Image.Image
    symmetry: float
    neck_ratio: float
    background: np.ndarray


def components(mask):
    """Four-connected run-length labelling, keeping only compact run tables."""
    parents = []
    runs = []

    def find(i):
        while i != parents[i]:
            parents[i] = parents[parents[i]]
            i = parents[i]
        return i

    previous = []
    for y, line in enumerate(mask):
        padded = np.r_[False, line, False]
        transitions = np.flatnonzero(padded[:-1] != padded[1:]).reshape(-1, 2)
        current = []
        j = 0
        for a, b in transitions:
            a, b = int(a), int(b)
            while j < len(previous) and previous[j][1] <= a:
                j += 1
            k = j
            index = len(parents)
            parents.append(index)
            while k < len(previous) and previous[k][0] < b:
                linked = find(previous[k][2])
                parents[linked] = index
                k += 1
            current.append((a, b, index))
            runs.append((y, a, b, index))
        previous = current
    grouped = {}
    for y, a, b, index in runs:
        grouped.setdefault(find(index), []).append((y, a, b))
    return grouped.values()


def median_filter(values, size):
    pad = size // 2
    windows = np.lib.stride_tricks.sliding_window_view(
        np.pad(values, (pad, pad), mode="edge"), size
    )
    return np.median(windows, axis=-1)


def gaussian_line(values, sigma):
    half = max(2, int(math.ceil(3 * sigma)))
    offsets = np.arange(-half, half + 1)
    weights = np.exp(-0.5 * (offsets / sigma) ** 2)
    kernel = weights / weights.sum()
    return np.convolve(np.pad(values, half, mode="edge"), kernel, mode="valid")


def fitted_radius(sil):
    """Suppress JPEG halos and scan-line quantisation before estimating a 3D normal."""
    widths = median_filter((sil.right - sil.left + 1) / 2, 3)
    h = len(widths) - 1
    y = np.linspace(0, 1, h + 1)
    # Wine shoulders are smooth at distances of a few photographed pixels.
    # Closure ridges and the curved heel are physically smaller features.
    broad = gaussian_line(widths, max(2, 0.013 * h))
    fine = gaussian_line(widths, max(0.8, 0.0024 * h))
    shoulder_weight = np.clip((y - 0.14) / 0.070, 0, 1) * np.clip((0.985 - y) / 0.038, 0, 1)
    radius = fine + (broad - fine) * shoulder_weight
    # Preserve the observed rounded cap and heel at their actual end planes.
    terminal_weight = np.clip(np.minimum(y, 1 - y) / 0.007, 0, 1)
    return widths + (radius - widths) * terminal_weight


def edge_coordinate(line, estimate, step, span, threshold):
    """Subpixel threshold relative to local glass/foil contrast instead of JPEG ringing."""
    offsets = np.arange(-2, min(16, max(4, round(span * 0.21))) + 1)
    at = np.clip(int(round(estimate)) + step * offsets, 0, len(line) - 1)
    signal = line[at]
    local = np.percentile(signal[2:], 77)
    crossing = np.flatnonzero(signal >= max(threshold, min(92, local * 0.36)))
    if not len(crossing):
        return estimate
    i = int(crossing[0])
    if i == 0:
        return estimate
    target = max(threshold, min(92, local * 0.36))
    blend = np.clip((target - signal[i - 1]) / max(0.1, signal[i] - signal[i - 1]), 0, 1)
    return float(at[i - 1] + blend * (at[i] - at[i - 1]))


def silhouette(photo):
    rgb = np.asarray(photo, dtype=np.float32)
    height, width, _ = rgb.shape
    margin = max(2, int(min(height, width) * 0.012))
    edge = np.concatenate(
        [
            rgb[:margin].reshape(-1, 3),
            rgb[-margin:].reshape(-1, 3),
            rgb[:, :margin].reshape(-1, 3),
            rgb[:, -margin:].reshape(-1, 3),
        ]
    )
    bg = np.median(edge, axis=0)
    edge_noise = np.percentile(np.max(abs(edge - bg), axis=1), 80)
    threshold = max(8.0, min(34.0, edge_noise * 2.3 + 4.0))
    difference = np.max(abs(rgb - bg), axis=2)
    foreground = difference > threshold
    # Join narrow white glints and one-pixel gaps at reflective neck edges.
    connected = np.asarray(Image.fromarray(foreground).filter(ImageFilter.MaxFilter(3)), dtype=bool)
    choices = []
    for group in components(connected):
        y0, y1 = group[0][0], group[-1][0]
        if y1 - y0 < height * 0.20:
            continue
        x0 = min(a for _, a, _ in group)
        x1 = max(b for _, _, b in group)
        area = sum(b - a for _, a, b in group)
        centre = 1 - min(0.8, abs((x0 + x1) / 2 - width / 2) / width)
        score = area * min(1.0, (y1 - y0) / height * 1.35) ** 2 * centre
        choices.append((score, group))
    if not choices:
        return None
    group = max(choices, key=lambda x: x[0])[1]
    left = np.full(height, width, dtype=float)
    right = np.full(height, -1, dtype=float)
    for y, a, b in group:
        left[y] = min(left[y], a + 1)
        right[y] = max(right[y], b - 2)
    good = np.flatnonzero(right - left >= 2)
    if len(good) < height * 0.25:
        return None
    top, bottom = int(good[0]), int(good[-1])
    ys = np.arange(top, bottom + 1)
    left = np.interp(ys, good, left[good])
    right = np.interp(ys, good, right[good])
    for i, y in enumerate(ys):
        span = right[i] - left[i]
        if span > 7:
            left[i] = edge_coordinate(difference[y], left[i], 1, span, threshold)
            right[i] = edge_coordinate(difference[y], right[i], -1, span, threshold)
    left = median_filter(left, 3)
    right = median_filter(right, 3)
    centres = (left + right) / 2
    widths = right - left + 1
    span = len(ys)
    # Keep curved shoulders and base ridges. A measured, slanted centre line
    # is allowed; unexplained asymmetry is a reason to use the cutout.
    fit = np.polyval(np.polyfit(ys, centres, 1), ys)
    symmetry = float(np.percentile(abs(centres - fit), 88) / (np.percentile(widths, 90) * 0.5))
    neck_ratio = float(
        np.median(widths[int(span * 0.08) : int(span * 0.18)]) / np.percentile(widths, 85)
    )
    gridx = np.arange(width)[None, :]
    edge_weight = np.clip(
        np.minimum(gridx - left[:, None] + 0.72, right[:, None] - gridx + 0.72), 0, 1
    )
    alpha = np.zeros((height, width), dtype=np.uint8)
    alpha[top : bottom + 1] = (edge_weight * 255).astype(np.uint8)
    return Silhouette(left, right, top, bottom, Image.fromarray(alpha), symmetry, neck_ratio, bg)


def sampled_strip(rgb, sil, rows, fractions):
    """Bilinear samples in per-scanline bottle coordinates, robust to lean."""
    raw_y = sil.top + rows * (sil.bottom - sil.top)
    scan = np.arange(len(sil.left))
    left = np.interp(raw_y - sil.top, scan, sil.left)
    right = np.interp(raw_y - sil.top, scan, sil.right)
    px = (left + right)[:, None] / 2 + (right - left)[:, None] * fractions[None, :] / 2
    py = np.broadcast_to(raw_y[:, None], px.shape)
    x0 = np.clip(np.floor(px).astype(int), 0, rgb.shape[1] - 1)
    x1 = np.minimum(x0 + 1, rgb.shape[1] - 1)
    y0 = np.clip(np.floor(py).astype(int), 0, rgb.shape[0] - 1)
    y1 = np.minimum(y0 + 1, rgb.shape[0] - 1)
    wx = (px - x0)[..., None]
    wy = (py - y0)[..., None]
    return ((1 - wx) * rgb[y0, x0] + wx * rgb[y0, x1]) * (1 - wy) + (
        (1 - wx) * rgb[y1, x0] + wx * rgb[y1, x1]
    ) * wy


def rolling_mean(x, start, end):
    return np.mean(x[max(0, start) : min(len(x), end)], axis=0)


def printing_bands(strip, radii):
    # Vertical changes that span most of the bottle are stronger boundary
    # evidence than the centre of a word or a narrow specular reflection.
    n = len(strip)
    edge = np.zeros(n)
    activity = np.zeros(n)
    for y in range(4, n - 4):
        above = rolling_mean(strip, y - 5, y - 1)
        below = rolling_mean(strip, y + 1, y + 5)
        d = np.sqrt(np.mean((below - above) ** 2, axis=1))
        edge[y] = (
            math.log1p(np.percentile(d, 56) / 6.0)
            + 0.48 * np.mean(d > 9)
            + 0.26 * math.log1p(np.percentile(d, 83) / 9)
        )
        fine = np.sqrt(np.mean((strip[y + 1] - strip[y - 1]) ** 2, axis=1))
        activity[y] = np.percentile(fine, 80)
    # Do not penalize dark labels merely for their low absolute contrast.
    act = np.clip(np.log1p(activity / 3.3), 0, 2.8)
    act[: int(0.29 * n)] = 0
    act[int(0.96 * n) :] = 0
    cum = np.r_[0.0, np.cumsum(act)]
    middle = strip[:, strip.shape[1] // 5 : -strip.shape[1] // 5]
    row_colour = np.median(middle, axis=1)
    before = np.stack(
        [np.median(row_colour[max(0, k - 12) : max(1, k - 3)], axis=0) for k in range(n)]
    )
    after = np.stack(
        [np.median(row_colour[min(n - 1, k + 3) : min(n, k + 13)], axis=0) for k in range(n)]
    )
    # Matching bare glass immediately above and below an interval helps
    # separate a label's real lower edge from a bright heel or an embossed punt.
    flank_difference = np.sqrt(np.mean((before[:, None, :] - after[None, :, :]) ** 2, axis=2))
    flank_agreement = np.exp(-flank_difference / 34.0)

    def avg(a, b):
        a = max(0, a)
        b = min(n, b)
        return (cum[b] - cum[a]) / max(1, b - a)

    best = (-float("inf"), 0, 0)
    minimum = max(17, int(0.09 * n))
    for a in range(int(0.30 * n), int(0.82 * n)):
        if radii[a] < np.max(radii) * 0.58:
            continue
        for b in range(a + minimum, min(int(0.968 * n), a + int(0.61 * n))):
            span = (b - a) / n
            c = (b + a) / (2 * n)
            inside = avg(a + 2, b - 2)
            outside = (avg(a - 12, a - 3) + avg(b + 3, b + 13)) / 2
            density = np.clip(inside - outside, -1, 1.4)
            captured = (cum[b] - cum[a]) / max(1.0, cum[-1])
            balance = 0.77 * min(edge[a], edge[b]) + 0.21 * max(edge[a], edge[b])
            score = balance + 1.55 * density + 1.22 * captured + 0.28 * (edge[a] + edge[b])
            score += 1.68 * flank_agreement[a, b]
            score -= 1.0 * max(0, 0.17 - span) + 1.55 * max(0, span - 0.49) + 0.74 * abs(c - 0.66)
            if score > best[0]:
                best = (float(score), a, b)
    _, a, b = best
    cap_colour = np.median(strip[int(0.032 * n) : int(0.105 * n)], axis=(0, 1))
    cap_chroma = cap_colour - np.mean(cap_colour)
    chroma = row_colour - np.mean(row_colour, axis=1, keepdims=True)
    cap_dist = (
        np.sqrt(np.mean((chroma - cap_chroma) ** 2, axis=1))
        + np.abs(np.mean(row_colour, axis=1) - np.mean(cap_colour)) * 0.22
    )
    cap_end = min(int(0.69 * n), max(int(0.13 * n), a - 5))
    neck_width = np.median(radii[int(0.065 * n) : int(0.15 * n)])
    coloured = np.sqrt(np.mean(cap_chroma**2))
    choices = []
    for y in range(max(8, int(0.055 * n)), cap_end):
        before = np.mean(cap_dist[max(2, y - 8) : y])
        after = np.mean(cap_dist[y : min(n, y + 10)])
        colour_shift = after - before
        if radii[y] > neck_width * 1.48 and (coloured < 14 or colour_shift < 10):
            continue
        score = (
            edge[y]
            + 0.073 * np.clip(colour_shift, -28, 65)
            - 0.009 * min(70, before)
            - 0.73 * abs(y / n - 0.16)
        )
        choices.append((score, y))
    cy = max(choices)[1] if choices else int(0.13 * n)
    return dict(
        top=a / (n - 1),
        bottom=b / (n - 1),
        cap=cy / (n - 1),
        confidence=float(best[0]),
        boundary=min(float(edge[a]), float(edge[b])),
        detail=avg(a, b),
        activity=act,
        edges=edge,
    )


def simplify(points, tolerance):
    if len(points) < 3:
        return points
    ax, ay = points[0]
    bx, by = points[-1]
    # Low error in radius, preserving local heel, shoulder and rim shape.
    mid = max(
        range(1, len(points) - 1),
        key=lambda i: abs(points[i][1] - (ay + (by - ay) * (points[i][0] - ax) / (bx - ax))),
    )
    x, y = points[mid]
    error = abs(y - (ay + (by - ay) * (x - ax) / (bx - ax)))
    if error <= tolerance:
        return [points[0], points[-1]]
    return simplify(points[: mid + 1], tolerance)[:-1] + simplify(points[mid:], tolerance)


def rgbhex(rgb):
    return "#" + "".join(f"{int(np.clip(round(v),0,255)):02x}" for v in rgb)


def unwrap(rgb, sil, top, bottom, half_angle, height):
    # The horizontal coordinate is the sine of the visible cylinder angle.
    # These measured scan lines also follow non-cylindrical shoulders and wax.
    rows = np.linspace(top, bottom, height)
    width = max(
        64,
        round(
            (np.median(sil.right - sil.left) * half_angle)
            / (sil.bottom - sil.top)
            / (bottom - top)
            * height
        ),
    )
    width = min(640, width)
    theta = np.linspace(-half_angle, half_angle, width)
    raw = sampled_strip(rgb, sil, rows, np.sin(theta))
    return np.clip(raw, 0, 255).astype(np.uint8), rows, theta


def write_surface(rgb, sil, bands, output, id, original):
    n = 230
    h = sil.bottom - sil.top
    radius = fitted_radius(sil)
    outline = [[float(1 - i / h), float(radius[i] / h)] for i in range(len(radius) - 1, -1, -1)]
    reduced = simplify(outline, max(0.43 / h, 0.00065))
    under = bands["bottom"]
    above = bands["top"]
    cap = bands["cap"]
    pad = min(0.025, max(0.012, (under - above) * 0.055))
    start = max(0.02, above - pad)
    end = min(0.995, under + pad)
    half = math.radians(82)
    label_h = max(80, min(400, round((end - start) * h * 1.22)))
    patch, rows, theta = unwrap(rgb, sil, start, end, half, label_h)
    # Isolate the *actual* footprint of printed material from bare glass.
    # Sample unlabelled strips in the corresponding cylindrical coordinates
    # on either side. Filling each row's ink envelope keeps light text holes
    # inside paper and wraps irregular paper edges as seen in the original.
    above_rgb = sampled_strip(
        rgb,
        sil,
        np.linspace(max(0.002, start - 0.037), max(0.006, start - 0.004), 8),
        np.sin(theta),
    )
    below_rgb = sampled_strip(
        rgb, sil, np.linspace(min(0.987, end + 0.004), min(0.997, end + 0.031), 8), np.sin(theta)
    )
    sup = np.median(above_rgb, axis=0)
    inf = np.median(below_rgb, axis=0)
    frac = np.linspace(0, 1, label_h)[:, None, None]
    prediction = (1 - frac) * sup + frac * inf
    delta = np.sqrt(np.mean((patch - prediction) ** 2, axis=2))
    variance = np.median(np.abs(above_rgb - sup), axis=(0, 2)) + np.median(
        np.abs(below_rgb - inf), axis=(0, 2)
    )
    binary = (delta > np.clip(7 + variance * 0.7, 8, 25)).astype(np.uint8) * 255
    binary = np.array(Image.fromarray(binary).filter(ImageFilter.MedianFilter(3)))
    wf = binary.shape[1]
    inside = (rows >= above + pad * 0.32) & (rows <= under - pad * 0.32)
    for i in range(label_h):
        xs = np.flatnonzero(binary[i, 1:-1] > 0) + 1
        if xs.size >= wf * 0.13:
            x0 = int(np.percentile(xs, 2))
            x1 = int(np.percentile(xs, 98))
            if x1 > x0:
                binary[i, x0 : x1 + 1] = 255
        if inside[i] and xs.size >= wf * 0.18:
            binary[i, wf // 2 - 2 : wf // 2 + 3] = 255
    alpha = np.array(Image.fromarray(binary).filter(ImageFilter.GaussianBlur(0.75)), dtype=float)
    # Feather the photographed angular ends before blending with the
    # measured material on the unphotographed back of the model.
    xfade = np.minimum(np.linspace(0, 1, wf), np.linspace(1, 0, wf))
    yfade = np.minimum(np.linspace(0, 1, label_h), np.linspace(1, 0, label_h))
    alpha *= np.minimum(1, xfade / 0.043)[None, :] * np.minimum(1, yfade / 0.047)[:, None]
    coverage = float(np.mean(alpha[inside] > 0.5 * 255)) if np.any(inside) else 0
    label = Image.fromarray(np.dstack([patch, np.clip(alpha, 0, 255).astype(np.uint8)]))
    label.save(
        output / "labels" / (id + ".webp"),
        "WEBP",
        quality=96,
        alpha_quality=100,
        method=4,
        exact=True,
    )

    # The capsule is another photographic front surface, including any
    # producer lettering or wax folds already present in the source image.
    neck_end = min(0.57, max(0.07, cap + 0.012))
    neck, nrows, ntheta = unwrap(
        rgb, sil, 0, neck_end, math.radians(81), max(48, min(250, int(neck_end * h * 1.15)))
    )
    nw = neck.shape[1]
    nh = neck.shape[0]
    x = np.minimum(np.linspace(0, 1, nw), np.linspace(1, 0, nw))
    fade = np.minimum(1, x / 0.07)[None, :] * np.clip((neck_end - nrows) / 0.014, 0, 1)[:, None]
    nx = Image.fromarray(np.dstack([neck, (fade * 255).astype(np.uint8)]))
    nx.save(
        output / "labels" / (id + "-neck.webp"),
        "WEBP",
        quality=94,
        alpha_quality=100,
        method=4,
        exact=True,
    )

    # Keep photographed secondary art (neck medals, engraving, and printing
    # directly on glass) outside the main print. It also retains the true
    # colour of translucent glass on the near side. The angular fade hands
    # unobserved sides to the physical glass material, never a mirrored label.
    front, front_rows, front_theta = unwrap(
        rgb, sil, 0, 1, math.radians(84), min(700, max(90, h + 1))
    )
    angular = np.clip((np.deg2rad(84) - np.abs(front_theta)) / np.deg2rad(17), 0, 1)
    vertical = np.clip(np.minimum(front_rows, 1 - front_rows) / 0.004, 0, 1)
    opacity = (241 * vertical[:, None] * angular[None, :]).astype(np.uint8)
    surface = Image.fromarray(np.dstack([front, opacity]))
    surface.save(
        output / "labels" / (id + "-surface.webp"),
        "WEBP",
        quality=96,
        alpha_quality=100,
        method=4,
        exact=True,
    )

    positions = np.linspace(0, 1, n)
    strip = sampled_strip(rgb, sil, positions, np.linspace(-0.78, 0.78, 45))
    widths = np.interp(positions, np.linspace(0, 1, len(radius)), radius)
    available = (
        (positions > max(0.27, cap + 0.035))
        & (positions < 0.95)
        & ((positions < start - 0.025) | (positions > end + 0.025))
        & (widths > 0.54 * np.max(radius))
    )
    if np.sum(available) < 2:
        available = (positions > cap + 0.025) & (positions < max(cap + 0.06, start - 0.006))
    reference = strip[available] if np.any(available) else strip[int(0.42 * n) : int(0.49 * n)]
    pixels = reference.reshape(-1, 3)
    brightness = np.mean(pixels, axis=1)
    qlo, qhi = np.percentile(brightness, [22, 68])
    bodycolor = np.median(pixels[(brightness >= qlo) & (brightness <= qhi)], axis=0)
    cappx = strip[(positions > 0.022) & (positions < max(0.06, cap - 0.01))].reshape(-1, 3)
    capcolor = np.median(cappx, axis=0)
    neckr = float(radius[int(min(0.30, cap) * len(radius))] / h)
    mode = (
        "lathe"
        if (
            h >= 185
            and 0.11 <= 2 * np.max(radius) / h <= 0.49
            and sil.symmetry < 0.20
            and sil.neck_ratio < 0.78
            and bands["confidence"] >= 3.00
            and bands["boundary"] > 0.42
            and coverage > 0.37
        )
        else "photo"
    )
    return dict(
        mode=mode,
        photo="bottle-assets/bottles/" + id + ".webp",
        ratio=round(float(2 * np.max(radius) / h), 5),
        outline=[[round(a, 5), round(b, 5)] for a, b in reduced],
        glass=rgbhex(bodycolor),
        capsule=rgbhex(capcolor),
        capFrom=round(1 - cap, 5),
        neckRadius=round(neckr, 5),
        label=dict(
            src="bottle-assets/labels/" + id + ".webp",
            bottom=round(1 - end, 5),
            top=round(1 - start, 5),
            arc=164,
        ),
        neck=dict(
            src="bottle-assets/labels/" + id + "-neck.webp", bottom=round(1 - neck_end, 5), top=1, arc=162
        ),
        surface=dict(src="bottle-assets/labels/" + id + "-surface.webp", bottom=0, top=1, arc=168),
        confidence=dict(
            boundary=round(bands["boundary"], 2),
            score=round(bands["confidence"], 2),
            coverage=round(coverage, 3),
            axisDeviation=round(sil.symmetry, 3),
        ),
        sourceId=original,
    )


def extract(src, id, original, output, debug=None):
    with Image.open(src) as raw:
        frame = ImageOps.exif_transpose(raw).convert("RGBA")
        background = Image.new("RGBA", frame.size, "white")
        background.alpha_composite(frame)
        photo = background.convert("RGB")
    source_size = list(photo.size)
    photo.thumbnail((1400, 1400), Image.Resampling.LANCZOS)
    rgb = np.asarray(photo, dtype=np.float32)
    sil = silhouette(photo)
    if sil is None:
        photo.save(output / "bottles" / (id + ".webp"), "WEBP", quality=92, method=4)
        return dict(
            mode="photo",
            photo="bottle-assets/bottles/" + id + ".webp",
            ratio=photo.width / photo.height,
            sourceId=original,
            sourcePixels=source_size,
            confidence={"reason": "윤곽 분리 불확실"},
        )
    cut = photo.copy()
    cut.putalpha(sil.alpha)
    bounds = sil.alpha.getbbox()
    cut = cut.crop(bounds)
    cut.save(
        output / "bottles" / (id + ".webp"),
        "WEBP",
        quality=96,
        alpha_quality=100,
        method=4,
        exact=True,
    )
    t = np.linspace(0, 1, 230)
    strip = sampled_strip(rgb, sil, t, np.linspace(-0.83, 0.83, 85))
    radii = np.interp(t, np.linspace(0, 1, len(sil.left)), (sil.right - sil.left) / 2)
    bands = printing_bands(strip, radii)
    out = write_surface(rgb, sil, bands, output, id, original)
    out["sourcePixels"] = source_size
    if debug:
        debug.mkdir(exist_ok=True, parents=True)
        draw = ImageDraw.Draw(photo)
        for k, c in [("top", "#e92465"), ("bottom", "#1778d0"), ("cap", "#00a183")]:
            y = sil.top + (sil.bottom - sil.top) * bands[k]
            krow = int(y) - sil.top
            draw.line((sil.left[krow] - 13, y, sil.right[krow] + 13, y), fill=c, width=2)
        photo.crop(
            (
                max(0, bounds[0] - 13),
                max(0, bounds[1] - 3),
                min(photo.width, bounds[2] + 13),
                min(photo.height, bounds[3] + 3),
            )
        ).save(debug / (id + ".png"))
    return out


@contextmanager
def manifest_lock(output):
    """Coordinate concurrent import processes without leaving served lock files."""
    key = os.path.normcase(str(output.resolve())).encode("utf-8")
    lock_path = Path(gettempdir()) / ("cellar-label-" + hashlib.sha256(key).hexdigest() + ".lock")
    with lock_path.open("a+b") as lock:
        if lock.tell() == 0:
            lock.write(b"\0")
            lock.flush()
        lock.seek(0)
        if os.name == "nt":
            import msvcrt

            msvcrt.locking(lock.fileno(), msvcrt.LK_LOCK, 1)
            try:
                yield
            finally:
                lock.seek(0)
                msvcrt.locking(lock.fileno(), msvcrt.LK_UNLCK, 1)
        else:
            import fcntl

            fcntl.flock(lock.fileno(), fcntl.LOCK_EX)
            try:
                yield
            finally:
                fcntl.flock(lock.fileno(), fcntl.LOCK_UN)


def commit_import(output, staged, updates):
    """Publish complete assets, then the merged manifest. Restore old files on failure."""
    with manifest_lock(output):
        manifest = output / "profiles.json"
        existing = json.loads(manifest.read_text(encoding="utf-8")) if manifest.exists() else {}
        if not isinstance(existing, dict):
            raise ValueError(f"Invalid profile manifest: {manifest}")
        existing.update(updates)
        (staged / "profiles.json").write_text(
            json.dumps(existing, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8"
        )
        changes = sorted(p.relative_to(staged) for p in staged.glob("*/*.webp"))
        changes.append(Path("profiles.json"))
        backup = staged.parent / "previous"
        backup.mkdir()
        replaced = []
        for name in changes:
            target = output / name
            target.parent.mkdir(parents=True, exist_ok=True)
            if target.exists():
                saved = backup / name
                saved.parent.mkdir(parents=True, exist_ok=True)
                try:
                    os.link(target, saved)
                except OSError:
                    shutil.copy2(target, saved)
        try:
            for name in changes:
                os.replace(staged / name, output / name)
                replaced.append(name)
        except BaseException:
            for name in reversed(replaced):
                saved = backup / name
                if saved.exists():
                    os.replace(saved, output / name)
                else:
                    (output / name).unlink(missing_ok=True)
            raise


def main():
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument(
        "--catalog", type=Path, required=True, help="Original catalog.js or a JSON wine array."
    )
    parser.add_argument(
        "--image-root",
        type=Path,
        help="Base for local catalog image paths; defaults to catalog directory.",
    )
    parser.add_argument(
        "--out", type=Path, required=True, help="Destination for the curated bottle assets."
    )
    parser.add_argument(
        "--ids",
        nargs="+",
        help="Source IDs to import. By default, refresh the current curated profiles.json keys.",
    )
    parser.add_argument(
        "--debug", type=Path, help="Optional directory for boundary inspection images."
    )
    opt = parser.parse_args()
    raw = opt.catalog.read_text(encoding="utf-8-sig").strip()
    if not raw.startswith("["):
        raw = raw.split("=", 1)[1].rstrip().rstrip(";")
    wines = {str(w["id"]): w for w in json.loads(raw)}
    image_root = (opt.image_root or opt.catalog.parent).resolve()
    original_ids = opt.ids
    if not original_ids:
        manifest = opt.out / "profiles.json"
        if not manifest.is_file():
            parser.error("Provide --ids to create a new curated bottle asset set.")
        current = json.loads(manifest.read_text(encoding="utf-8-sig"))
        if not isinstance(current, dict) or not current:
            parser.error("profiles.json must be a non-empty object keyed by original catalog ID.")
        original_ids = list(current)
    opt.out.mkdir(exist_ok=True, parents=True)
    with TemporaryDirectory(prefix=".cellar-import-", dir=opt.out.parent) as directory:
        staged = Path(directory) / "new"
        for name in ("bottles", "labels"):
            (staged / name).mkdir(exist_ok=True, parents=True)
        results = {}
        for original in dict.fromkeys(original_ids):
            wine = wines[original]
            url = str(wine.get("img") or "")
            if "://" in url:
                raise ValueError(f"{original}: local source photo required")
            src = (image_root / url).resolve()
            if not src.is_relative_to(image_root) or not src.is_file():
                raise ValueError(f"{original}: invalid local image path")
            public = original
            if not all(ch.isascii() and (ch.isalnum() or ch in "-_") for ch in public):
                raise ValueError("Invalid source ID")
            results[public] = extract(src, public, original, staged, opt.debug)
            p = results[public]
            print(public, p["mode"], p.get("confidence"), flush=True)
        commit_import(opt.out, staged, results)


if __name__ == "__main__":
    main()
