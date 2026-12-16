"""
Çiz Tahmin Et kelimeleri: telefonda parmakla çizilebilecek, herkesin bildiği somut Türkçe adlar.
Kolay ve orta karışık; çizen her turda üç kelimeden birini seçer.
"""
WORDS = (
    # Hayvanlar
    "kedi", "köpek", "balık", "kuş", "tavşan", "fil", "zürafa", "aslan", "kaplumbağa", "yılan", "örümcek",
    "kelebek", "arı", "inek", "at", "tavuk", "ördek", "penguen", "baykuş", "yunus", "köpekbalığı", "ahtapot",
    "salyangoz", "deve", "maymun", "kurbağa", "fare", "ayı", "tilki", "kirpi", "karınca", "denizatı", "kartal",
    # Yiyecek
    "elma", "muz", "çilek", "karpuz", "üzüm", "armut", "kiraz", "limon", "havuç", "domates", "mantar",
    "ekmek", "simit", "pizza", "hamburger", "dondurma", "pasta", "kurabiye", "yumurta", "peynir", "çay",
    "kahve", "lahmacun", "döner", "patlıcan", "mısır", "çikolata", "şeker", "balon",
    # Ev ve eşya
    "ev", "kapı", "pencere", "masa", "sandalye", "yatak", "lamba", "saat", "telefon", "televizyon", "bilgisayar",
    "anahtar", "makas", "kalem", "kitap", "gözlük", "şemsiye", "çanta", "ayakkabı", "şapka", "gömlek", "pantolon",
    "çorap", "eldiven", "yüzük", "taç", "kupa", "mum", "ayna", "tarak", "diş fırçası", "bardak", "çatal",
    "kaşık", "bıçak", "tencere", "çaydanlık", "buzdolabı", "merdiven", "çekiç", "testere", "kova", "süpürge",
    "kumanda", "kulaklık", "mikrofon", "kamera", "pil", "ampul", "zil", "hediye", "zarf", "harita", "pusula",
    # Doğa
    "güneş", "ay", "yıldız", "bulut", "yağmur", "şimşek", "gökkuşağı", "kar", "kardan adam", "ağaç", "çiçek",
    "yaprak", "dağ", "deniz", "dalga", "ada", "volkan", "ateş", "kum", "kaktüs", "palmiye", "şelale", "nehir",
    # Ulaşım
    "araba", "otobüs", "bisiklet", "motosiklet", "uçak", "helikopter", "gemi", "tekne", "tren", "roket",
    "kamyon", "traktör", "ambulans", "itfaiye", "taksi", "denizaltı", "paraşüt", "kaykay",
    # Yerler ve yapılar
    "okul", "hastane", "köprü", "kale", "çadır", "deniz feneri", "cami", "kule", "çeşme", "havuz", "park",
    "salıncak", "kaydırak",
    # Spor ve oyun
    "top", "futbol", "basketbol", "kale direği", "raket", "tavla", "zar", "satranç", "uçurtma", "bowling",
    "kayak", "yüzme", "madalya", "düdük",
    # Vücut ve insan
    "göz", "kulak", "burun", "ağız", "el", "ayak", "kalp", "diş", "saç", "bıyık", "sakal", "iskelet",
    "palyaço", "korsan", "kral", "prenses", "astronot", "doktor", "polis", "aşçı", "hayalet", "robot",
    "uzaylı", "vampir", "melek",
    # Müzik
    "gitar", "davul", "piyano", "keman", "bağlama", "nota",
)
