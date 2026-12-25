# DNZ AI LAB v0.6: Android kontrol merkezi

Android HUD üst kısmında LAB düğmesi bulunur. Ayrı sayfa açılırken normal
HUD kaldırılır; mevcut sohbet, Pilot ve ses kodları değiştirilmez. Düğme
sohbet meşgulken veya Pilot/kamera açıkken devre dışıdır.

Yerel Gemma hazır ve yeterli bellek varsa kullanıcı açıkça başlatır.
Üç rol aynı modelle ayrı metin çağrıları yapar. Bulut geri dönüşü yoktur.
Rapor başına 4000 karakter sınırı ve 180 saniyelik iptal isteği vardır;
yerel motorun gerçek durma davranışı cihazda doğrulanmalıdır. Aday kod,
araç çağrısı, kendi kendine güncelleme veya yeni izin uygulanmaz.
Raporlar geçicidir; bağımsız model incelemesi veya test kanıtı değildir.

Python deney aracının JSON çıktısı yapıştırılarak sekiz vaka puanı
görüntülenebilir. Kaynak veya cevaplar doğrulanmaz; bildirilen puanlardan
ortalama yeniden hesaplanır. Canlı Türkçe smoke testini telefon ekranından
çalıştırma ve ayrı model seçimi bu aşamanın kapsamı dışındadır.

Frontend testleri ve Android cihaz/APK doğrulaması gereklidir.
PR #1 de PhoneHud dosyasını değiştirdiğinden birleştirmede uyumluluk
kontrolü gerekir; Android güvenlik kuralları değiştirilmemelidir.
