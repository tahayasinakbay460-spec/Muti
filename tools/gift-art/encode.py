"""
render.mjs'in PNG karelerini saydam zeminli hareketli WebP yapar → backend/app/assets/animations/<ad>-3d.webp
Kullanım: python tools/gift-art/encode.py <kare klasörü> [ad ...]   (Pillow gerekir; backend sanal ortamında var)
"""
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image

OUT = Path(__file__).resolve().parents[2] / "backend/app/assets/animations"
FPS = 20
SIDE = 480          # telefon ekranında yeterli; dosya küçük kalsın (mobil veri)


def encode(folder: Path) -> str:
    frames = [Image.open(p).convert("RGBA").resize((SIDE, SIDE), Image.LANCZOS) for p in sorted(folder.glob("*.png"))]
    target = OUT / f"{folder.name}-3d.webp"
    # loop=0 (sonsuz): panel önizlemesi dönsün; uygulamada süreyi oynatıcı keser
    frames[0].save(target, save_all=True, append_images=frames[1:], duration=1000 // FPS, loop=0,
                   quality=62, alpha_quality=70, method=5)
    return f"{target.name} {len(frames)} kare {target.stat().st_size // 1024} KB"


if __name__ == "__main__":
    root = Path(sys.argv[1])
    folders = [root / n for n in sys.argv[2:]] or [p for p in root.iterdir() if p.is_dir()]
    with ProcessPoolExecutor(4) as pool:
        for line in pool.map(encode, folders):
            print(line)
