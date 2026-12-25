# DNZ AI LAB v0.4: Model bağlantısı

Mevcut OpenUltron InferenceEngine üzerinden, açık operatör isteğiyle
tek bir görev için üç sıralı metin çağrısı yapılır. Araştırmacı, yazılımcı
ve denetçi aynı veya farklı model kimlikleriyle çalışabilir. Bu roller
araç kullanan ajanlar değildir; yalnızca rapor üretir.

Örnek (Ollama ve belirtilen model önceden kurulmuş olmalıdır):

```sh
python -m ultron.learning.dnz_model_roles --engine ollama \
  --researcher-model gemma3:1b --developer-model gemma3:1b \
  --reviewer-model gemma3:1b --goal "Türkçe açıklama kalitesini değerlendir" \
  --allow-model-requests
```

Örnek modelin mevcut olduğu varsayılmaz. Motor anahtarı açıkça seçilir;
bulunamazsa alternatif sağlayıcıya geçilmez. Her rol için 600 çıktı
tokeni istenir ve üç çağrıdan sonra akış durur. Motorun kendi ağ,
zaman aşımı, maliyet ve yeniden deneme davranışları değişmez.
Uzak motor kullanılıyorsa görev ve önceki raporlar sağlayıcıya iletilir;
gizli veya kişisel veri göndermeyin. Çağrılar ücret oluşturabilir.

Çıktı insan incelemesi bekleyen rapordur. Model yanıtı komut, izin veya
onay olarak işlenmez. Araç çağrısı dönerse akış kesilir. Otomatik kod
çalıştırma, kendi kendini güncelleme, ağ yetkisi genişletme veya yayınlama
yoktur. Gerçek sağlayıcıyla uçtan uca deney ve Android ekranı bu aşamada
doğrulanmış değildir.

```sh
python -m pytest -q tests/learning/test_dnz_model_roles.py
```
