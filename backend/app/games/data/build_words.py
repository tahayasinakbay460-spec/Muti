"""
Kelime Bulmaca sözlüğünü üretir (bir kez elle çalıştırılır; oyun yalnızca çıkan .txt dosyalarını okur).

KAYNAK: Zemberek-NLP (Apache 2.0, LICENSE-Zemberek.txt) — `master-dictionary.dict` (Türkçe kök sözlüğü)
ve `first-10K` (en sık 10 bin kelime). İkisi de github.com/ahmetaa/zemberek-nlp deposunda.

ÇIKTI:
  words_all.txt     3-7 harfli isim/sıfat kökleri (fiil, özel ad, kısaltma yok): "geçerli kelime" listesi
  words_common.txt  bunlardan sık kullanılanlar: bulmacaya yalnızca bunlar konur (herkes bilsin)
Kaba/argo kelimeler BLOCK ile çıkarılır.

Kullanım: python build_words.py <zemberek dosyalarının klasörü> <çıktı klasörü>
"""
import collections
import sys

ALPHA = set("abcçdefgğhıijklmnoöprsştuüvyz")
SKIP = ("Verb", "Prop", "Abbrv", "Pron", "Interj", "Dup", "Ques", "Punc", "Conj", "Postp", "Det", "Num")
BLOCK = {"amcık", "orospu", "sikik", "sikiş", "yarak", "göt", "götlek", "piç", "kahpe", "ibne", "pezevenk", "gavat",
         "fahişe", "kaltak", "yavşak", "döl", "taşak", "puşt", "sürtük", "dangalak", "salak", "aptal", "şerefsiz"}


def main(src: str, out: str) -> None:
    lemmas = set()
    for line in open(f"{src}/master-dictionary.dict", encoding="utf-8"):
        word, _, attrs = line.strip().partition(" ")
        if not word or word.startswith("#") or any(t in attrs for t in SKIP):
            continue
        if 3 <= len(word) <= 7 and set(word) <= ALPHA:
            lemmas.add(word)
    freq = [line.strip().lower() for line in open(f"{src}/first-10K", encoding="utf-8")]
    # Sık kelime = 10K listesinde aynen geçen kök ya da en az üç sık kelimenin başında duran kök (ev-ler, ev-de...)
    hits = collections.Counter(w[:k] for w in freq for k in range(3, min(len(w), 7) + 1) if w[:k] in lemmas)
    common = ({w for w in freq if w in lemmas} | {w for w, n in hits.items() if n >= 3}) - BLOCK
    every = (lemmas | common) - BLOCK
    with open(f"{out}/words_common.txt", "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(sorted(common)) + "\n")
    with open(f"{out}/words_all.txt", "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(sorted(every)) + "\n")
    print(f"{len(common)} sık, {len(every)} geçerli kelime yazıldı")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
