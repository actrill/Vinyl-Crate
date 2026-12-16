#!/usr/bin/env python3
"""Bake phone backgrounds + lighting envs for Crate from Poly Haven HDRIs (CC0).

For every (scene, hdri) in SCENES this:
  1. reprojects the Poly Haven *tonemapped* equirect JPG to a rectilinear
     portrait view (1080x2400) at the given yaw / pitch / fov,
  2. blurs (Gaussian), darkens, grades (warm/cool) and vignettes it,
  3. writes <scene>-<id>.webp (quality ~70),
  4. writes <scene>-<id>-env.jpg: the equirect downscaled to 512x256 (q80),
  5. computes the solid-angle weighted average colour of the upper hemisphere
     (averaged in linear light, written as sRGB hex) as a light tint,
and finally writes manifest.json next to the outputs.

Angles (degrees):
  yaw   0 = centre column of the equirect, positive = turn right
        (towards increasing x in the equirect image).
  pitch positive = look up.
  fov   *vertical* field of view (three.js PerspectiveCamera convention).

Usage:
  python3 -I tools/bake-backgrounds.py --src DIR [--out remote-assets/backgrounds]
        [--fetch] [--only scene[,scene]]
  python3 -I tools/bake-backgrounds.py --src DIR --preview ID YAW PITCH FOV OUT.jpg
        [--grade warm|cool|neutral]

DIR holds <id>.jpg (tonemapped equirect) and info_<id>.json (Poly Haven
/info/<id> response). With --fetch, missing files are downloaded from
api.polyhaven.com / dl.polyhaven.org into DIR. Treat DIR as untrusted data:
keep it separate from this script and run python with -I.
"""
import argparse
import json
import os
import sys
import urllib.request

import numpy as np
from PIL import Image, ImageFilter

Image.MAX_IMAGE_PIXELS = None

OUT_W, OUT_H = 1080, 2400
BLUR_RADIUS = 12          # px at 1080x2400
WEBP_QUALITY = 70

# Per-channel multipliers applied after darkening (sRGB space).
GRADES = {
    "warm":    (1.06, 1.00, 0.90),
    "amber":   (1.10, 0.99, 0.84),
    "neutral": (1.00, 1.00, 1.00),
    "cool":    (0.93, 0.99, 1.08),
}

# scene -> ordered candidates (best first).
SCENES = {
    "cafe": [
        dict(id="comfy_cafe", yaw=-58, pitch=-12, fov=90, grade="warm", darken=0.32),
        dict(id="warm_restaurant_night", yaw=-42, pitch=-8, fov=90, grade="warm", darken=0.38),
    ],
    "bookstore": [
        dict(id="decor_shop", yaw=97, pitch=-12, fov=90, grade="warm", darken=0.30),
        dict(id="witsand_woolshop", yaw=-93, pitch=-12, fov=90, grade="warm", darken=0.32),
    ],
    "warehouse": [
        dict(id="empty_warehouse_01", yaw=112, pitch=-8, fov=90, grade="cool", darken=0.34),
        dict(id="old_bus_depot", yaw=-112, pitch=-8, fov=90, grade="cool", darken=0.34),
    ],
    "livingroom": [
        dict(id="lythwood_lounge", yaw=-140, pitch=-12, fov=90, grade="neutral", darken=0.42),
        dict(id="wooden_lounge", yaw=15, pitch=-10, fov=90, grade="warm", darken=0.32),
    ],
    "study": [
        dict(id="poly_haven_studio", yaw=-125, pitch=-12, fov=90, grade="neutral", darken=0.34),
        dict(id="lythwood_room", yaw=-55, pitch=-12, fov=90, grade="warm", darken=0.30),
    ],
    "christmas": [
        dict(id="christmas_photo_studio_04", yaw=-158, pitch=-12, fov=90, grade="warm", darken=0.28),
        dict(id="christmas_photo_studio_01", yaw=18, pitch=-12, fov=90, grade="warm", darken=0.32),
    ],
}

API = "https://api.polyhaven.com"


# ---------------------------------------------------------------- io helpers
def _get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "crate-bake-backgrounds"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


def ensure_source(src, hid, fetch):
    jpg = os.path.join(src, hid + ".jpg")
    info = os.path.join(src, "info_" + hid + ".json")
    if fetch and not os.path.exists(info):
        with open(info, "wb") as f:
            f.write(_get(f"{API}/info/{hid}"))
    if fetch and not os.path.exists(jpg):
        files = json.loads(_get(f"{API}/files/{hid}"))
        with open(jpg, "wb") as f:
            f.write(_get(files["tonemapped"]["url"]))
    return jpg, info


def load_equirect(path):
    im = Image.open(path).convert("RGB")
    return np.asarray(im, dtype=np.float32) / 255.0


# ------------------------------------------------------------- reprojection
def perspective(eq, yaw, pitch, vfov, w=OUT_W, h=OUT_H):
    """Rectilinear view of an equirect image (H,W,3 float) -> (h,w,3)."""
    H, W, _ = eq.shape
    t = np.tan(np.radians(vfov) / 2)
    xs = (np.arange(w, dtype=np.float32) + 0.5 - w / 2) / (h / 2) * t
    ys = (h / 2 - (np.arange(h, dtype=np.float32) + 0.5)) / (h / 2) * t
    x, y = np.meshgrid(xs, ys)
    z = np.ones_like(x)
    # pitch: rotate about camera x axis (positive looks up)
    p = np.radians(pitch)
    y2 = y * np.cos(p) + z * np.sin(p)
    z2 = -y * np.sin(p) + z * np.cos(p)
    n = np.sqrt(x * x + y2 * y2 + z2 * z2)
    lon = np.arctan2(x, z2) + np.radians(yaw)
    lat = np.arcsin(np.clip(y2 / n, -1, 1))
    u = ((lon / (2 * np.pi) + 0.5) % 1.0) * W - 0.5
    v = (0.5 - lat / np.pi) * H - 0.5
    v = np.clip(v, 0, H - 1)
    u0 = np.floor(u).astype(np.int64)
    v0 = np.floor(v).astype(np.int64)
    fu = (u - u0)[..., None]
    fv = (v - v0)[..., None]
    u0 %= W
    u1 = (u0 + 1) % W
    v1 = np.minimum(v0 + 1, H - 1)
    a = eq[v0, u0] * (1 - fu) + eq[v0, u1] * fu
    b = eq[v1, u0] * (1 - fu) + eq[v1, u1] * fu
    return a * (1 - fv) + b * fv


# ------------------------------------------------------------------ grading
def finish(img, grade="neutral", darken=0.30, blur=BLUR_RADIUS, desat=0.12, vignette=0.35):
    pil = Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8))
    pil = pil.filter(ImageFilter.GaussianBlur(blur))
    a = np.asarray(pil, dtype=np.float32) / 255.0
    lum = (a * np.array([0.2126, 0.7152, 0.0722], np.float32)).sum(-1, keepdims=True)
    a = a + (lum - a) * desat
    a = a * (1 - darken) * np.array(GRADES[grade], np.float32)
    h, w, _ = a.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    r2 = ((xx - w / 2) / (w / 2)) ** 2 * 0.6 + ((yy - h / 2) / (h / 2)) ** 2
    a = a * (1 - vignette * np.clip(r2 / 1.6, 0, 1) ** 1.5)[..., None]
    # tiny dither so the WebP encoder does not band the smooth gradients
    rng = np.random.default_rng(7)
    a = a + rng.uniform(-0.5, 0.5, a.shape).astype(np.float32) / 255.0
    return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))


# -------------------------------------------------------------- env + tint
def srgb_to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def linear_to_srgb(c):
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)


def env_and_tint(eq):
    env = Image.fromarray((eq * 255 + 0.5).astype(np.uint8)).resize((512, 256), Image.LANCZOS)
    e = np.asarray(env, dtype=np.float32) / 255.0
    up = srgb_to_linear(e[:128])
    lat = (0.5 - (np.arange(128) + 0.5) / 256) * np.pi
    wts = np.cos(lat)[:, None, None]
    mean = (up * wts).sum((0, 1)) / (wts.sum() * up.shape[1])
    rgb = np.clip(linear_to_srgb(mean), 0, 1)
    tint = "#" + "".join(f"{int(round(c * 255)):02x}" for c in rgb)
    return env, tint


# --------------------------------------------------------------------- main
def bake(args):
    os.makedirs(args.out, exist_ok=True)
    manifest_path = os.path.join(args.out, "manifest.json")
    manifest = {}
    if args.only and os.path.exists(manifest_path):
        with open(manifest_path) as f:
            manifest = json.load(f)
    scenes = args.only.split(",") if args.only else list(SCENES)
    for scene in scenes:
        entries = []
        for c in SCENES[scene]:
            hid = c["id"]
            jpg, info_path = ensure_source(args.src, hid, args.fetch)
            with open(info_path) as f:
                info = json.load(f)
            eq = load_equirect(jpg)
            view = perspective(eq, c["yaw"], c["pitch"], c["fov"])
            out = finish(view, c["grade"], c["darken"])
            name = f"{scene}-{hid}.webp"
            out.save(os.path.join(args.out, name), "WEBP", quality=WEBP_QUALITY, method=6)
            env, tint = env_and_tint(eq)
            env_name = f"{scene}-{hid}-env.jpg"
            env.save(os.path.join(args.out, env_name), "JPEG", quality=80)
            entries.append({
                "id": hid,
                "file": name,
                "env": env_name,
                "tint": tint,
                "name": info.get("name", hid),
                "authors": sorted(info.get("authors", {}).keys()),
                "source": f"https://polyhaven.com/a/{hid}",
                "license": "CC0 1.0",
                "yaw": c["yaw"],
                "pitch": c["pitch"],
                "fov": c["fov"],
            })
            kb = os.path.getsize(os.path.join(args.out, name)) / 1024
            print(f"{scene:11s} {hid:28s} {kb:6.1f} KB  tint {tint}", flush=True)
        manifest[scene] = entries
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)
        f.write("\n")


def preview(args):
    hid, yaw, pitch, fov, out = args.preview
    jpg, _ = ensure_source(args.src, hid, args.fetch)
    eq = load_equirect(jpg)
    view = perspective(eq, float(yaw), float(pitch), float(fov))
    if args.raw:
        img = Image.fromarray((np.clip(view, 0, 1) * 255 + 0.5).astype(np.uint8))
    else:
        img = finish(view, args.grade, args.darken)
    img.resize((OUT_W // 3, OUT_H // 3), Image.LANCZOS).save(out, quality=85)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--src", required=True, help="dir with <id>.jpg and info_<id>.json")
    ap.add_argument("--out", default=os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                                  "..", "remote-assets", "backgrounds"))
    ap.add_argument("--fetch", action="store_true", help="download missing sources from Poly Haven")
    ap.add_argument("--only", help="comma separated scenes to (re)bake; merges into manifest")
    ap.add_argument("--preview", nargs=5, metavar=("ID", "YAW", "PITCH", "FOV", "OUT"))
    ap.add_argument("--grade", default="neutral", choices=list(GRADES))
    ap.add_argument("--darken", type=float, default=0.30)
    ap.add_argument("--raw", action="store_true", help="preview without blur/grade")
    args = ap.parse_args()
    if args.preview:
        preview(args)
    else:
        bake(args)


if __name__ == "__main__":
    sys.exit(main())
