# Fotoğraf denetim modeli

`nsfw_vit_tiny_384.onnx` — `Marqo/nsfw-image-detection-384` modelinin ONNX biçimine çevrilmiş hali.

- Kaynak: https://huggingface.co/Marqo/nsfw-image-detection-384
- Lisans: Apache 2.0 (ticari kullanım serbest)
- Değişiklik: ağırlıklar aynı; yalnızca dosya biçimi değişti (timm/safetensors → ONNX) ve sonuna softmax eklendi.
- Girdi: `image` (n × 3 × 384 × 384, RGB, -1..1). Çıktı: `probs` (n × 2): [uygunsuz, uygun].
