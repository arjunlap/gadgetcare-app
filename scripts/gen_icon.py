#!/usr/bin/env python3
"""Generate the GadgetCare placeholder app icon (1024x1024 RGBA PNG).

Pure standard library (no Pillow) so it can run on any CI runner:
a dark rounded square, a white phone outline and a cyan lightning bolt.

Usage: python3 scripts/gen_icon.py [output-path]   (default: src-tauri/icons/icon.png)

Replace this placeholder later by dropping your own 1024x1024 PNG at
src-tauri/icons/icon.png and re-running `npx tauri icon src-tauri/icons/icon.png`.
"""

import os
import struct
import sys
import zlib

SIZE = 1024

BG = (16, 21, 28, 255)  # #10151c
WHITE = (237, 244, 250, 255)
ACCENT = (34, 211, 238, 255)  # #22d3ee

CORNER_R = 220.0

# Phone body (outer rounded rect) and its stroke width
PHONE = (352.0, 256.0, 672.0, 768.0)  # x0, y0, x1, y1
PHONE_R = 56.0
STROKE = 16.0

# Home indicator bar inside the phone
BAR = (432.0, 718.0, 592.0, 732.0)
BAR_R = 7.0

# Lightning bolt polygon (screen coordinates)
BOLT = [
    (556.0, 318.0),
    (428.0, 548.0),
    (502.0, 548.0),
    (462.0, 742.0),
    (614.0, 470.0),
    (532.0, 470.0),
    (572.0, 318.0),
]


def rr_sd(px: float, py: float, x0: float, y0: float, x1: float, y1: float, r: float) -> float:
    """Signed distance to a rounded rectangle (negative inside)."""
    cx = (x0 + x1) / 2.0
    cy = (y0 + y1) / 2.0
    hx = (x1 - x0) / 2.0 - r
    hy = (y1 - y0) / 2.0 - r
    qx = abs(px - cx) - hx
    qy = abs(py - cy) - hy
    ox = max(qx, 0.0)
    oy = max(qy, 0.0)
    return (ox * ox + oy * oy) ** 0.5 + min(max(qx, qy), 0.0) - r


def seg_d(px, py, ax, ay, bx, by):
    """Distance from point to segment."""
    vx = bx - ax
    vy = by - ay
    wx = px - ax
    wy = py - ay
    t = (wx * vx + wy * vy) / (vx * vx + vy * vy)
    t = 0.0 if t < 0.0 else (1.0 if t > 1.0 else t)
    dx = wx - t * vx
    dy = wy - t * vy
    return (dx * dx + dy * dy) ** 0.5


def poly_dist(px, py, pts):
    d = seg_d(px, py, pts[-1][0], pts[-1][1], pts[0][0], pts[0][1])
    for i in range(len(pts) - 1):
        d = min(d, seg_d(px, py, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]))
    return d


def poly_inside(px, py, pts):
    """Ray casting point-in-polygon."""
    inside = False
    n = len(pts)
    j = n - 1
    for i in range(n):
        xi, yi = pts[i]
        xj, yj = pts[j]
        if (yi > py) != (yj > py):
            x_int = (xj - xi) * (py - yi) / (yj - yi) + xi
            if px < x_int:
                inside = not inside
        j = i
    return inside


def cov(sd: float, aa: float = 1.5) -> float:
    """SDF value -> coverage 0..1."""
    if sd <= -aa:
        return 1.0
    if sd >= aa:
        return 0.0
    return 0.5 - sd / (2.0 * aa)


def blend(base, top, alpha):
    a = alpha
    return tuple(round(base[c] * (1.0 - a) + top[c] * a) for c in range(4))


def build_pixels():
    bx0 = min(p[0] for p in BOLT) - 4
    bx1 = max(p[0] for p in BOLT) + 4
    by0 = min(p[1] for p in BOLT) - 4
    by1 = max(p[1] for p in BOLT) + 4

    rows = []
    for y in range(SIZE):
        row = bytearray()
        row.append(0)  # PNG filter type 0
        fy = y + 0.5
        for x in range(SIZE):
            fx = x + 0.5
            px = BG

            # Rounded-square background with transparent corners
            in_corner_x = fx < CORNER_R or fx > SIZE - CORNER_R
            in_corner_y = fy < CORNER_R or fy > SIZE - CORNER_R
            if in_corner_x and in_corner_y:
                cx = CORNER_R if fx < SIZE / 2 else SIZE - CORNER_R
                cy = CORNER_R if fy < SIZE / 2 else SIZE - CORNER_R
                d = ((fx - cx) ** 2 + (fy - cy) ** 2) ** 0.5
                a = max(0.0, min(1.0, (CORNER_R - d) / 1.5 + 0.5))
                if a <= 0.0:
                    row += b"\x00\x00\x00\x00"
                    continue
                px = (16, 21, 28, round(255 * a))

            # Phone outline
            if PHONE[0] - 4 <= fx <= PHONE[2] + 4 and PHONE[1] - 4 <= fy <= PHONE[3] + 4:
                d_out = rr_sd(fx, fy, PHONE[0], PHONE[1], PHONE[2], PHONE[3], PHONE_R)
                d_in = rr_sd(
                    fx,
                    fy,
                    PHONE[0] + STROKE,
                    PHONE[1] + STROKE,
                    PHONE[2] - STROKE,
                    PHONE[3] - STROKE,
                    max(PHONE_R - STROKE, 4.0),
                )
                stroke_cov = cov(d_out) * (1.0 - cov(d_in))
                if stroke_cov > 0:
                    px = blend(px, WHITE, stroke_cov)

            # Home indicator bar
            if BAR[0] - 3 <= fx <= BAR[2] + 3 and BAR[1] - 3 <= fy <= BAR[3] + 3:
                d = rr_sd(fx, fy, BAR[0], BAR[1], BAR[2], BAR[3], BAR_R)
                c = cov(d)
                if c > 0:
                    px = blend(px, WHITE, c)

            # Cyan bolt
            if bx0 <= fx <= bx1 and by0 <= fy <= by1:
                if poly_inside(fx, fy, BOLT):
                    px = blend(px, ACCENT, 1.0)
                else:
                    d = poly_dist(fx, fy, BOLT)
                    if d < 1.0:
                        px = blend(px, ACCENT, 1.0 - d)

            row += bytes(px)
        rows.append(bytes(row))
    return b"".join(rows)


def png_chunk(tag: bytes, data: bytes) -> bytes:
    return (
        struct.pack(">I", len(data))
        + tag
        + data
        + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    )


def write_png(path: str, raw: bytes) -> None:
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    ihdr = struct.pack(">IIBBBBB", SIZE, SIZE, 8, 6, 0, 0, 0)
    payload = png_chunk(b"IHDR", ihdr) + png_chunk(b"IDAT", zlib.compress(raw, 9)) + png_chunk(
        b"IEND", b""
    )
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n" + payload)


def main() -> int:
    path = sys.argv[1] if len(sys.argv) > 1 else "src-tauri/icons/icon.png"
    raw = build_pixels()
    write_png(path, raw)
    print(f"icon written: {path} ({os.path.getsize(path)} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
