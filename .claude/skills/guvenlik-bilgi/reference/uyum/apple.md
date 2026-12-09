# Apple App Store uyum kontrol listesi

- Kaynaklar (2026-12-07'de çekildi): App Store Review Guidelines, https://developer.apple.com/app-store/review/guidelines/ (sayfada "Last Updated: October 16, 2026"); Kids sayfası https://developer.apple.com/kids/ ; App Privacy Details https://developer.apple.com/app-store/app-privacy-details/ .
- Erişim tarihi: 2026-12-07.
- Lisans/kullanım: Maddeler Apple metinlerinden kendi sözcüklerimizle özetlenmiş kontrol maddeleridir; metin kopyalanmadı, telif Apple'a aittir. Rehber sık güncellenir: yayın öncesi güncel sürümü elle kontrol et.
- Uyarı: Hukuki görüş değildir; yasal uyum için uzman/avukat onayı gerekir. Mağaza kabulü Apple'ın kararıdır; bu liste kabul garantisi vermez.

## Maddeler

- [ ] Gizlilik politikası (5.1.1(i)): App Store Connect üst veri alanında ve uygulama içinde kolay erişilir bağlantı; hangi verinin nasıl toplandığı ve kullanıldığı, üçüncü tarafların (analitik, reklam ağı, SDK) aynı korumayı sağlayacağı, saklama/silme politikası ve rızanın nasıl geri alınacağı/silme talebinin nasıl yapılacağı açık yazılır.
- [ ] İzin (5.1.1(ii)): kullanıcı/kullanım verisi toplayan uygulama, veri anonim sayılsa bile izin almalı; ücretli işlev bu veriye izne bağlanamaz; izni geri çekmenin kolay ve anlaşılır yolu sunulur; amaç metinleri (purpose strings) kullanımı eksiksiz anlatır.
- [ ] Veri minimizasyonu (5.1.1(iii)): yalnız çekirdek işlev için ilgili veri istenir.
- [ ] Erişim (5.1.1(iv)): izin ayarlarına saygı; gereksiz veri erişimine kullanıcıyı zorlama/kandırma yok; izin verilmezse alternatif sunulur.
- [ ] Hesap oturumu ve silme (5.1.1(v)): önemli hesap tabanlı özellik yoksa girişsiz kullanım; uygulama hesap oluşturmaya izin veriyorsa uygulama İÇİNDE hesap silme de sunulmalı; çekirdek işlevle ilgisiz kişisel bilgi zorunlu tutulmaz. Bak: "hesabı sil" ekranı ve sunucu tarafı silme.
- [ ] İsteğe bağlı iletişim bilgisi (5.1.1(x)): ad/e-posta isteği isteğe bağlıysa ve özellikler buna bağlı değilse, çocuk verisi sınırlarına uyarak istenebilir.
- [ ] Veri kullanımı ve paylaşımı (5.1.2(i)-(ii)): kişisel veriyi izin almadan kullanma/aktarma/paylaşma yok; üçüncü taraflarla (üçüncü taraf YZ dahil) paylaşım açıkça belirtilir ve açık izin alınır; izleme için App Tracking Transparency izni; toplanma amacı dışında yeniden kullanım için ayrıca izin.
- [ ] Gizlilik etiketleri (App Privacy Details): App Store Connect'te uygulamanın ve gömülü üçüncü taraf kodların topladığı tüm veri türleri beyan edilir (yalnız işlev için toplanan veri de beyana girer); uygulama davranışı değiştiğinde yanıtlar güncellenir (uygulama güncellemesi şart değil). Kaynak: https://developer.apple.com/app-store/app-privacy-details/
- [ ] Çocuklar (5.1.4(a)): COPPA, GDPR vb. yasalara uyum; doğum tarihi ve ebeveyn iletişim bilgisi yalnız bu yasalara uyum için istenebilir ve uygulama yaşa bakmaksızın faydalı işlev sunmalı; öncelikle çocuklara yönelik uygulamada üçüncü taraf analitik veya reklam bulunmamalı.
- [ ] Çocuklar (5.1.4(b)): Kids Category'de olan veya çocuktan kişisel bilgi (ad, adres, e-posta, konum, fotoğraf, video, çizim, sohbet, kalıcı tanımlayıcı vb.) toplayan/iletebilen uygulamada gizlilik politikası ve geçerli çocuk gizliliği yasalarına uyum şart; Kids Category'deki ebeveyn kapısı (parental gate) ebeveyn rızası yerine geçmez. Çocukları ima eden terimler ("For Kids" vb.) üst veride yalnız Kids Category için ayrılmıştır (2.3.8, 5.1.4(b) içinde anılır).
- [ ] Kids Category (1.3): dış bağlantı, satın alma ve dikkat dağıtıcı öğeler ebeveyn kapısının arkasında olmalı; kişisel/cihaz bilgisi üçüncü taraflara gönderilmemeli; üçüncü taraf analitik/reklam olmamalı (sınırlı durumlarda IDFA ve çocuğu tanıtan bilgi toplamayan hizmetler olabilir: tam koşullar bu listede kısaltıldı, metni elle oku); kategoriden çıksan da sonraki güncellemelerde şartlar sürer.
- [ ] Kids sayfası (developer.apple.com/kids): Kids kategorisi için App Store Connect'te yaş bandı seçimi (5 ve altı, 6-8, 9-11), Kids için 1.3 ve 5.1.4 uyumu, ebeveyn kapıları (satın alma ve dış bağlantılar için), reklam varsa insan incelemeli ve yaşa uygun; kişisel/cihaz bilgisi (yetişkin bölümleri dahil) ebeveyn açık izni olmadan üçüncü tarafa gönderilmez. Kaynak: https://developer.apple.com/kids/
- [ ] Geliştirici iletişimi (1.5): uygulamada ve destek URL'sinde kolay ulaşılır iletişim bilgisi (özellikle sınıfta kullanılabilecek uygulamalar için).
- [ ] Yasal uyum (bölüm 5 giriş): uygulama sunulduğu her yerdeki yasal gereklere uymalıdır; kuşkuda avukata danış.
