"""Bakes the single Bible world map: one mosaic of the Atlas illustrations, warped to true geography.

Needs opencv-python-headless and numpy (tooling only, the app does not use Python).
    python scripts/atlas/mundo_vivo.py <dem.npz> <work dir> [--tiles]

<dem.npz> holds open elevation data (AWS Terrain Tiles: SRTM, GMTED2010, ETOPO1) in Mercator.
Without --tiles only a preview with the real coastline in red is written, to check the fit.

Every picture gets a smooth warp (thin plate spline) from world position to its own pixels, fitted on places
whose coordinates are known plus features shared with the pictures already fitted. World frame: Mercator,
x and y from 0 to 1 over BOUNDS.
"""
import json, math, sys
from pathlib import Path
import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SOURCES = ROOT / 'media-bruta' / 'mapas'  # read only
OUT = ROOT / 'public' / 'media' / 'atlas' / 'mundo'
MEDIA = json.loads((ROOT / 'content/atlas/mapas-media.json').read_text(encoding='utf-8'))
WEST, EAST, SOUTH = 6.0, 52.4, 26.2  # SOUTH in Mercator degrees
HEIGHT = (EAST - WEST) * 9 / 16
NORTH = SOUTH + HEIGHT
W, H = 1600, 900  # control points were measured on 1600 x 900 copies
TILE, BASE = 512, 2048

mercator = lambda lat: math.degrees(math.asinh(math.tan(math.radians(lat))))
world = lambda lat, lon: ((lon - WEST) / (EAST - WEST), (NORTH - mercator(lat)) / HEIGHT)

# (x, y, lat, lon)
GEO = {
    'regiao-exodo': [
        (318, 440, 30.05, 31.23), (178, 190, 31.465, 30.365), (415, 180, 31.525, 31.845), (290, 165, 31.60, 31.10),
        (495, 228, 31.26, 32.31), (530, 465, 29.96, 32.55), (812, 858, 27.73, 34.25), (940, 538, 29.54, 34.98),
        (1035, 135, 31.765, 35.51), (1022, 215, 31.32, 35.42), (205, 552, 29.47, 30.62), (122, 218, 31.20, 29.88),
    ],
    'regiao-jordao': [
        (543, 148, 32.835, 34.965), (812, 122, 32.89, 35.60), (817, 199, 32.705, 35.575), (783, 150, 32.82, 35.515),
        (835, 155, 32.80, 35.655), (785, 594, 31.765, 35.51), (813, 598, 31.76, 35.565), (745, 782, 31.32, 35.415),
        (800, 445, 32.105, 35.535), (805, 222, 32.64, 35.565), (592, 115, 32.92, 35.07),
    ],
    'regiao-levante': [
        (538, 90, 35.69, 34.59), (288, 162, 35.10, 32.28), (362, 222, 34.57, 33.00), (360, 125, 35.40, 32.92),
        (635, 298, 33.90, 35.47), (665, 95, 35.585, 35.72), (1207, 235, 35.15, 40.43), (950, 72, 35.86, 38.55),
        (1462, 365, 33.28, 43.45), (1340, 250, 34.20, 42.30),
    ],
    'regiao-oriente': [
        (493, 230, 35.69, 34.59), (350, 278, 35.10, 32.28), (398, 310, 34.57, 33.00), (903, 320, 35.15, 40.43),
        (1048, 400, 33.28, 43.45), (1165, 80, 37.60, 45.40), (1325, 657, 29.40, 47.70), (1375, 615, 29.95, 48.60),
        (1500, 862, 26.15, 51.20), (515, 662, 29.54, 34.98),
    ],
    # Measured on the Mediterranean picture (2576 x 1449 copy, scaled below).
    'regiao-romana': [tuple((x * W / 2576, y * H / 1449, lat, lon)) for x, y, lat, lon in (
        (738, 415, 39.80, 18.36), (1862, 1410, 27.73, 34.25), (1095, 800, 35.3, 23.55), (1290, 825, 35.2, 26.3),
        (1885, 775, 35.69, 34.59), (1727, 835, 34.95, 32.3), (538, 540, 38.25, 15.65), (1961, 1010, 32.8, 35.59),
        (2475, 520, 38.6, 42.9), (1735, 1245, 29.95, 32.55), (1912, 232, 42.03, 35.15), (220, 632, 37.08, 11.05),
        (138, 115, 43.0, 9.4), (1722, 1135, 31.27, 32.3), (775, 1200, 30.27, 19.1), (1797, 520, 38.75, 33.4))],
}
# Coarse to fine: later pictures are painted over earlier ones. Fitting goes the other way round.
PAINT = ['visao-geral', 'regiao-romana', 'regiao-oriente', 'regiao-levante', 'regiao-exodo', 'regiao-jordao']
FIT = ['regiao-exodo', 'regiao-jordao', 'regiao-levante', 'regiao-romana', 'regiao-oriente', 'visao-geral']


def read(name):
    return cv2.imdecode(np.fromfile(SOURCES / MEDIA[name]['source'], np.uint8), 1)


class Warp:
    """Smoothed thin plate spline between two sets of points."""
    def __init__(self, src, dst, smooth):
        src, dst = np.asarray(src, float), np.asarray(dst, float)
        self.mid, self.size = src.mean(0), src.std()
        self.at = (src - self.mid) / self.size
        n = len(self.at)
        K = self.kernel(self.at) + np.diag(np.broadcast_to(np.asarray(smooth, float), n))
        P = np.hstack([np.ones((n, 1)), self.at])
        A = np.block([[K, P], [P.T, np.zeros((3, 3))]])
        self.w = np.linalg.solve(A, np.vstack([dst, np.zeros((3, 2))]))

    def kernel(self, p):
        d2 = ((p[:, None] - self.at[None]) ** 2).sum(-1)
        return .5 * d2 * np.log(d2 + 1e-12)

    def __call__(self, p):
        p = (np.asarray(p, float) - self.mid) / self.size
        return self.kernel(p) @ self.w[:-3] + np.hstack([np.ones((len(p), 1)), p]) @ self.w[-3:]


def fit_all(images):
    sift = cv2.SIFT_create(12000, contrastThreshold=.015)
    features = {k: sift.detectAndCompute(cv2.cvtColor(cv2.resize(images[k], (W, H), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY), None) for k in FIT}

    def shared(a, b):
        (ka, da), (kb, db) = features[a], features[b]
        good = [m for m, n in cv2.BFMatcher().knnMatch(da, db, k=2) if m.distance < .78 * n.distance]
        p = np.float32([ka[m.queryIdx].pt for m in good]); q = np.float32([kb[m.trainIdx].pt for m in good])
        # Residuals are measured on the coarser picture, where a feature is only a few pixels wide.
        M, ok = cv2.estimateAffine2D(q, p, ransacReprojThreshold=7, maxIters=20000, confidence=.999)
        ok = ok.ravel() > 0
        return p[ok], q[ok]

    to_world, to_pixel, rng = {}, {}, np.random.default_rng(7)
    for name in FIT:
        px = [g[:2] for g in GEO.get(name, [])]
        wd = [world(*g[2:]) for g in GEO.get(name, [])]
        smooth = [.002] * len(px)
        for done in to_world:
            p, q = shared(name, done)
            if len(p) < 25: continue
            keep = rng.permutation(len(p))[:260]
            px += p[keep].tolist(); wd += to_world[done](q[keep]).tolist()
            smooth += [.004 if done != 'regiao-romana' else .012] * len(keep)
        to_world[name] = Warp(px, wd, smooth)
        to_pixel[name] = Warp(wd, px, smooth)
        back = to_pixel[name]([world(*g[2:]) for g in GEO[name]]) - np.array([g[:2] for g in GEO[name]]) if name in GEO else np.zeros((1, 2))
        print(f'{name:18} points {len(px):4}  control rms {np.sqrt((back ** 2).sum(1).mean()):.1f}px')
    return to_pixel, to_world


def warp(image, to_pixel, box, size):
    """The part of the world in `box`, `size` pixels, plus how much this picture covers each pixel."""
    (x0, y0, x1, y1), (w, h) = box, size
    gw, gh = max(2, w // 24), max(2, h // 24)
    gx, gy = np.meshgrid(np.linspace(x0, x1, gw), np.linspace(y0, y1, gh))
    at = to_pixel(np.stack([gx.ravel(), gy.ravel()], 1)).reshape(gh, gw, 2).astype(np.float32)
    # Grid points sit on the box edges, so sample the grid at exact pixel centres.
    sx, sy = np.meshgrid((np.arange(w, dtype=np.float32) + .5) / w * (gw - 1), (np.arange(h, dtype=np.float32) + .5) / h * (gh - 1))
    at = cv2.remap(at, sx, sy, cv2.INTER_LINEAR)
    u, v = at[..., 0] / W, at[..., 1] / H
    edge = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
    alpha = np.clip((edge - .012) / .085, 0, 1); alpha = alpha * alpha * (3 - 2 * alpha)
    ih, iw = image.shape[:2]
    scale = max(1, (u[h // 2, -1] - u[h // 2, 0]) * iw / w)
    if scale > 1.6:
        image = cv2.resize(image, None, fx=1 / scale, fy=1 / scale, interpolation=cv2.INTER_AREA); ih, iw = image.shape[:2]
    return cv2.remap(image, u * iw - .5, v * ih - .5, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE), alpha


def blend(canvas, picture, alpha, sigma):
    """Paints a picture over the canvas keeping the canvas's broad colors, so the edges disappear."""
    if not (alpha > 0).any(): return canvas
    h, w = alpha.shape; k = max(1, w // 400); small = (w // k, h // k)
    m = cv2.resize((alpha > 0).astype(np.float32), small, interpolation=cv2.INTER_AREA)
    blur = lambda a: cv2.GaussianBlur(a, (0, 0), sigma * small[0])
    diff = cv2.resize(canvas, small, interpolation=cv2.INTER_AREA).astype(np.float32) - cv2.resize(picture, small, interpolation=cv2.INTER_AREA)
    tone = cv2.resize(blur(diff * m[..., None]) / (blur(m)[..., None] + 1e-4), (w, h), interpolation=cv2.INTER_LINEAR)
    out = np.empty_like(canvas)
    for y in range(0, h, 512):
        s = slice(y, y + 512); a = alpha[s][..., None]
        out[s] = np.clip(canvas[s] * (1 - a) + (picture[s] + tone[s]) * a + .5, 0, 255)
    return out


def footprint(to_world):
    t = np.linspace(.07, .93, 9)
    lines = [np.stack([t * W, np.full(9, y * H)], 1) for y in (.07, .93)], [np.stack([np.full(9, x * W), t * H], 1) for x in (.07, .93)]
    top, bottom = (to_world(p)[:, 1] for p in lines[0]); left, right = (to_world(p)[:, 0] for p in lines[1])
    return max(0, left.max()), max(0, top.max()), min(1, right.min()), min(1, bottom.min())


def compose(images, to_pixel, box, size, names):
    canvas = None
    for name in names:
        picture, alpha = warp(images[name], to_pixel[name], box, size)
        canvas = picture if canvas is None else blend(canvas, picture, alpha, .045 if name != 'regiao-jordao' else .12)
    return canvas


def elevation(path, box, size):
    d = np.load(path); n = 2 ** int(d['z']) * 256
    x = (WEST + (np.linspace(box[0], box[2], size[0])) * (EAST - WEST) + 180) / 360 * n - int(d['x0']) * 256
    m = NORTH - np.linspace(box[1], box[3], size[1]) * HEIGHT
    y = (1 - m / 180) / 2 * n - int(d['y0']) * 256
    return cv2.remap(d['h'], *np.meshgrid(x.astype(np.float32), y.astype(np.float32)), cv2.INTER_LINEAR)


def save(path, image, quality):
    path.parent.mkdir(parents=True, exist_ok=True)
    cv2.imencode('.webp', image, [cv2.IMWRITE_WEBP_QUALITY, quality])[1].tofile(path)


def main():
    dem, work = sys.argv[1], Path(sys.argv[2])
    images = {name: read(name) for name in PAINT}
    to_pixel, to_world = fit_all(images)
    areas = {name: footprint(to_world[name]) for name in PAINT}
    for name, area in areas.items(): print(name, [round(v, 4) for v in area])

    if '--tiles' not in sys.argv:
        checks = {'mundo': (0, 0, 1, 1), 'exodo': areas['regiao-exodo'], 'jordao': areas['regiao-jordao'], 'levante': areas['regiao-levante']}
        for name, box in checks.items():
            size = (1800, round(1800 * (box[3] - box[1]) / (box[2] - box[0]) * 9 / 16))
            canvas = compose(images, to_pixel, box, size, PAINT)
            cv2.imwrite(str(work / f'm-{name}.jpg'), canvas, [1, 88])
            coast, _ = cv2.findContours((elevation(dem, box, size) > 0).astype(np.uint8), cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)
            cv2.drawContours(canvas, [c for c in coast if len(c) > 60], -1, (40, 40, 255), 1)
            cv2.imwrite(str(work / f'm-{name}-costa.jpg'), canvas, [1, 88])
        return

    # Level z is BASE * 2^z pixels wide. Ranges are snapped to whole parents, so four children always exist together.
    cover = {0: (0, 0, 1, 1), 1: (0, 0, 1, 1), 2: areas['regiao-levante'], 3: areas['regiao-exodo'], 4: areas['regiao-jordao']}
    levels = []
    for z, box in cover.items():
        nx, ny = BASE * 2 ** z / TILE, BASE * 2 ** z * 9 / 16 / TILE
        step = 1 if z < 2 else 2
        x0, y0 = (int(math.floor(v / step) * step) for v in (box[0] * nx, box[1] * ny))
        x1, y1 = (int(math.ceil(v / step) * step) for v in (box[2] * nx, box[3] * ny))
        size = ((x1 - x0) * TILE, (y1 - y0) * TILE)
        canvas = compose(images, to_pixel, (x0 / nx, y0 / ny, x1 / nx, y1 / ny), size, PAINT[:{0: 4, 1: 6, 2: 6, 3: 6, 4: 6}[z]])
        for y in range(y0, y1):
            for x in range(x0, x1):
                save(OUT / f'{z}/{x}-{y}.webp', canvas[(y - y0) * TILE:(y - y0 + 1) * TILE, (x - x0) * TILE:(x - x0 + 1) * TILE], 74)
        levels.append([x0, y0, x1, y1]); print('level', z, levels[-1])

    # Relief: metres above the Dead Sea shore, 0 to 5000, softened a little to hide 8-bit steps.
    height = cv2.GaussianBlur(np.maximum(elevation(dem, (0, 0, 1, 1), (2048, 1152)), -430), (0, 0), 1.1)
    save(OUT / 'relevo.webp', np.clip((height + 430) / 5000 * 255 + .5, 0, 255).astype(np.uint8), 88)
    manifest = {'oeste': WEST, 'leste': EAST, 'norte': round(NORTH, 6), 'sul': SOUTH, 'peca': TILE, 'base': BASE, 'niveis': levels,
                'creditoRelevo': 'Relevo: AWS Terrain Tiles (SRTM, GMTED2010, ETOPO1)'}
    (ROOT / 'content/atlas/mundo.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')


main()
