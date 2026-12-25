# DNZ AI: onaylı telefon komutları

Mevcut Android CommandPlugin köprüsü kullanılır. Yeni erişilebilirlik,
root, ekran kontrolü veya izin eklenmez. Model raporları komut olarak
işlenmez. Kullanıcının doğrudan sesli/yazılı sohbet girdisi üzerinden
tanınan yerel komutlar ekranda tek işlem onayı bekler. İptal, 30 saniye
zaman aşımı, arka plana geçiş veya yeni sohbet işlemi onayı düşürür.
Onaydan önce native run çağrılmaz. Başlamış Android işlemi geri
alınamaz; durdurma yalnızca bekleyen onay için geçerlidir.

Örnekler: El fenerini aç, Sesi yüzde 40 yap, Saat 07:30 alarm kur,
5 dakika zamanlayıcı kur, WhatsApp aç, Wi-Fi ayarlarını aç,
Pil durumunu söyle. Bağlı PC modunda Türkçe yerel komuta Telefonumda
önekini ekleyin. Uygulama açma cihazdaki uygulama etiketlerine bağlıdır.
Mevcut İngilizce yerel komutlar da onay bekler.

Kamera/sohbet gibi diğer mevcut akışlar bu yamayla yeniden tasarlanmadı.
Bu uygulama içi onay katmanıdır, işletim sistemi güvenlik sınırı değildir.
Pilot kapalı kalır. Modelin kendi kendine cihaz kullanması yoktur.
Gerçek ses tanıma, Türkçe çıktı, onay ve iptal cihazda doğrulanmalıdır.
