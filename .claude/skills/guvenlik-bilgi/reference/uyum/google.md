# Google Play uyum kontrol listesi

- Kaynaklar (2026-12-07'de çekildi): Families politikası https://support.google.com/googleplay/android-developer/answer/9893335 ; hesap silme gereksinimi https://support.google.com/googleplay/android-developer/answer/13327111 ; Data safety bölümü https://support.google.com/googleplay/android-developer/answer/10787469 .
- Erişim tarihi: 2026-12-07.
- Lisans/kullanım: Maddeler Google Play Console Yardım sayfalarından kendi sözcüklerimizle özetlenmiş kontrol maddeleridir; metin kopyalanmadı. Sayfaların kendi uyarısı: özetler yalnız genel bakıştır, çelişkide tam politika geçerlidir; politikalar sık değişir, yayın öncesi güncel metni elle kontrol et.
- Uyarı: Hukuki görüş değildir; "çocuk" tanımı bölgeye göre değişir, hukuk danışmanına gidilmelidir (Families sayfası da bunu söyler). Mağaza kabulü Google'ın kararıdır.

## İçindekiler
- Hedef kitle ve Families
- Çocuklara yönelik veri ve SDK
- Reklam ve para kazanma
- Hesap silme
- Data safety

## Hedef kitle ve Families
- [ ] Target Audience and Content (Families): yayından önce hedef yaş grubu(ları) Play Console'da seçilir; yalnız gerçekten tasarlanan yaş grupları seçilir (ör. okul düzeyine uygun yaş grubu); çocuk imgeleri/terimleri beyan edilen hedefi etkileyebilir; yanlış beyan kaldırma/askıya alma nedenidir. Kaynak: Families sayfası, "Target Audience and Content".
- [ ] Hedef kitlede çocuk varsa (Families): içerik çocuklara uygun; uygulama yalnız bir web sitesinin webview'i olmamalı; Target Audience, Data safety ve IARC içerik derecelendirme anketi doğru yanıtlanır ve değişikliklerde güncellenir.
- [ ] Yasal uyum (Families): uygulama ve çağırdığı API/SDK'lar COPPA, GDPR ve diğer geçerli yasalara uygun olmalıdır.
- [ ] Sosyal özellikler (Families): paylaşım/iletişim özelliği varsa içerik derecelendirme anketinde doğru beyan; çocuklar serbest metin/medya paylaşmadan önce çevrimiçi güvenlik hatırlatması; kişisel bilgi paylaşımı için yetişkin eylemi ve yetişkinlerin sosyal özellikleri yönetme yolu. Bak: sohbet, serbest metin, profil alanları.

## Çocuklara yönelik veri ve SDK
- [ ] Veri uygulamaları (Families): çocuklardan toplanan kişisel ve hassas bilgi (kimlik doğrulama bilgisi, mikrofon/kamera, cihaz verisi, Android ID, reklam kullanım verisi dahil; API ve SDK'lar üzerinden olanlar da) açıklanır.
- [ ] Yalnız çocukları hedefleyen uygulama (Families): reklam kimliği (AAID), SIM/Build seri no, BSSID, MAC, SSID, IMEI/IMSI iletilmez; Android API 33+ hedefinde AD_ID izni istenmez; TelephonyManager'dan telefon numarası istenmez; konum izni istenmez ve hassas konum toplanıp iletilmez. Hem çocuk hem yetişkin hedefleyen uygulama: çocuk veya yaşı bilinmeyen kullanıcılardan bu tanımlayıcıları iletmez.
- [ ] API ve SDK (Families): yalnız çocukları hedefleyen uygulamada çocuk yönelimli hizmetlerde kullanımı onaylanmamış API/SDK bulunmaz; karma kitlede bunlar yalnız tarafsız yaş ekranının arkasında veya çocuktan veri toplamayacak biçimde kullanılır. Bak: kimlik doğrulama/OAuth hizmeti şartları, analitik SDK'ları.

## Reklam ve para kazanma
- [ ] Çocuklara veya yaşı bilinmeyen kullanıcılara reklam gösteriliyorsa (Families Ads): yalnız Google Play Families Self-Certified Ads SDK'ları; ilgi alanına dayalı reklam ve yeniden pazarlama yok; çocuğa uygun içerik ve reklam biçimi; reklamlarla ilgili yasal ve sektörel kurallara uyum.
- [ ] Kaçınılacaklar (Families Ads, yalnız çocuk hedefinde veya çocuğa gösterimde): tam ekran/kapatılamayan reklam, 5 saniyede kapatılamayan ödüllü reklam, açılışta geçiş reklamı, sayfada birden çok reklam yerleşimi, uygulama içeriğinden ayırt edilemeyen reklam, duygusal manipülasyon, yanlışlıkla tıklatan tasarım, sanal para ile gerçek paranın ayırt edilmemesi.

## Hesap silme
- [ ] Uygulama hesap oluşturmaya izin veriyorsa (Hesap silme gereksinimi): uygulama İÇİNDE hesabı ve ilişkili veriyi silme yolu ve kullanıcıların silme talebi yapabileceği bir web bağlantısı; uygulamaya girmeden/yeniden indirmeden talep yapılabilmeli. Bak: uygulamadaki silme ekranı, web silme sayfası.
- [ ] Web bağlantısı: çalışır, hesap silme yolu belirgin, uygulama/geliştirici adını anar, kullanıcı silme talebi gönderebilir (düğme, e-posta, form); ek adımlar (ör. abonelik iptali) açıkça anlatılır.
- [ ] Kapsam: hesapla ilişkili kullanıcı verisi (kişisel/hassas veri, kimlik doğrulama bilgisi vb.; Data safety'de toplanan görünen her veri) silinir; güvenlik, sahtecilik önleme veya mevzuat için tutulan veri varsa nedeni gizlilik politikasında açıkça belirtilir; hizmet sağlayıcılardan da silmesini iste; talep makul kısa sürede yerine getirilir. Çevrimdışı kurulan hesaplar kapsam dışıdır.
- [ ] Data safety formunda silme soruları cevaplanır ve silme web bağlantısı formda verilir.

## Data safety
- [ ] Data safety formu (Data safety sayfası): her yayımlanmış uygulama (kapalı/açık/üretim test kanalları dahil) için doldurulur; veri toplamasa bile form ve gizlilik politikası bağlantısı gerekir; üçüncü taraf kütüphane/SDK'ların topladığı/paylaştığı veri de forma yansıtılır; beyan kendi sorumluluğundur, uygulama davranışıyla uyuşmazlık yaptırıma yol açabilir.
- [ ] "Toplama" tanımı: cihazdan dışarı iletilen veri (SDK ve kontrol edilen webview dahil) toplamadır; yalnız cihazda işlenen veri ve uçtan uca şifreli veri beyan dışıdır; takma adlı veri de beyan edilir; geçici (ephemeral) işleme koşullarına uyan veri mağaza sayfasında görünmez ama forma yazılır.
- [ ] Gizlilik politikası: Data safety formunu tamamlamak için gereklidir (sayfada "hazırlanırken" önerisi olarak yer alır). Politikanın tam içerik şartı bu listede okunmadı: doğrulanamadı — elle kontrol et.
