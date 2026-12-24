"""Shrinks the downloaded photo textures (raw/) into WebP files the game can carry."""
import glob, os, sys
import numpy as np
from PIL import Image

def save(im, path, size, q):
    im = im.resize((size, size), Image.LANCZOS) if im.width != size else im
    im.save(path, "WEBP", quality=q, method=6); return os.path.getsize(path)

total = 0
os.makedirs("assets/people", exist_ok=True); os.makedirs("assets/surfaces", exist_ok=True)
for name, folder, big in (("adam", "Male_Adult_03", 2048), ("salma", "Female_Adult_07", 1024), ("omar", "Male_Adult_12", 1024), ("karim", "Business_Male_06", 1024)):
    for part in ("body", "head", "opacity"):
        find = lambda kind: next(iter(glob.glob(f"raw/people/{folder}/*_{part}_{kind}.tga")), None)
        c = find("color")
        if not c: continue
        out = f"assets/people/{name}_{part}"
        if part == "opacity": total += save(Image.open(c).convert("RGBA"), out + ".webp", 512, 82); continue
        total += save(Image.open(c).convert("RGB"), out + ".webp", big, 84 if part == "head" else 78)
        total += save(Image.open(find("normal")).convert("RGB"), out + "_n.webp", big // 2, 86)
        if name == "adam":  # shine map becomes roughness
            s = np.asarray(Image.open(find("specular")).convert("L").resize((512, 512))).astype(np.float32) / 255
            total += save(Image.fromarray((np.clip(0.92 - 0.75 * s, 0.25, 1) * 255).astype(np.uint8)).convert("RGB"), out + "_r.webp", 512, 80)
for f in sorted(glob.glob("raw/surfaces/*_color.jpg")):
    n = os.path.basename(f)[:-10]
    c = np.asarray(Image.open(f).convert("RGB")).astype(np.float32)
    if n in ("plaster_grey_04", "concrete_pavement"):  # keep the grain, lift the tone so the paint colour reads
        c = np.clip(c * (205 if n.startswith("plaster") else 165) / c.mean(), 0, 255)
    total += save(Image.fromarray(c.astype(np.uint8)), f"assets/surfaces/{n}.webp", 1024, 72)
    total += save(Image.open(f.replace("_color", "_normal")).convert("RGB"), f"assets/surfaces/{n}_n.webp", 512, 78)
    r = np.asarray(Image.open(f.replace("_color", "_arm")).convert("RGB"))[..., 1]
    total += save(Image.fromarray(r).convert("RGB"), f"assets/surfaces/{n}_r.webp", 512, 60)
print(round(total / 1024), "KB of textures")
