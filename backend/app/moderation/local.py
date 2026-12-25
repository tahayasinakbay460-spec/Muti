"""
Yerel fotoğraf denetimi: küçük bir görüntü sınıflandırma modeli kendi sunucumuzda çalışır.

NEDEN YEREL? Fotoğraf dışarıdaki hiçbir şirkete gönderilmez (gizlilik) ve fotoğraf başına ücret yok.
Model: app/assets/moderation (Apache 2.0). `onnxruntime` = eğitilmiş modeli çalıştıran kütüphane.

Model yanılabilir: normal fotoğrafa "uygunsuz" ya da tersini diyebilir. Bu yüzden eşik yüksek tutulur
(IMAGE_MODERATION_THRESHOLD) ve şikâyet + panel yolu aynen durur.
"""
import asyncio
import io
from pathlib import Path

import numpy as np
import onnxruntime
from PIL import Image, ImageOps

from app.moderation.base import ImageModerator, UnreadableImageError

MODEL_PATH = Path(__file__).resolve().parent.parent / "assets" / "moderation" / "nsfw_vit_tiny_384.onnx"
# Pillow yalnızca bu türleri açmayı dener. Kullanmadığımız türlerin (TIFF, PSD...) okuyucularındaki açıklar
# bize ulaşamasın diye liste dar tutulur.
FORMATS = ("JPEG", "PNG", "WEBP", "GIF")
SIZE = 384                   # modelin beklediği kare kenarı
MAX_PIXELS = 40_000_000      # açılınca belleği dolduracak dosyaya karşı ("sıkıştırma bombası")
GIF_FRAMES = 5               # hareketli görselde baştan sona eşit aralıklı bu kadar kareye bakılır
TALL_RATIO = 1.25            # bundan uzun fotoğrafta yalnızca ortaya değil baş ve sona da bakılır


def _squares(image: Image.Image) -> list[np.ndarray]:
    """Bir kareyi modelin istediği 384×384 parçalara çevirir."""
    image = ImageOps.exif_transpose(image).convert("RGBA")
    # Saydam yerler siyah değil beyaz sayılsın (kullanıcının gördüğüne yakın).
    canvas = Image.new("RGBA", image.size, "white")
    canvas.alpha_composite(image)
    scale = SIZE / min(canvas.size)
    size = (max(SIZE, round(canvas.width * scale)), max(SIZE, round(canvas.height * scale)))
    if max(size) > SIZE * 20:
        raise UnreadableImageError("aspect ratio")      # ipince şerit: fotoğraf değil
    rgb = canvas.convert("RGB").resize(size, Image.Resampling.BICUBIC)
    positions = (0.0, 0.5, 1.0) if max(size) > SIZE * TALL_RATIO else (0.5,)
    result = []
    for position in positions:
        left, top = round((size[0] - SIZE) * position), round((size[1] - SIZE) * position)
        square = np.asarray(rgb.crop((left, top, left + SIZE, top + SIZE)), np.float32)
        result.append((square / 127.5 - 1).transpose(2, 0, 1))
    return result


def prepare(data: bytes) -> np.ndarray:
    try:
        with Image.open(io.BytesIO(data), formats=FORMATS) as image:
            if image.width * image.height > MAX_PIXELS:
                raise UnreadableImageError("too many pixels")
            frames = getattr(image, "n_frames", 1)
            picks = sorted({round(i * (frames - 1) / (GIF_FRAMES - 1)) for i in range(GIF_FRAMES)})
            squares = []
            for frame in picks:
                image.seek(frame)
                squares += _squares(image)
    except UnreadableImageError:
        raise
    except Exception as error:  # noqa: BLE001 — Pillow bozuk dosyada çok çeşitli hata verir; hepsi "açılamadı"
        raise UnreadableImageError(str(error)) from error
    return np.stack(squares)


class LocalImageModerator(ImageModerator):
    def __init__(self) -> None:
        self._session: onnxruntime.InferenceSession | None = None
        # Aynı anda tek fotoğraf: denetim işlemciyi doldurup ses/oyun trafiğini yavaşlatmasın.
        self._turn = asyncio.Semaphore(1)

    def _run(self, data: bytes) -> float:
        images = prepare(data)
        if self._session is None:
            options = onnxruntime.SessionOptions()
            options.intra_op_num_threads = 1
            self._session = onnxruntime.InferenceSession(
                str(MODEL_PATH), options, providers=["CPUExecutionProvider"])
        # Parçaları tek tek veriyoruz: hepsi birden verilirse bellek o kadar kat artar.
        return max(float(self._session.run(None, {"image": one[None]})[0][0, 0]) for one in images)

    async def score(self, data: bytes) -> float:
        async with self._turn:
            # Hesap ~saniyenin altında ama işlemciyi meşgul eder; ayrı iş parçacığında yapılmazsa o sırada
            # sunucu hiçbir isteğe cevap veremez (event loop durur).
            return await asyncio.to_thread(self._run, data)

    async def warm_up(self) -> None:
        sample = io.BytesIO()
        Image.new("RGB", (SIZE, SIZE), "white").save(sample, "PNG")
        await self.score(sample.getvalue())
