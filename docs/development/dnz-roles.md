# DNZ AI LAB v0.3: Rol paylaşımı

Araştırmacı: problemi, kaynakları ve belirsizlikleri metin halinde sunar.
Yazılımcı: önerilen değişiklikleri ve test planını metin halinde sunar.
Denetçi: riskleri, eksikleri ve inceleme notlarını metin halinde sunar.

ReviewPacket bu üç raporu yalnızca belirlenen sırada toplar. Son durum
awaiting_human_review olur; hiçbir rapor kendi başına yetki vermez.
Raporların parmak izleri içerik tanımlayıcısıdır, imza veya kimlik kanıtı
değildir. Oturum bellektedir, kalıcı depolama veya model bağlantısı yoktur.

```python
from ultron.learning.dnz_roles import ReviewPacket

packet = ReviewPacket("Türkçe yanıtların anlaşılabilirliğini incele")
packet.submit("researcher", "İncelenecek ölçütler ve kaynaklar")
packet.submit("developer", "Öneri ve test planı")
packet.submit("reviewer", "Riskler ve doğrulama gereksinimleri")
print(packet.snapshot())
```

Bu ilk rol protokolü model çalıştırmaz, araç erişimi vermez, aday kodu
çalıştırmaz veya sisteme uygulamaz. Gerçek model entegrasyonu, bağımsız
deneyler ve Android ekranı ayrı çalışmalardır.
