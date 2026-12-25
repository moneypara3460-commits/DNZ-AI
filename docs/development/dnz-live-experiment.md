# DNZ AI LAB v0.5: Model deney kaydı

Mevcut InferenceEngine ve sabit Türkçe smoke testini birleştirir.
Operatör açıkça motor, model ve sürüm kimliğini seçer. Yalnızca sekiz
kamuya açık soru gönderilir; araç çağrısı veya aday kod yürütmesi yoktur.

Önceden kurulmuş Ollama ve model için örnek:

```sh
python -m ultron.learning.dnz_live_experiment --engine ollama \
  --model gemma3:1b --revision COMMIT_SHA --allow-model-requests
```

COMMIT_SHA yerine 40 karakterlik Git commit kimliği kullanılmalıdır.
Modelin veya motorun kurulu olduğu varsayılmaz. Çıktı JSON olarak
stdout'a yazılır. Sekiz çağrı, çağrı başına 64 çıktı tokeni talep edilir.
Sağlayıcı kendi zaman aşımı, tekrar deneme ve token davranışını yönetir.
Ücret veya gerçek zaman sınırı garanti edilmez; uzak motor kullanımı
ücret doğurabilir. İzin bayrağı yoksa model çağrısı yapılmaz.

Çıktıda yanıt kayıtları, vaka süreleri, ayarlar ve yeniden hesaplanmış
puanlar bulunur. compare_collections aynı beyan edilen motor/model
ayarlarıyla iki kayıt karşılaştırır; puanları kayıtlardaki cevaplardan
tekrar hesaplar. Sürüm ve sağlayıcı kimliği bağımsız doğrulanmış değildir.
Sekiz soru genel zekâ veya güvenlik kanıtı değildir.

```sh
python -m pytest -q tests/learning/test_dnz_live_experiment.py
```

Birim testleri sahte motorla çalışır; gerçek model çalıştırılmış sayılmaz.
Canlı sağlayıcı deneyi, Android arayüzü ve cihaz testi ayrıca gereklidir.
Hiçbir rapor değişiklik uygulamaz veya dağıtım yetkisi vermez.
