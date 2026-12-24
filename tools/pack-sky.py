"""Makes the sky: a picture for the background and a small bright map for the lighting. Prints where the sun is."""
import math, os
import numpy as np
from PIL import Image

def read_hdr(path):
    b = open(path, "rb").read(); i = b.index(b"\n\n") + 2; j = b.index(b"\n", i); _, h, _, w = b[i:j].split(); h, w = int(h), int(w)
    d, p, out = np.frombuffer(b, np.uint8), j + 1, np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        p += 4
        for c in range(4):
            x = 0
            while x < w:
                n = int(d[p]); p += 1
                if n > 128: out[y, x:x + n - 128, c] = d[p]; p += 1; x += n - 128
                else: out[y, x:x + n, c] = d[p:p + n]; p += n; x += n
    return out[..., :3] * np.exp2(out[..., 3:].astype(np.float32) - 136)

im = read_hdr("raw/surfaces/sky_2k.hdr"); h, w, _ = im.shape; lum = im.mean(2)
y, x = np.unravel_index(lum.argmax(), lum.shape); el, az = (0.5 - (y + .5) / h) * math.pi, ((x + .5) / w - 0.5) * 2 * math.pi
print("sun elevation %.1f deg, u %.3f, brightest %.0f, median %.2f" % (math.degrees(el), (x + .5) / w, lum.max(), np.median(lum[: h // 2])))
ldr = np.clip(im * 0.85, 0, None); ldr = ldr * (1 + ldr / 9) / (1 + ldr); s = np.where(ldr <= .0031308, ldr * 12.92, 1.055 * np.clip(ldr, 0, 1) ** (1 / 2.4) - .055)
Image.fromarray((np.clip(s, 0, 1) * 255).astype(np.uint8)).save("assets/surfaces/sky.webp", "WEBP", quality=80, method=6)
small = im.reshape(128, h // 128, 256, w // 256, 3).mean((1, 3)); small = np.minimum(small, 12)
m = small.max(2); e = np.where(m > 1e-9, np.ceil(np.log2(np.maximum(m, 1e-9))), 0); rgbe = np.concatenate([np.clip(small / np.exp2(e)[..., None] * 256, 0, 255), (e + 128)[..., None]], 2).astype(np.uint8)
rgbe.tofile("assets/surfaces/skylight.bin"); print(os.path.getsize("assets/surfaces/sky.webp") // 1024, "KB picture,", rgbe.nbytes // 1024, "KB light")
