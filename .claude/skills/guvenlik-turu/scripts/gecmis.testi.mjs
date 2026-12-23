// gecmis.mjs testleri: güvenlik düzeltmesi gibi görünen commit'leri seçen saf işlevler (git yok).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { duzeltmeMi, dosyalariAyir, gecmisSec } from './gecmis.mjs';

test('duzeltmeMi: başlıktaki güvenlik sözcükleri (Türkçe ve İngilizce, büyük harf dahil)', () => {
  for (const b of ['prevent path traversal in upload', 'sanitize file name', 'CVE-2024-0001', 'GÜVENLİK düzeltmesi', 'XSS kapatıldı', 'fix auth check',
    'RLS politikası eklendi', 'SIZINTI giderildi', 'yetki denetimi eklendi', 'escape html output', 'Fix prototype pollution', 'login açığı kapatıldı',
    'fix ReDoS in parser', 'Fix IDOR on orders', 'authorization bypass'])
    assert.notEqual(duzeltmeMi(b, b), 0, b);
});

test('duzeltmeMi: benzer görünen sözcükler eşleşmez', () => {
  for (const b of ['README açıklama eklendi', 'fix urls in footer', 'update authors list', 'dosya açık kalıyordu', 'landscape modu', 'add dosage field', 'renk değişti'])
    assert.equal(duzeltmeMi(b, b), 0, b);
});

test('duzeltmeMi: gövdede yalnız kesin sözcükler sayılır; kesin olan 2, ipucu 1', () => {
  assert.equal(duzeltmeMi('sürüm 1.2.6', 'sürüm 1.2.6\n\nCVE-2021-44906 giderildi'), 2);
  assert.equal(duzeltmeMi('düzen', 'düzen\n\nescape tuşu artık çalışıyor'), 0);
  assert.equal(duzeltmeMi('escape html', 'escape html'), 1);
});

test('dosyalariAyir: git log --name-only -z çıktısı → commit başına dosyalar', () => {
  const h1 = 'a'.repeat(40);
  const h2 = 'b'.repeat(40);
  const m = dosyalariAyir(`\x02${h1}\0\nsrc/a.ts\0src/ödeme formu.ts\0\0\x02${h2}\0\nb.ts\0\x02bozuk\0c.ts\0`);
  assert.deepEqual([...m], [[h1, ['src/a.ts', 'src/ödeme formu.ts']], [h2, ['b.ts']]]);
});

test('gecmisSec: yalnız turun listesindeki dosyalar; kesin olanlar önce; en çok 40 commit ve 5 dosya', () => {
  const kayit = (i, puan, dosyalar) => ({ commit: String(i).padStart(40, '0'), tarih: '2026-01-01', puan, dosyalar });
  const izinli = new Set(['a', 'b', 'c', 'd', 'e', 'f']);
  const s = gecmisSec([kayit(1, 1, ['a', '.env']), kayit(2, 2, ['a', 'b', 'c', 'd', 'e', 'f']), kayit(3, 2, ['.env'])], izinli);
  assert.deepEqual(s, [
    { commit: '0'.repeat(12), tarih: '2026-01-01', dosyalar: ['a', 'b', 'c', 'd', 'e'] },
    { commit: '0'.repeat(12), tarih: '2026-01-01', dosyalar: ['a'] },
  ]);
  assert.equal(gecmisSec(Array.from({ length: 60 }, (_, i) => kayit(i, 1, ['a'])), izinli).length, 40);
});
