# DNZ AI LAB: Türkçe çevrimdışı deneyler (v0.2)

İlk sekiz sabit soru temel Türkçe anlama, kısa cevap ve hesaplama
kontrolüdür. Bu bir kamuya açık smoke testtir; genel zekâ, ses kalitesi
veya güvenlik kanıtı değildir.

```sh
python -m ultron.learning.dnz_experiment questions
python -m ultron.learning.dnz_experiment score baseline.json
python -m ultron.learning.dnz_experiment compare baseline.json candidate.json
python -m pytest -q tests/learning/test_dnz_experiment.py
```

Cevap kaydında questions çıktısından suite ve suite_sha256 alanlarını,
revision alanında 40 karakterlik gerçek commit kimliğini ve answers
alanında sekiz vaka kimliğine karşılık modelin metin cevaplarını kullanın.
Her iki sürümde aynı model ayarları ve aynı sorular kullanılmalıdır.

Değerlendirici puanları kendisi hesaplar, kayıt ve soru seti SHA-256
parmak izlerini rapora ekler. Bu parmak izleri kaynak doğrulaması veya
imza değildir. Commit kimliği operatör beyanıdır. Herhangi bir gerileme
veya gelişim yoksa hold, aksi halde yalnızca inceleme önerisi üretilir.

Bu aşamada hiçbir model çağrısı, aday kod çalıştırma, otomatik yayınlama,
ağ erişimi veya izin değişikliği yoktur. Gerçek cevaplar ayrıca
toplanmalıdır. Bağımsız değerlendirme, kontrollü yürütme ortamı ve
Android bağlantısı henüz tamamlanmamıştır. Mevcut güvenlik ve insan
onayı mekanizmaları korunur.
