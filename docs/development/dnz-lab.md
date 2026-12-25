# DNZ AI Kontrollü Geliştirme Laboratuvarı (v0.1)

Mevcut OpenUltron altyapısına eklenen, salt okunur deney değerlendirme aracı.
Android, ses, mevcut self-dev, CI ve güvenlik kuralları değiştirilmez.

## Kullanım

Kaynak deposunun kökünde, mevcut Python ortamında:

```sh
python -m ultron.learning.dnz_lab inventory .
python -m ultron.learning.dnz_lab compare baseline.json candidate.json
python -m pytest -q tests/learning/test_dnz_lab.py
```

Envanter yalnızca kaynak dosyalarının varlığını gösterir; bir yeteneğin
çalıştığını, yapılandırıldığını veya izinli olduğunu kanıtlamaz.

Karşılaştırma için örnek baseline.json:

```json
{"suite":"turkish-qa-v1","scores":{"case-1":0.5,"case-2":1}}
```

Örnek candidate.json:

```json
{"suite":"turkish-qa-v1","scores":{"case-1":0.8,"case-2":1}}
```

Bu değerler yalnızca kullanım örneğidir, gerçek test sonucu değildir.
Her iki rapor aynı sürümlü test kümesi ve aynı vaka kimlikleriyle
hazırlanmalıdır. Herhangi bir gerileme veya ilerleme olmaması durumunda
öneri hold olur. Aksi durumda yalnızca review_candidate önerilir.

## Güvenlik ve sonraki aşamalar

Araç model çağırmaz, kod çalıştırmaz, ağ erişimi veya yeni yetki vermez,
dosya değiştirmez ve güncelleme uygulamaz. Dışarıdan sağlanan ölçümleri
doğrulamaz; bu yüzden rapor her zaman insan incelemesi gerektirir.
Mevcut deneysel self-dev iş akışı varsayılan olarak kapalı kalmalıdır.
Git worktree tek başına bir güvenlik sandbox'ı değildir.

Sonraki ayrı aşama: Türkçe konuşma ve görev başarısı için sabit,
bağımsız değerlendirme setleri; kontrollü, ağsız test ortamı; gerçek
test çıktılarının güvenilir CI kaynağıyla doğrulanması; ardından
insan tarafından incelenmiş PR. Android arayüzü bu ilk aşamada eklenmez.
