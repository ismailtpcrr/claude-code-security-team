// degisiklik.mjs testleri: `dal` turunun değişiklik özeti (saf işlevler; G/Ç yok, git yok).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { farkBol, degisiklikMetni } from './degisiklik.mjs';

const FARK = `diff --git a/src/a.ts b/src/a.ts
index 1..2 100644
--- a/src/a.ts
+++ b/src/a.ts
@@ -3 +3,2 @@ function x() {
-  if (!yetkili) return;
+  // yok
+  sil();
@@ -10,2 +11,0 @@
---- eski yorum
-dogrula(q);
diff --git a/src/b.ts b/src/b.ts
new file mode 100644
--- /dev/null
+++ b/src/b.ts
@@ -0,0 +1,4 @@
+diff --git a/sahte b/sahte
+b
+c
+d
`;

test('farkBol: dosya başına bir bölüm; eklenen satırdaki sahte başlık bölmez', () => {
  assert.equal(farkBol(FARK).length, 2);
  assert.deepEqual(farkBol(''), []);
});

test('degisiklikMetni: yeni satır aralığı ve silinen satırlar yazılır, eklenen satırların metni yazılmaz', () => {
  const [a, b] = farkBol(FARK);
  const m = degisiklikMetni([{ yol: 'src/a.ts', fark: a }, { yol: 'src/b.ts', fark: b }], ['src/yeni.ts'], 'main');
  assert.ok(m.includes('## src/a.ts\n- değişen satırlar: 3-4\n  silinen:   if (!yetkili) return;\n- satır 11 sonrasında silme\n  silinen: --- eski yorum\n  silinen: dogrula(q);'), m);
  assert.ok(m.includes('## src/b.ts\n- dosyanın tamamı yeni'), m);
  assert.ok(m.includes("## src/yeni.ts\n- dosyanın tamamı yeni (git'e eklenmemiş)"), m);
  assert.ok(!m.includes('sil();') && !m.includes('sahte'), m);
});

test('degisiklikMetni: uzun satır ve çok sayıda silinen satır kısaltılır, kısaltma yazılır; satırsız değişiklik belirtilir', () => {
  const cok = `diff --git a/x b/x\n@@ -1,300 +0,0 @@\n${Array.from({ length: 300 }, () => `-${'z'.repeat(900)}`).join('\n')}\n`;
  const m = degisiklikMetni([{ yol: 'x', fark: cok }, { yol: 'kip.sh', fark: 'diff --git a/kip.sh b/kip.sh\nold mode 100644\nnew mode 100755\n' }], [], 'main');
  assert.equal(m.match(/^ {2}silinen: /gm).length, 200);
  assert.ok(m.includes('100 silinen satır daha var'), m.slice(-400));
  assert.ok(m.split('\n').every((s) => s.length < 400));
  assert.ok(m.includes('## kip.sh\n- satır değişikliği yok'));
});
