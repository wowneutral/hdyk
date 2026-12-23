#!/usr/bin/env python3
"""Pack the pictures for phones.

A phone has to unpack a JPEG or a WebP completely before it can show it, and then one 4096 x 4096 picture takes 90 MB of
memory. ASTC is the format the graphics chips in phones read directly. It stays packed, so the same picture takes 6 to
10 MB. This makes the smaller sizes a phone needs, with every step of their mipmaps, and puts them in one file for each
part of the story: public/tex/phone/<part>.pack

    pip install astc-encoder-py pillow numpy
    python3 tools/phone_pictures.py [part ...]

A pack is gzipped. Inside: 4 bytes with the length of the index, the index as JSON, and then the pictures.
"""
import gzip, json, os, struct, sys, time
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image
from astc_encoder import ASTCConfig, ASTCConfigFlags, ASTCContext, ASTCImage, ASTCProfile, ASTCSwizzle, ASTCType

Image.MAX_IMAGE_PIXELS = None
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "tex")
OUT = os.path.join(ROOT, "phone")

# file, the longest side it is made (0 leaves it alone), how many pixels share 16 bytes, colour or numbers, upside down
# or not (scanned models want their pictures the other way up), and whether it is ever seen from far away
def P(file, side=0, block=8, srgb=False, flip=True, mips=True, one=False): return dict(file=file, side=side, block=block, srgb=srgb, flip=flip, mips=mips, one=one)


def room():
    """The study and the lab. Which way up each picture goes, and what is colour, was read off the running page."""
    uses = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "room_pictures.json")))
    out = []
    for name, (srgb, flip) in sorted(uses.items()):
        w, h = Image.open(os.path.join(ROOT, "room", name)).size
        side = max(w, h) if max(w, h) < 600 else max(w, h) // 2
        out.append(P("room/" + name, side, 6 if name == "map_d.webp" else 8, srgb, flip))            # the old map is full of fine print
    brain = [P("room/brain_d.webp", 2048, 6, True, False), P("room/brain_n.jpg", 2048, 5, False, False), P("room/brain_l.webp", 1024, 6, False, False)]
    return out + brain + [P("window_sky.webp", 2048, 5, False, mips=False), P("sky_day.jpg", 2048, 6, True), P("sky_rain.jpg", 2048, 6, True), P("moon.jpg", 1024, 5, True)]


PACKS = {
    "sky": lambda: [P("sky_4k.jpg", 4096, 6, True)],
    "room": room,
    "cave": lambda: [P("rock_face_03_diff.webp", 2048), P("rock_face_03_nor.webp", 2048), P("rock_wall_03_diff.webp", 2048), P("rock_wall_03_nor.webp", 2048), P("vista.jpg", 3072), P("room/marble_bust_01_diff.webp", 512, 8, True, False)],
    "deep": lambda: [P("deep/pillars.webp", 2048, 5, True), P("deep/pillars_sky.webp", 0, 5, True), P("deep/cliffs.webp", 3072, 5, True), P("deep/galaxy.webp", 2048, 6, True), P("deep/galaxy_dust.webp", 1024, 6, one=True)],
    "apple": lambda: [P("room/food_apple_01_diff.webp", 1024, 5, True, False), P("room/food_apple_01_nor_gl.webp", 1024, 6, False, False), P("room/food_apple_01_rough.webp", 512, 8, False, False), P("room/wood_table_worn_d.webp", 1024, 6, True), P("room/wood_table_worn_n.webp", 1024, 6), P("room/wood_table_worn_r.webp", 512, 8)],
}

to_light = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
to_screen = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - 0.055)


def resize(a, w, h):
    """Shrink numbers between 0 and 1, one channel at a time, with a good filter."""
    return np.stack([np.asarray(Image.fromarray(a[..., k].astype(np.float32), "F").resize((w, h), Image.LANCZOS if a.shape[1] > 2 * w or a.shape[1] < 64 else Image.BOX if a.shape[1] == 2 * w and a.shape[0] == 2 * h else Image.LANCZOS)) for k in range(a.shape[-1])], -1).clip(0, 1)


def pack(p):
    t0 = time.time()
    im = Image.open(os.path.join(ROOT, p["file"])); alpha = "A" in im.mode
    a = np.asarray(im.convert("RGBA"), dtype=np.float32) / 255
    if p["flip"]: a = a[::-1]
    rgb, al = a[..., :3], a[..., 3:]
    if p["srgb"]: rgb = to_light(rgb)
    if alpha: rgb = rgb * np.maximum(al, 1 / 255)                       # so that what is cut away doesn't bleed into what is kept
    a = np.concatenate([rgb, al], -1); h, w = a.shape[:2]
    if p["side"] and max(w, h) > p["side"]:
        k = p["side"] / max(w, h); w, h = round(w * k), round(h * k); a = resize(a, w, h)
    cfg = ASTCConfig(ASTCProfile.LDR_SRGB if p["srgb"] else ASTCProfile.LDR, p["block"], p["block"], 1, 85, ASTCConfigFlags.USE_APLHA_WEIGHT if alpha else ASTCConfigFlags(0))
    ctx = ASTCContext(cfg); sw = ASTCSwizzle.from_str("RGB1" if not alpha else "RGBA"); levels, sizes = [], []
    while True:
        rgb, al = a[..., :3], a[..., 3:]
        if alpha: rgb = rgb / np.maximum(al, 1 / 255)
        if p["srgb"]: rgb = to_screen(rgb)
        if p["one"]: rgb = np.repeat(rgb[..., :1], 3, -1)
        px = (np.concatenate([rgb, al], -1).clip(0, 1) * 255 + 0.5).astype(np.uint8)
        levels.append(ctx.compress(ASTCImage(ASTCType.U8, w, h, 1, px.tobytes()), sw)); sizes.append((w, h))
        if not p["mips"] or (w == 1 and h == 1): break
        w, h = max(1, w // 2), max(1, h // 2); a = resize(a, w, h)
    return p, sizes, levels, time.time() - t0


def main():
    os.makedirs(OUT, exist_ok=True)
    for name in sys.argv[1:] or PACKS:
        jobs = PACKS[name](); index, body, pos, t0 = [], [], 0, time.time()
        with ProcessPoolExecutor(2) as ex:
            for p, sizes, levels, _ in ex.map(pack, jobs):
                index.append([p["file"], sizes[0][0], sizes[0][1], p["block"], int(p["srgb"]), len(levels), pos]); body += levels; pos += sum(map(len, levels))
        j = json.dumps(index, separators=(",", ":")).encode(); j += b" " * (-(4 + len(j)) % 16)
        raw = struct.pack("<I", len(j)) + j + b"".join(body); f = os.path.join(OUT, name + ".pack")
        with open(f, "wb") as o: o.write(gzip.compress(raw, 9, mtime=0))
        print(f"{name:6} {len(jobs):4} pictures  {len(raw) / 1e6:6.1f} MB in memory  {os.path.getsize(f) / 1e6:6.1f} MB to fetch  {time.time() - t0:5.0f} s", flush=True)


if __name__ == "__main__": main()
