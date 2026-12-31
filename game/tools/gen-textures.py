# Procedural PBR-ish textures (albedo + normal) for Calyx. Tileable via periodic noise.
import numpy as np
from PIL import Image
import sys, os
N = 1024
OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(11)

def pnoise(n, freq, seed):
    # tileable value noise via FFT-filtered white noise
    r = np.random.default_rng(seed)
    w = r.standard_normal((n, n))
    f = np.fft.fft2(w)
    fy = np.fft.fftfreq(n)[:, None]; fx = np.fft.fftfreq(n)[None, :]
    d = np.sqrt(fx**2 + fy**2) * n
    filt = np.exp(-(d / freq) ** 2)
    out = np.real(np.fft.ifft2(f * filt))
    out -= out.min(); out /= out.max() + 1e-9
    return out

def fbm(n, base, octaves, seed, aniso=(1, 1)):
    acc = np.zeros((n, n)); amp = 1; tot = 0
    for o in range(octaves):
        r = np.random.default_rng(seed + o)
        w = r.standard_normal((n, n))
        f = np.fft.fft2(w)
        fy = np.fft.fftfreq(n)[:, None] * aniso[0]; fx = np.fft.fftfreq(n)[None, :] * aniso[1]
        d = np.sqrt(fx**2 + fy**2) * n
        filt = np.exp(-(d / (base * 2**o)) ** 2)
        x = np.real(np.fft.ifft2(f * filt)); x = (x - x.mean()) / (x.std() + 1e-9)
        acc += amp * x; tot += amp; amp *= 0.5
    acc /= tot
    acc = (acc - acc.min()) / (acc.max() - acc.min())
    return acc

def normal_from_height(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    nz = np.ones_like(h)
    l = np.sqrt(dx**2 + dy**2 + nz**2)
    nm = np.stack([-dx / l, dy / l, nz / l], -1)
    return ((nm * 0.5 + 0.5) * 255).astype(np.uint8)

def save(name, rgb, height, strength):
    Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8)).save(f"{OUT}/{name}.jpg", quality=86)
    Image.fromarray(normal_from_height(height, strength)).save(f"{OUT}/{name}_n.jpg", quality=88)

def lerp(a, b, t): return a + (b - a) * t[..., None]
C = lambda h: np.array([int(h[i:i+2], 16) / 255 for i in (0, 2, 4)])
yy, xx = np.mgrid[0:N, 0:N] / N

# --- weathered planks: narrow grey boards along x, dark gaps, strong grain, rain-darkened
boards = 8
bi = np.floor(yy * boards)
per = np.random.default_rng(4)
board_shift = per.uniform(0, 1, boards)[bi.astype(int)]
warp = fbm(N, 5, 4, 3)
lines = np.sin((yy * boards * 9 + warp * 6 + board_shift * 40) * np.pi)
lines = lines * 0.6
streak = fbm(N, 70, 4, 5, aniso=(0.05, 1))
crack = np.clip((fbm(N, 110, 2, 6, aniso=(0.03, 1)) - 0.78) * 7, 0, 1)
gap = np.clip(np.abs((yy * boards) - np.round(yy * boards)) * N / boards / 5, 0, 1)
joint = np.ones((N, N))
for b in range(boards):
    off = per.uniform(0, 1)
    d = np.abs(((xx - off) % 0.5) - 0.0) * N
    d = np.minimum(d, 0.5 * N - d)
    joint = np.where(bi == b, np.clip(d / 3, 0, 1), joint)
tone = per.uniform(0.7, 1.15, boards)[bi.astype(int)]
wet = fbm(N, 4, 4, 21)
lo, hi, bleach = C("26241f"), C("7d7a72"), C("a9a69c")
t = np.clip(0.45 + 0.1 * lines + 0.75 * (streak - 0.5), 0, 1)
rgb = lerp(lo, hi, t) * tone[..., None]
rgb = lerp(rgb, bleach, np.clip((wet - 0.55) * 2.0, 0, 0.45))
rgb = lerp(rgb, C("3b3424"), np.clip((0.45 - wet) * 1.6, 0, 0.5))
rgb *= (1 - 0.75 * crack)[..., None]
rgb *= (0.12 + 0.88 * gap)[..., None] * (0.25 + 0.75 * joint)[..., None]
nails = np.zeros((N, N))
h = 0.7 * gap * joint + 0.12 * lines + 0.2 * streak - 0.3 * crack
save("planks", rgb, h, 3.5)

# --- bark: deep vertical fibres and furrows (y is up the trunk), grey-brown like Spark's trunks
warp = fbm(N, 6, 4, 31)
fib = fbm(N, 60, 4, 34, aniso=(1, 0.04))
r1 = fbm(N, 8, 4, 41, aniso=(1, 0.07))
ridges = np.clip((r1 - 0.42) * 3.5, 0, 1) * 0.8 + 0.2 * np.abs(np.sin((xx * 9 + warp * 1.2) * np.pi))
cracks = fbm(N, 40, 3, 33, aniso=(1, 0.08))
moss = np.clip((fbm(N, 5, 5, 37) - 0.55) * 3, 0, 1)
rgb = lerp(C("120f0c"), C("6a5f52"), np.clip(ridges * 0.9 + fib * 0.35 + cracks * 0.2 - 0.25, 0, 1))
rgb = lerp(rgb, C("3e4a2c"), moss * 0.6)
lich = np.clip((fbm(N, 25, 3, 39) - 0.74) * 6, 0, 1)
rgb = lerp(rgb, C("8f9484"), lich * 0.5)
save("bark", rgb, ridges * 0.6 + fib * 0.5 + cracks * 0.3, 4.0)

# --- mossy stone blocks
rows = 5
ri = np.floor(yy * rows)
bx = (xx * 3 + (ri % 2) * 0.5) % 1
by = (yy * rows) % 1
edge = np.minimum(np.minimum(bx, 1 - bx) * N / 3, np.minimum(by, 1 - by) * N / rows) / 14
edge = np.clip(edge, 0, 1)
rough = fbm(N, 12, 5, 41)
blockv = np.random.default_rng(5).uniform(0.8, 1.15, (rows, 4))[ri.astype(int), np.floor(xx * 3 + (ri % 2) * 0.5).astype(int) % 4]
rgb = lerp(C("3b3e3a"), C("8e9088"), rough) * blockv[..., None]
moss = np.clip((fbm(N, 6, 5, 43) - 0.45) * 2.5, 0, 1) * (1 - edge * 0.5)
rgb = lerp(rgb, C("3f5426"), moss * 0.8)
rgb *= (0.3 + 0.7 * edge)[..., None]
save("stone", rgb, edge * 0.7 + rough * 0.3, 4.0)

# --- rock / cliff
r1 = fbm(N, 4, 6, 51)
strata = np.sin((yy * 9 + r1 * 2) * np.pi) * 0.5 + 0.5
rgb = lerp(C("2b2d2a"), C("7a7a70"), np.clip(r1 * 0.7 + strata * 0.3, 0, 1))
moss = np.clip((fbm(N, 5, 5, 53) - 0.5) * 2.5, 0, 1)
rgb = lerp(rgb, C("38491f"), moss * 0.85)
save("rock", rgb, r1 * 0.7 + strata * 0.3, 5.0)

# --- moss / forest floor
m = fbm(N, 20, 5, 61)
m2 = fbm(N, 80, 2, 63)
rgb = lerp(C("1d2a12"), C("5d7a2e"), np.clip(m * 0.8 + m2 * 0.4 - 0.1, 0, 1))
save("moss", rgb, m * 0.6 + m2 * 0.4, 3.0)

# --- leaves / canopy
lv = np.zeros((N, N)); rr = np.random.default_rng(71)
for i in range(1800):
    cx, cy = rr.uniform(0, N, 2); a = rr.uniform(0, np.pi); L = rr.uniform(14, 40); W = L * rr.uniform(0.3, 0.45)
    x0, x1 = int(cx - L), int(cx + L); y0, y1 = int(cy - L), int(cy + L)
    ys, xs = np.mgrid[y0:y1, x0:x1]
    u = (xs - cx) * np.cos(a) + (ys - cy) * np.sin(a); v = -(xs - cx) * np.sin(a) + (ys - cy) * np.cos(a)
    inside = (u / L) ** 2 + (v / W) ** 2 < 1
    shade = rr.uniform(0.35, 1.0)
    lv[ys[inside] % N, xs[inside] % N] = shade * (1 - 0.3 * np.abs(v[inside] / W))
rgb = lerp(C("0c160a"), C("5f8a34"), lv)
save("leaves", rgb, lv, 3.0)

# --- brass / old metal
m = fbm(N, 30, 4, 81)
pat = np.clip((fbm(N, 8, 4, 83) - 0.55) * 4, 0, 1)
rgb = lerp(C("6e5226"), C("c79a4a"), m)
rgb = lerp(rgb, C("3f6b55"), pat * 0.7)   # verdigris
save("brass", rgb, m * 0.3, 1.5)

# --- rope / vine cord
tw = np.sin((xx * 30 + yy * 8) * np.pi * 2) * 0.5 + 0.5
f = fbm(N, 40, 3, 91)
rgb = lerp(C("3b2e1c"), C("8a7350"), np.clip(tw * 0.7 + f * 0.3, 0, 1))
save("rope", rgb, tw, 3.0)

# --- canvas cloth (striped market awning)
weave = (np.sin(xx * N * 0.9) * np.sin(yy * N * 0.9)) * 0.5 + 0.5
stripe = (np.floor(xx * 8) % 2)
dirt = fbm(N, 5, 4, 101)
rgb = lerp(C("e2d6bd"), C("8f2f22"), stripe) * (0.85 + 0.15 * weave)[..., None]
rgb = lerp(rgb, C("4a3f30"), np.clip((dirt - 0.5) * 1.5, 0, 0.5))
save("canvas", rgb, weave * 0.3, 1.0)

# --- water ripple normal (height only)
w = fbm(N, 16, 4, 111)
save("water", lerp(C("0d2a30"), C("1d4a50"), w), w, 2.0)
print("ok")
