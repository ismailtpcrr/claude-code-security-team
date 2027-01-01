// Dosya listesi süzgeci: güvenlik turunun git'ten aldığı yol listesini kaynak / arka plan / düşülen diye ayırır.
// Kullanım: yalnız içe alınır (baslat.mjs). Saf işlevler: dosya okumaz, yazmaz, komut çalıştırmaz.
// Çıktı (suz): { kaynak: string[], arka_plan: string[], dusulen: { sistem, gizli, kapsam_disi, kaynak_degil } }.
// Düşülen dosyaların ADI hiçbir çıktıya girmez, yalnız sayısı (gizli dosya adı sızmasın).
// Fikir: claude-security test, fixture, mock, snapshot, üretilmiş kod ve derleme çıktısını "arka plan" sayar
// (okunabilir, hedef değil; skills/claude-security/jobs/scan-codebase.md:102). Kod kopyalanmadı; listeler bizim.
import { posix } from 'node:path';
import { GIZLI_AD } from '../../../hooks/guvenlik-yalniz-git.mjs';
import { derle, globKaynagi, profilKalemleri } from '../../../hooks/guvenlik-profil.mjs';
export { desenRegex, profilDesenleri, profilMaddeleri } from '../../../hooks/guvenlik-profil.mjs';

const nfc = (s) => String(s).normalize('NFC');

// Profilin `Kapsam dışı` kalemleri; kullanıcının seçtiği klasörün kendisini dışarıda bırakan kalem o turda geçersizdir: klasörü açıkça
// istemiştir (fikir: claude-security seçilen klasörü her durumda tarar, workflows/scan.js vendoredFor).
export function kapsamDisiKalemleri(profilMetni, kapsam = 'tam') {
  const secili = kapsam !== 'dal' && kapsam !== 'tam' ? `${nfc(kapsam)}/\u0001` : null;
  const k = profilKalemleri(profilMetni, 'Kapsam dışı').filter((x) => !secili || !derle(x.desen).test(secili));
  return { desenler: k.map((x) => x.desen), maddeler: k.map((x) => x.metin) };
}

// Yalnız bu güvenlik sisteminin kendi dosyaları: `.claude/guvenlik/` (profil, raporlar), `guvenlik-*` ajan ve kancaları,
// `guvenlik-*` becerileri. Projenin öteki `.claude/` dosyaları (kendi ajanları, ayarları, kancaları) kaynaktır: claude-security
// bu tür dosyalardaki araç iznini ve ayarı kod sayar (workflows/scan.js changedDocumentsBrief). (ayrım bizim kararımız, kaynaksız)
// Diğer araçların bağlantı dosyaları (`.agents/`, `.codex/`, `.opencode/` altındaki `guvenlik-*`) da bu sistemindir.
const SISTEM = /^(?:\.claude\/(?:guvenlik\/|(?:agents|hooks)\/guvenlik-[^/]+$|skills\/guvenlik-[^/]+\/)|\.agents\/(?:agents\/guvenlik-[^/]+$|skills\/guvenlik-[^/]+\/)|\.codex\/agents\/guvenlik-[^/]+$|\.opencode\/(?:(?:agents|plugins|commands)\/guvenlik-[^/]+$|skills\/guvenlik-[^/]+\/))/u;
export function sistemMi(yol) {
  return SISTEM.test(nfc(yol));
}

// Son yol parçası kanca ve settings.json okuma yasağıyla aynı gizli ad desenine uyar ya da profil desenlerinden birine uyar.
export function gizliMi(yol, profilGizli = []) {
  const y = nfc(yol);
  return GIZLI_AD.test(y.split('/').pop()) || profilGizli.some((d) => derle(d).test(y));
}

// git'te kayıtlı gizli dosyalar: adı gizli olanlar (`.env`, anahtar, kimlik JSON'u) ve profilin `Gizli dosyalar` desenlerine uyanlar. İçleri
// OKUNMAZ; adları depoyu gören herkese zaten açıktır, rapor kullanıcıyı uyarır. Örnek dosyalar (`.env.example`) ve üçüncü taraf klasörleri
// girmez; anahtar ve sertifika dosyası adında `example` geçse de girer (`example.com.key` bir alan adıdır, örnek değil).
// (fikir: claude-security canlı bir sırrı hangi dosyada olursa olsun bulgu sayar, agents/scan-component-researcher.md; açmadan uyarmak bizim kararımız, kaynaksız)
const ORNEK_AD = /(^|[._-])(example|sample|template|dist|ornek|örnek)([._-]|$)/i;
const ANAHTAR_AD = /\.(pem|key|p12|pfx|p8|jks|keystore)$/i;
export function kayitliGizliler(izlenen, profilGizli = []) {
  return [...new Set(izlenen.map(nfc))].filter((y) => {
    const ad = y.split('/').pop();
    return gizliMi(y, profilGizli) && (ANAHTAR_AD.test(ad) || !ORNEK_AD.test(ad))
      && !y.split('/').some((p) => p === 'node_modules' || p === 'vendor') && !sistemMi(y);
  });
}

// Kaynak değil: görsel, yazı tipi, ses/görüntü, ikili belge (pdf, doc), arşiv, kaynak haritası ve kilit dosyaları. Metin
// belgeleri burada değil, arka plandadır (belgeMi). Büyük/küçük harf ayrılmaz. (bizim kararımız, kaynaksız)
const KAYNAK_DEGIL_UZANTI = new Set(('png jpg jpeg gif webp ico bmp svg woff woff2 ttf otf eot mp3 mp4 wav mov webm pdf doc docx '
  + 'zip gz tgz tar map').split(' '));
const KAYNAK_DEGIL_AD = new Set(['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'poetry.lock', 'Cargo.lock', 'Gemfile.lock',
  'composer.lock', 'LICENSE', 'LICENSE.md'].map((a) => a.toLowerCase()));

// `dal`da değişen dosya yalnız ikiliyse düşer: kilit dosyası (değiştirilen paket adresi), SVG (içinde betik) ve kaynak haritası metindir,
// değişikliğin parçasıdır, arka plan olarak verilir (fikir: claude-security değişen kilit dosyasını da verir, aramak yeter der, workflows/scan.js).
const METIN_UZANTI = new Set(['svg', 'map']);
const degisinceMetin = (yol) => {
  const uzanti = posix.extname(nfc(yol)).slice(1).toLowerCase();
  return METIN_UZANTI.has(uzanti) || !KAYNAK_DEGIL_UZANTI.has(uzanti);
};
export function kaynakMi(yol) {
  const ad = nfc(yol).split('/').pop();
  const uzanti = posix.extname(ad).slice(1).toLowerCase();
  return !(KAYNAK_DEGIL_UZANTI.has(uzanti) || KAYNAK_DEGIL_AD.has(ad.toLowerCase()));
}

// Arka plan (fikir CS scan-codebase.md:102; liste bizim): test, mock, fixture, snapshot, derleme çıktısı, üçüncü taraf ve
// üretilmiş kod. Klasör adı yolun dosya adı dışındaki herhangi bir parçasıdır; dosya desenleri yalnız dosya adına bakar.
// Büyük/küçük harf ayrılır. (bizim kararımız, kaynaksız)
const ARKA_PLAN_KLASOR = new Set(('test tests __tests__ spec specs __mocks__ mocks fixtures __fixtures__ __snapshots__ e2e cypress '
  + 'dist build out coverage vendor node_modules .next generated __generated__').split(' '));
const ARKA_PLAN_DOSYA = ['*.test.*', '*.spec.*', '*_test.go', 'test_*.py', '*_test.py', '*.snap', '*.min.js', '*.min.css',
  '*.generated.*', '*.pb.go', '*_pb2.py', '*.d.ts'].map((d) => new RegExp(`^${globKaynagi(d)}$`, 'u'));

// `dal` turunda bu klasörlerde DEĞİŞEN dosya kaynaktır: ürüne giden kopya kod, derleme çıktısı ve yayın betikleri değişiklikle
// gelen bir açığı taşıyabilir (inceleme-proseduru.md "Bulgu olmayanlar": kopya kod değiştiyse incelenir). (liste bizim kararımız, kaynaksız)
export const DEGISINCE_KAYNAK = new Set(['vendor', 'node_modules', 'dist', 'build', 'out']);

// kapsam: `dal` | `tam` | klasör. Kullanıcının seçtiği klasörün kendi yolundaki adlar sayılmaz (`build` seçildiyse
// `build/release.sh` kaynaktır; fikir: claude-security seçilen klasör üçüncü taraf kodu olsa da onu tarar, workflows/scan.js).
export function arkaPlanMi(yol, kapsam = 'tam') {
  let y = nfc(yol);
  const kok = `${nfc(kapsam)}/`;
  if (kapsam !== 'dal' && kapsam !== 'tam' && y.startsWith(kok)) y = y.slice(kok.length);
  const parcalar = y.split('/');
  const ad = parcalar.pop();
  return parcalar.some((p) => ARKA_PLAN_KLASOR.has(p) && !(kapsam === 'dal' && DEGISINCE_KAYNAK.has(p)))
    || ARKA_PLAN_DOSYA.some((r) => r.test(ad));
}

// Yalnız KLASÖR ADI yüzünden arka plana düşen dosyanın o klasörü (en dıştaki), yoksa null. Ad kanıt değildir: bir sınav uygulamasında
// `src/components/test/` ürün kodudur. Kararı projeyi okuyan ajan verir, betik yalnız klasörleri gösterir (fikir: claude-security'de
// neyin taranacağını envanter ajanı seçer, test ve üretilmiş kodu "ürünün kendisi değilse" dışarıda bırakır, agents/scan-inventory.md;
// klasör adı bir şeyi kanıtlamaz, agents/scan-verifier.md). Dosya adı deseni (`x.test.ts`), üçüncü taraf kod ve `__tests__` gibi araçların
// kendi koyduğu adlar sorulmaz. (bizim kararımız, kaynaksız)
const SORULMAZ = new Set(['vendor', 'node_modules', '.next']);
const sorulur = (p) => ARKA_PLAN_KLASOR.has(p) && !SORULMAZ.has(p) && !p.startsWith('__');
export function adaGoreKlasor(yol, kapsam = 'tam') {
  let y = nfc(yol);
  const kok = `${nfc(kapsam)}/`;
  const on = kapsam !== 'dal' && kapsam !== 'tam' && y.startsWith(kok) ? kok : '';
  y = y.slice(on.length);
  if (!arkaPlanMi(y) || belgeMi(y)) return null;
  const parcalar = y.split('/');
  const ad = parcalar.pop();
  if (arkaPlanMi([...parcalar.filter((p) => !sorulur(p)), ad].join('/'))) return null;
  return on + parcalar.slice(0, parcalar.findIndex(sorulur) + 1).join('/');
}

// Listedeki dosyaların klasörleri, sayılarıyla: [{ klasor, dosya_sayisi }] (ilk görülme sırasıyla).
export function adaGoreKlasorler(arkaPlan, kapsam = 'tam') {
  const sayilar = new Map();
  for (const y of arkaPlan) {
    const k = adaGoreKlasor(y, kapsam);
    if (k) sayilar.set(k, (sayilar.get(k) ?? 0) + 1);
  }
  return [...sayilar].map(([klasor, dosya_sayisi]) => ({ klasor, dosya_sayisi }));
}

// Yol bir test, örnek veri ya da taklit dosyası mı? Yolun herhangi bir parçasında ayrı sözcük olarak aranır (`test-nextjs/`,
// `x.test.ts`; `latest` değil). Arka plandan farkı: derleme çıktısı ve kopya kod sayılmaz, çünkü ürüne gider. Sır tutan ayar
// dosyaları (`.env*`, kimlik JSON'ları) test klasöründe de olsa sayılmaz. (bizim kararımız, kaynaksız)
const TEST_SOZCUGU = /(^|[-_.])(tests?|e2e|specs?|fixtures?|mocks?|snapshots?)($|[-_.])/i;
export function testDosyasiMi(yol) {
  const parcalar = nfc(yol).split('/');
  const ad = parcalar.at(-1);
  if (GIZLI_AD.test(ad) && /(^|\.)env(\.|$)|\.json$/i.test(ad)) return false;
  return parcalar.some((p) => TEST_SOZCUGU.test(p));
}

// Metin belgeleri (README, docs, YZ komut metinleri): arka plan, yani okunabilir ama hedef değil ve okunmadı diye sayılmaz.
// claude-security belgeleri taramadan atmaz (workflows/scan.js: `.md` yalnız dil tespitinde kod sayılmaz). Projenin `.claude/`
// altındaki dosyaları belge değil, yapılandırmadır (kaynak). (arka plana koymak bizim kararımız, kaynaksız)
const BELGE_UZANTI = new Set(['md', 'mdx', 'markdown', 'rst', 'adoc', 'txt']);
export function belgeMi(yol) {
  const y = nfc(yol);
  if (y.startsWith('.claude/')) return false;
  return BELGE_UZANTI.has(posix.extname(y.split('/').pop()).slice(1).toLowerCase());
}

// Süzme sırası: sistem → gizli → kapsam dışı → kaynak değil → arka plan (belge dahil) → kaynak (bir yol ilk uyduğu yerde sayılır).
// Girdi sırası korunur, tekrarlar ve boş yollar atılır, yollar NFC'ye çevrilir.
export function suz(yollar, { gizli = [], kapsamDisi = [], kapsam = 'tam' } = {}) {
  const kaynak = [];
  const arka_plan = [];
  const dusulen = { sistem: 0, gizli: 0, kapsam_disi: 0, kaynak_degil: 0 };
  const gorulen = new Set();
  for (const ham of yollar) {
    const yol = nfc(ham);
    if (!yol || gorulen.has(yol)) continue;
    gorulen.add(yol);
    if (sistemMi(yol)) dusulen.sistem++;
    else if (gizliMi(yol, gizli)) dusulen.gizli++;
    else if (kapsamDisi.some((d) => derle(d).test(yol))) dusulen.kapsam_disi++;
    else if (!kaynakMi(yol)) {
      if (kapsam === 'dal' && degisinceMetin(yol)) arka_plan.push(yol);
      else dusulen.kaynak_degil++;
    }
    else if (arkaPlanMi(yol, kapsam) || belgeMi(yol)) arka_plan.push(yol);
    else kaynak.push(yol);
  }
  return { kaynak, arka_plan, dusulen };
}

// Kök dışındaki package.json klasörleri (girdi: süzülmüş kaynak listesi; arka plan, gizli ve kapsam dışı zaten yok),
// tekrarsız ve sıralı. npm audit yalnız kökte çalıştığı için rapor bunları "denetlenmedi" diye yazar (genel rapor M12).
export function paketKlasorleri(kaynak) {
  return [...new Set(kaynak.map(nfc).filter((y) => /\/package\.json$/.test(y)).map((y) => posix.dirname(y)))].sort();
}
