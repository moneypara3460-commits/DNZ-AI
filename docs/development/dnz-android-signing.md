# DNZ AI kalıcı Android imzası

Önceki debug APK'lar farklı sertifikalarla imzalanmış olabilir. Mevcut
kurulu uygulama silinmemeli; eski özel anahtar varsa güvenli biçimde
kurtarılmalı. Bir sertifika parmak izi özel anahtarı geri getirmez.

Yeni release adayı debug modunda değildir. İmzasız APK kurulamaz.
Test dalındaki push yalnızca imzasız adayı derler. İmzalama sadece
incelenmiş main dalında elle başlatılan workflow ile mümkündür.
İmzalama işi kaynak kodu checkout etmez, derleme işine özel anahtar
verilmez. Kullanılan APK aynı workflow'un başarılı derlemesinden gelir.

## Kurulum (depo sahibi)

1. Güvenilir yerel JDK ortamında bir defa PKCS12 anahtarı oluşturun.
   Eski anahtar kurtarılabiliyorsa önce uyumluluğu değerlendirin.

       keytool -genkeypair -keystore dnz-release.p12 -storetype PKCS12 -alias dnz-ai -keyalg RSA -keysize 3072 -validity 10000

   Güçlü parola seçin; PKCS12 için aynı anahtar/depo parolasını kullanın.
   Şifreli yedek alın. Anahtarı veya parolayı sohbete, Git'e, loglara
   ya da artifact'e eklemeyin.
2. Sertifika SHA-256 parmak izini yerel olarak alın:

       keytool -list -v -keystore dnz-release.p12 -alias dnz-ai

3. GitHub Settings > Environments > android-release ortamını oluşturun.
   Deployment branches/tags ayarından yalnızca main dalını yetkilendirin.
   Plan izin veriyorsa zorunlu inceleyici ekleyin. Main dalını ve workflow
   düzenlemelerini koruyun. Bu korumalar yoksa Secrets eklemeyin; yerel
   imzalama tercih edin.
4. Ortam Secrets alanında DNZ_ANDROID_KEYSTORE_B64 (PKCS12 dosyasının
   base64 kodlaması), DNZ_ANDROID_STORE_PASSWORD ve DNZ_ANDROID_KEY_PASSWORD
   tanımlayın. Ortam Variables alanında DNZ_ANDROID_CERT_SHA256 tanımlayın.
   Base64 şifreleme değildir; gizli tutulmalıdır.
5. PR gözden geçirilip main'e birleştikten sonra DNZ AI Android Release
   Candidate workflow'unu main üzerinde sign_release=true ile başlatın.
   İmzalı APK ancak sabit sertifika, manifest, ARM64 ve imza kontrolleri
   geçerse artifact olarak yüklenir. Debug derleme ayrı kalır.

Yeni imza eski imza ile uyuşmazsa normal güncelleme mümkün olmaz.
Uygulama verileri ve yerel model için yedek/geçiş planı yapılmadan
eski uygulama kaldırılmamalıdır. Play Protect kapatılmamalıdır.
Kalıcı imza Play Protect onayı veya güvenlik garantisi değildir.
Google Play dağıtımı için ayrıca mağaza imzalama politikasını değerlendirin.
