# OWASP Top 10 CI/CD Security Risks — ek paket

- Kaynak: https://owasp.org/www-project-top-10-ci-cd-security-risks/ (madde sayfaları owasp.github.io'ya yönlenir, aynı proje)
- Sürüm: v1.0 (kararlı sürüm, Ekim 2022; OWASP "lab" projesi)
- Lisans: CC-BY-SA-4.0 ("all content on the site is Creative Commons Attribution-ShareAlike v4.0", madde sayfalarının alt bilgisi)
- Erişim tarihi: 2026-12-09
- Biçim: kimlik, resmî ad, kendi kısa Türkçe özetimiz (resmî metin kopyalanmadı) ve depoda bakılabilecek yer. Ne zaman: projede CI tanımı varsa (`.github/workflows/`, `.gitlab-ci.yml`, `Jenkinsfile`, `azure-pipelines.yml` vb.).

| Kimlik | Resmî ad | Özet | Depoda nereye bakılır |
| --- | --- | --- | --- |
| CICD-SEC-1 | Insufficient Flow Control Mechanisms | Tek bir hesap, ikinci bir onay olmadan kodu ya da yapıtı canlıya gönderebiliyor. | İncelemesiz birleştirme, korumasız daldan tetiklenen dağıtım iş akışı |
| CICD-SEC-2 | Inadequate Identity and Access Management | Teslim zincirindeki insan ve hizmet hesapları fazla yetkili, eski ya da paylaşımlı. | İş akışında geniş `permissions:`, paylaşılan kimlik bilgileri |
| CICD-SEC-3 | Dependency Chain Abuse | Derleme ya da geliştirici, isim karışıklığı veya taklit paket yoluyla zararlı paket çekiyor. | Paket yöneticisi ayarı (ör. `.npmrc`), sabitlenmemiş sürümler |
| CICD-SEC-4 | Poisoned Pipeline Execution (PPE) | Yalnız depo/PR erişimi olan biri CI tanımını ya da çalıştırdığı betiği değiştirip sırlarla komut çalıştırıyor. | PR/push tetikli ve depo betiği çalıştıran iş akışları; `env` içindeki sırlar |
| CICD-SEC-5 | Insufficient PBAC (Pipeline-Based Access Controls) | İşler gereğinden fazla sır, makine ya da ağ erişimi alıyor. | İş akışı düzeyinde sır, farklı hassasiyette paylaşılan kendi barındırılan koşucular |
| CICD-SEC-6 | Insufficient Credential Hygiene | Kimlik bilgileri commit'e, günlüğe, imaj katmanına sızıyor ya da uzun ömürlü. | Gömülü anahtar, adımda sır yazdırma, kalıcı bulut anahtarı |
| CICD-SEC-7 | Insecure System Configuration | Yamasız ya da yanlış ayarlı CI/CD sunucusu ve varsayılan ayarlar. | Çoğu depo dışında (sunucu ayarı); depoda yalnız ayar dosyaları |
| CICD-SEC-8 | Ungoverned Usage of 3rd Party Services | Üçüncü taraf uygulama ve eklentiler denetimsiz geniş erişim alıyor. | Sır ya da yazma izni verilen üçüncü taraf `uses:` eylemleri |
| CICD-SEC-9 | Improper Artifact Integrity Validation | Girdi ve yapıtlar imza/özet denetimi olmadan kullanılıyor. | Özet denetimsiz uzak betik çalıştırma (ör. `curl … \| sh`) |
| CICD-SEC-10 | Insufficient Logging and Visibility | Teslim zincirinde denetim kaydı yok, saldırı fark edilmiyor. | Çoğu depo dışında; depoda yalnız günlük ayarı |
