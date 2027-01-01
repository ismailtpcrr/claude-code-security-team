// dosya-listesi.mjs testleri: tur dosya listesini süzen saf işlevler (G/Ç yok, git yok).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { desenRegex, profilDesenleri, profilMaddeleri, sistemMi, gizliMi, kaynakMi, arkaPlanMi, belgeMi, suz, adaGoreKlasor } from './dosya-listesi.mjs';

const uyar = (desen, yol) => desenRegex(desen).test(yol);

test('desenRegex: plandaki örnekler', () => {
  assert.equal(uyar('.env*', '.env.local'), true);
  assert.equal(uyar('ornekler/', 'ornekler/a.ts'), true);
  assert.equal(uyar('ornekler/', 'src/ornekler2/a.ts'), false);
  assert.equal(uyar('**/*.pem', 'a/b/c.pem'), true);
  assert.equal(uyar('config', 'src/config/x.ts'), true);
});

test('desenRegex: / içermeyen desen yolun herhangi bir parçasına uyar', () => {
  assert.equal(uyar('config', 'config'), true);
  assert.equal(uyar('config', 'src/config'), true);
  assert.equal(uyar('config', 'src/config2/x.ts'), false);
  assert.equal(uyar('config', 'src/myconfig/x.ts'), false);
  assert.equal(uyar('*.pem', 'a/b/c.pem'), true);
  assert.equal(uyar('.env*', 'supabase/.env'), true);
  assert.equal(uyar('.env*', 'src/env.ts'), false);
});

test('desenRegex: / içeren desen kökten tam yola ya da klasör önekine uyar', () => {
  assert.equal(uyar('src/legacy', 'src/legacy'), true);
  assert.equal(uyar('src/legacy', 'src/legacy/a/b.ts'), true);
  assert.equal(uyar('src/legacy', 'src/legacy2/a.ts'), false);
  assert.equal(uyar('src/legacy', 'x/src/legacy/a.ts'), false);
  assert.equal(uyar('src/*.ts', 'src/a.ts'), true);
  assert.equal(uyar('src/*.ts', 'src/x/a.ts'), false); // * / geçmez
  assert.equal(uyar('src/**/*.ts', 'src/x/y/a.ts'), true); // ** / geçer
  assert.equal(uyar('src/**/*.ts', 'src/a.ts'), true); // **/ sıfır klasör de olur
  assert.equal(uyar('**/*.pem', 'c.pem'), true);
});

test('desenRegex: / ile biten desen yalnız klasör önekidir', () => {
  assert.equal(uyar('ornekler/', 'ornekler'), false);
  assert.equal(uyar('ornekler/', 'ornekler/x/y.ts'), true);
  assert.equal(uyar('.claude/guvenlik/ornekler/', '.claude/guvenlik/ornekler/a.js'), true);
});

test('desenRegex: ? tek karakter, özel karakterler kaçar, Türkçe ad bozulmaz', () => {
  assert.equal(uyar('a?.ts', 'a1.ts'), true);
  assert.equal(uyar('a?.ts', 'a12.ts'), false);
  assert.equal(uyar('a?.ts', 'a/.ts'), false);
  assert.equal(uyar('a+b(1).ts', 'a+b(1).ts'), true);
  assert.equal(uyar('a.ts', 'abts'), false); // . kaçar
  assert.equal(uyar('src/ödeme/', 'src/ödeme/ödeme formu.ts'), true);
  assert.equal(uyar('src/ödeme/', 'src/ödeme/a.ts'), true); // NFD desen NFC'ye çevrilir
  assert.equal(gizliMi('src/ödeme/a.ts', ['src/ödeme/']), true); // NFD yol NFC'ye çevrilir
});

test('desenRegex: baştaki ./ ve / atılır', () => {
  assert.equal(uyar('./ornekler/', 'ornekler/a.ts'), true);
  assert.equal(uyar('/ornekler/', 'ornekler/a.ts'), true);
});

const PROFIL = `# Güvenlik profili

## Gizli dosyalar
İçerikleri asla açılmaz; yalnız yol:
- \`.env*\` (proje kökü), \`supabase/.env\` — var sayılır
- sirlar/: üretim anahtarları
- config/prod.json — canlı ayar
- yerel.db (yerel veritabanı)
- secrets
- Kanıt: \`src/app.ts\`
- ?

## Kapsam dışı
- \`ornekler/\` — bilerek açıklı örnekler
- yok

## Canlı adresler (yasak)
- adres: \`*.ornek.com\`
`;

test('profilDesenleri: ters tırnak, iki nokta, — ve ( neden satırları; ? ve Kanıt atlanır', () => {
  assert.deepEqual(profilDesenleri(PROFIL, 'Gizli dosyalar'), ['.env*', 'sirlar/', 'config/prod.json', 'yerel.db', 'secrets']);
  assert.deepEqual(profilDesenleri(PROFIL, 'Kapsam dışı'), ['ornekler/']);
});

test('profilMaddeleri: desenli maddelerin tam metni (neden dahil); yok, ? ve Kanıt atlanır', () => {
  assert.deepEqual(profilMaddeleri(PROFIL, 'Kapsam dışı'), ['`ornekler/` — bilerek açıklı örnekler']);
  assert.deepEqual(profilMaddeleri('## Kapsam dışı\n- yok\n', 'Kapsam dışı'), []);
  assert.equal(profilMaddeleri(PROFIL, 'Gizli dosyalar').length, 5);
});

test('profilDesenleri: - yok boş dizi; bölüm yoksa boş dizi; bölüm sonraki ## başlıkta biter', () => {
  assert.deepEqual(profilDesenleri('## Gizli dosyalar\n- yok\n\n## Kapsam dışı\n- `a/`\n', 'Gizli dosyalar'), []);
  assert.deepEqual(profilDesenleri('## Gizli dosyalar\n- Yok.\n', 'Gizli dosyalar'), []);
  assert.deepEqual(profilDesenleri('## Tür\nweb\n', 'Kapsam dışı'), []);
  assert.deepEqual(profilDesenleri(PROFIL, 'Canlı adresler (yasak)'), ['*.ornek.com']);
  assert.deepEqual(profilDesenleri('## Kapsam dışı\n- KANIT: `src/a.ts`\n### Alt\n- `b/`\n', 'Kapsam dışı'), ['b/']);
});

test('sistemMi: yalnız bu güvenlik sisteminin dosyaları; projenin öteki .claude/ dosyaları değil (N1)', () => {
  for (const y of ['.claude/guvenlik/profil.md', '.claude/guvenlik/raporlar/x/is-1.md', '.claude/agents/guvenlik-inceleyici.md',
    '.claude/skills/guvenlik-turu/SKILL.md', '.claude/skills/guvenlik-turu/scripts/baslat.mjs', '.claude/skills/guvenlik-bilgi/reference/konular.md',
    '.claude/hooks/guvenlik-tur-kapisi.mjs', '.claude/hooks/guvenlik-yalniz-git.testi.mjs'])
    assert.equal(sistemMi(y), true, y);
  for (const y of ['.claude/agents/odeme-ajani.md', '.claude/settings.json', '.claude/hooks/format.sh', '.claude/skills/deploy/SKILL.md',
    '.claude/commands/x.md', '.claude/x.md', '.claude/agents/alt/guvenlik-x.md', '.claude/skills/guvenlik-turu', 'src/.claude/guvenlik/a.md',
    '.claudex/a.ts', 'src/guvenlik/a.ts'])
    assert.equal(sistemMi(y), false, y);
});

test('gizliMi: son parça GIZLI_AD desenine ya da profil desenine uyar', () => {
  assert.equal(gizliMi('.env', []), true);
  assert.equal(gizliMi('config/.env.production', []), true);
  assert.equal(gizliMi('a/b/server.PEM', []), true);
  assert.equal(gizliMi('keys/id_rsa', []), true);
  assert.equal(gizliMi('src/env.ts', []), false);
  assert.equal(gizliMi('sirlar/a.json', ['sirlar/']), true);
  assert.equal(gizliMi('src/sirlar/a.json', ['sirlar/']), false);
  assert.equal(gizliMi('yerel.db', ['yerel.db']), true);
});

test('kaynakMi: görsel, ikili belge, kilit dosyası, harita kaynak değil; metin belgeleri kaynak dışı değil (N2)', () => {
  for (const y of ['logo.png', 'a/B.JPG', 'font.woff2', 'rapor.pdf', 'x.docx', 'arsiv.tar', 'x.tgz', 'app.js.map', 'package-lock.json', 'sub/yarn.lock', 'LICENSE', 'LICENSE.md', 'Cargo.lock', 'ikon.svg'])
    assert.equal(kaynakMi(y), false, y);
  for (const y of ['src/a.ts', 'Dockerfile', '.gitignore', 'package.json', 'main.go', 'a.min.js', 'x.d.ts', 'README.md', 'docs/a.mdx', 'notlar.txt', 'prompts/sistem.txt'])
    assert.equal(kaynakMi(y), true, y);
});

test('belgeMi: metin belgeleri (md, mdx, markdown, rst, adoc, txt); projenin .claude/ dosyaları belge değil, yapılandırmadır (N2)', () => {
  for (const y of ['README.md', 'docs/a.mdx', 'notlar.txt', 'docs/x.rst', 'CHANGELOG.markdown', 'a.adoc', 'Docs/B.MD', 'CLAUDE.md', 'prompts/sistem.txt'])
    assert.equal(belgeMi(y), true, y);
  for (const y of ['.claude/agents/odeme.md', '.claude/commands/x.md', '.claude/CLAUDE.md', 'src/a.ts', 'md', 'a.md.ts'])
    assert.equal(belgeMi(y), false, y);
});

test('arkaPlanMi: test/fixture/üretilmiş klasör ve dosya desenleri', () => {
  for (const y of ['src/a.test.ts', 'src/a.spec.js', 'pkg/a_test.go', 'tests/conftest.py', 'test_a.py', 'a_test.py', 'src/__tests__/a.ts',
    'src/__mocks__/a.ts', 'fixtures/x.json', '__snapshots__/a.snap', 'b.snap', 'dist/app.js', 'build/x.js', 'out/a.js', 'coverage/lcov.js',
    'vendor/lib.php', 'node_modules/a/index.js', '.next/x.js', 'generated/a.ts', 'src/__generated__/b.ts', 'public/app.min.js', 'a.min.css',
    'api.generated.ts', 'x.pb.go', 'x_pb2.py', 'types/index.d.ts', 'e2e/a.ts', 'cypress/a.ts', 'spec/a.rb', 'specs/a.rb', 'mocks/a.ts', '__fixtures__/a.ts'])
    assert.equal(arkaPlanMi(y), true, y);
  for (const y of ['src/a.ts', 'src/testing.ts', 'src/contest/a.ts', 'test.ts', 'src/build.ts', 'latest/a.ts', 'src/distance.ts'])
    assert.equal(arkaPlanMi(y), false, y);
});

test('suz: sıra sistem → gizli → kapsam dışı → kaynak değil → arka plan (belge dahil) → kaynak; sayılar doğru', () => {
  const s = suz(['.claude/x.md', '.env', 'ornekler/a.ts', 'logo.png', 'src/a.test.ts', 'src/a.ts', '.claude/b.env', 'ornekler/logo.png', 'docs/a.md',
    '.claude/guvenlik/profil.md', '.claude/agents/guvenlik-liste.md', '.claude/settings.json'],
  { gizli: [], kapsamDisi: ['ornekler/'] });
  assert.deepEqual(s, {
    kaynak: ['.claude/x.md', 'src/a.ts', '.claude/settings.json'],
    arka_plan: ['src/a.test.ts', 'docs/a.md'],
    dusulen: { sistem: 2, gizli: 2, kapsam_disi: 2, kaynak_degil: 1 },
  });
});

test('suz: girdi sırası korunur, tekrar atılır, yollar NFC, boş atılır', () => {
  const nfd = 'src/ödeme/ödeme formu.ts';
  const s = suz(['src/b.ts', nfd, 'src/a.ts', 'src/b.ts', 'src/ödeme/ödeme formu.ts', ''], { gizli: [], kapsamDisi: [] });
  assert.deepEqual(s.kaynak, ['src/b.ts', 'src/ödeme/ödeme formu.ts', 'src/a.ts']);
  assert.equal(s.kaynak[1], 'src/ödeme/ödeme formu.ts'.normalize('NFC'));
});

test('suz: profil gizli deseni kaynak dosyayı da düşer; çıktıda gizli ad geçmez', () => {
  const s = suz(['sirlar/anahtar.ts', 'src/a.ts', 'deploy/prod.env'], { gizli: ['sirlar/'], kapsamDisi: [] });
  assert.deepEqual(s.kaynak, ['src/a.ts']);
  assert.equal(s.dusulen.gizli, 2);
  assert.ok(!JSON.stringify(s).includes('sirlar') && !JSON.stringify(s).includes('prod.env'));
});

test('suz: seçenek verilmezse yalnız sabit kurallar', () => {
  assert.deepEqual(suz(['a.ts', '.env']).kaynak, ['a.ts']);
});

test('suz: seçilen klasörün kendi adı arka plan saydırmaz; altındaki test klasörü yine arka plan (K2)', () => {
  assert.deepEqual(suz(['build/release.sh', 'build/tests/t.js'], { kapsam: 'build' }), {
    kaynak: ['build/release.sh'], arka_plan: ['build/tests/t.js'], dusulen: { sistem: 0, gizli: 0, kapsam_disi: 0, kaynak_degil: 0 },
  });
  assert.deepEqual(suz(['vendor/lib/x.js'], { kapsam: 'vendor/lib' }).kaynak, ['vendor/lib/x.js']);
  assert.deepEqual(suz(['build2/dist/x.js'], { kapsam: 'build' }).kaynak, []); // önek benzerliği sayılmaz
  assert.deepEqual(suz(['build/release.sh'], { kapsam: 'tam' }).kaynak, []);
});

test('suz: dal turunda değişen vendor/build/dist kodu kaynaktır; test, üretilmiş ve küçültülmüş dosya arka plan kalır (K2)', () => {
  const s = suz(['vendor/lib/x.js', 'build/release.sh', 'dist/index.js', 'dist/a.min.js', 'tests/t.js', 'vendor/lib/test/t.js', 'src/generated/a.ts'], { kapsam: 'dal' });
  assert.deepEqual(s.kaynak, ['vendor/lib/x.js', 'build/release.sh', 'dist/index.js']);
  assert.deepEqual(s.arka_plan, ['dist/a.min.js', 'tests/t.js', 'vendor/lib/test/t.js', 'src/generated/a.ts']);
});

test('sistemMi: diğer araçların bağlantı dosyaları sistemdir; projenin öteki `.agents/`, `.codex/` ve `.opencode/` dosyaları kaynaktır', () => {
  for (const y of ['.agents/agents/guvenlik-liste.md', '.agents/skills/guvenlik-turu/SKILL.md', '.codex/agents/guvenlik-liste.toml',
    '.opencode/agents/guvenlik-liste.md', '.opencode/plugins/guvenlik-turu.js', '.opencode/commands/guvenlik-turu.md', '.opencode/skills/guvenlik-turu/SKILL.md'])
    assert.equal(sistemMi(y), true, y);
  for (const y of ['.agents/hooks.json', '.codex/hooks.json', '.codex/config.toml', '.agents/skills/baska/SKILL.md', 'x/.codex/agents/guvenlik-liste.toml',
    'opencode.json', '.opencode/opencode.jsonc', '.opencode/agents/baska.md', '.opencode/plugins/baska.js', '.opencode/commands/baska.md', '.opencode/skills/baska/SKILL.md', 'x/.opencode/plugins/guvenlik-turu.js'])
    assert.equal(sistemMi(y), false, y);
});

test('adaGoreKlasor: yalnız klasör adı yüzünden arka planda olan; en dıştaki klasör; seçilen klasörün kendi adı sayılmaz', () => {
  for (const [y, k] of [['src/components/test/a.tsx', 'src/components/test'], ['tests/a/build/b.ts', 'tests'], ['app/coverage/x.py', 'app/coverage'], ['dist/a.js', 'dist']])
    assert.equal(adaGoreKlasor(y), k, y);
  for (const y of ['src/a.ts', 'tests/a.test.ts', 'tests/README.md', 'vendor/test/a.js', 'src/__tests__/a.ts', 'node_modules/a/dist/b.js', 'test.ts'])
    assert.equal(adaGoreKlasor(y), null, y);
  assert.equal(adaGoreKlasor('src/test/a.ts', 'src/test'), null);
  assert.equal(adaGoreKlasor('src/test/mocks/a.ts', 'src/test'), 'src/test/mocks');
});
