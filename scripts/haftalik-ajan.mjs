import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY // Yazma yetkisi için service_role key
);

// Türkçe ay isimleri sözlüğü (Tahmin yok, birebir eşleştirme)
const AYLAR = {
  ocak: '01', şubat: '02', subat: '02', mart: '03', nisan: '04',
  mayıs: '05', mayis: '05', haziran: '06', temmuz: '07', ağustos: '08',
  agustos: '08', eylül: '09', eylul: '09', ekim: '10', kasım: '11',
  kasim: '11', aralık: '12', aralik: '12'
};

// Slug üretici (mevcut hizli-ekle mantığınla uyumlu)
function slugOlustur(metin) {
  return metin
    .toLowerCase()
    .replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's')
    .replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * KATMAN 2: Sıkı Türkçe Bitiş Tarihi Ayrıştırıcı
 * Metindeki tüm tarihleri bulur (örn: "01.12.2026 - 31.12.2026" veya "31 Aralık 2026")
 * ve sadece en son (bitiş) tarihi YYYY-MM-DD olarak döndürür. Bulamazsa null döner.
 */
function bitisTarihiCikar(hamMetin) {
  if (!hamMetin) return null;
  const temiz = hamMetin.toLowerCase().trim();
  const bulunanlar = [];

  // Format 1: GG.AA.YYYY veya GG/AA/YYYY
  const sayisalRegex = /(\d{1,2})[./-](\d{1,2})[./-](\d{4})/g;
  for (const m of temiz.matchAll(sayisalRegex)) {
    const gun = m[1].padStart(2, '0');
    const ay = m[2].padStart(2, '0');
    const yil = m[3];
    bulunanlar.push(`${yil}-${ay}-${gun}`);
  }

  // Format 2: 31 Aralık 2026
  const metinselRegex = /(\d{1,2})\s+(ocak|şubat|subat|mart|nisan|mayıs|mayis|haziran|temmuz|ağustos|agustos|eylül|eylul|ekim|kasım|kasim|aralık|aralik)\s+(\d{4})/g;
  for (const m of temiz.matchAll(metinselRegex)) {
    const gun = m[1].padStart(2, '0');
    const ay = AYLAR[m[2]];
    const yil = m[3];
    if (ay) bulunanlar.push(`${yil}-${ay}-${gun}`);
  }

  if (bulunanlar.length === 0) return null;

  // Tarih aralığı varsa en büyük (bitiş) tarihi al
  bulunanlar.sort();
  const bitis = bulunanlar[bulunanlar.length - 1];

  // Gerçek takvim tarihi mi ve mantıklı aralıkta mı kontrol et
  const tarihObj = new Date(bitis);
  if (isNaN(tarihObj.getTime())) return null;

  const bugun = new Date().toISOString().split('T')[0];
  const ikiYilSonra = new Date(Date.now() + 730 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  if (bitis < bugun) return 'GECMIS_TARIH';
  if (bitis > ikiYilSonra) return null; // Hatalı yıl okuması ihtimali

  return bitis;
}

/**
 * 3 KATMANLI DOĞRULAMA MOTORU
 */
function ucKatmanliDogrula({ baslik, tarihHam, detayHam }) {
  // Katman 1: Alanlar dolu mu?
  if (!baslik || baslik.length < 5) {
    return { gecti: false, neden: 'Katman 1 Hatası: Başlık boş veya çok kısa (seçici değişmiş olabilir).' };
  }
  if (!detayHam || detayHam.length < 20) {
    return { gecti: false, neden: 'Katman 1 Hatası: Kampanya detayı boş veya çok kısa.' };
  }
  if (!tarihHam) {
    return { gecti: false, neden: 'Katman 1 Hatası: Tarih alanı bulunamadı.' };
  }

  // Katman 2: Bitiş tarihi ham metinden kesin olarak çıkabiliyor mu?
  const bitisDate = bitisTarihiCikar(tarihHam);
  if (bitisDate === 'GECMIS_TARIH') {
    return { gecti: false, neden: 'GECMIS', atla: true }; // Süresi dolmuş, kuyruğa bile atma
  }
  if (!bitisDate) {
    return { gecti: false, neden: `Katman 2 Hatası: Tarih kesinleştirilemedi -> "${tarihHam}"` };
  }

  return { gecti: true, bitisDate };
}

async function kuyrugaAt(kaynak, link, baslik, tarihHam, detayHam, neden) {
  await supabase.from('ajan_onay_kuyrugu').upsert(
    {
      kaynak_id: kaynak.id,
      fayd_marka: kaynak.fayd_marka,
      link,
      ham_baslik: baslik || null,
      ham_tarih: tarihHam || null,
      ham_detay: detayHam || null,
      hata_nedeni: neden,
      durum: 'bekliyor'
    },
    { onConflict: 'link' }
  );
}

async function calistir() {
  console.log('🚀 biKodVardı Haftalık Fırsat Ajanı başlatılıyor...');

  const { data: kaynaklar, error } = await supabase
    .from('ajan_kaynaklar')
    .select('*')
    .eq('aktif', true);

  if (error || !kaynaklar?.length) {
    console.log('Aktif kaynak bulunamadı veya hata:', error?.message);
    return;
  }

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
  });

  for (const kaynak of kaynaklar) {
    console.log(`\n🔍 Taranıyor: ${kaynak.site_adi}`);
    const page = await context.newPage();

    try {
      await page.goto(kaynak.liste_url, { waitUntil: 'networkidle', timeout: 45000 });

      // Liste sayfasından tüm kampanya detay linklerini topla
      const linkler = await page.$$eval(
        `${kaynak.kart_selector} ${kaynak.link_selector}`,
        (els) => [...new Set(els.map((el) => el.href).filter(Boolean))]
      );

      console.log(`   Bulunan link sayısı: ${linkler.length}`);

      for (const link of linkler) {
        const detaySayfa = await context.newPage();
        try {
          await detaySayfa.goto(link, { waitUntil: 'domcontentloaded', timeout: 30000 });
          await detaySayfa.waitForTimeout(1500); // Dinamik içerik için kısa bekleme

          // Senin gösterdiğin seçicilerden HAM ve DOĞAL veriyi birebir al
          const baslik = (await detaySayfa.locator(kaynak.baslik_selector).first().innerText().catch(() => '')).trim();
          const tarihHam = (await detaySayfa.locator(kaynak.tarih_selector).first().innerText().catch(() => '')).trim();
          const detayHam = (await detaySayfa.locator(kaynak.detay_selector).first().innerText().catch(() => '')).trim();

          // 3 Katmanlı Doğrulama (Katman 1 & 2)
          const sonuc = ucKatmanliDogrula({ baslik, tarihHam, detayHam });

          if (!sonuc.gecti) {
            if (!sonuc.atla) {
              console.log(`   ⚠️ Onay kuyruğuna atıldı: ${link} (${sonuc.neden})`);
              await kuyrugaAt(kaynak, link, baslik, tarihHam, detayHam, sonuc.neden);
            }
            continue;
          }

          // Katman 3: Veritabanı Tekilleştirme ve Değişiklik Kontrolü
          const { data: mevcut } = await supabase
            .from('kampanya')
            .select('id, bitis_date, detay')
            .eq('link', link)
            .maybeSingle();

          if (mevcut) {
            // Sadece tarih veya içerik gerçekten değiştiyse güncelle
            if (mevcut.bitis_date !== sonuc.bitisDate || mevcut.detay !== detayHam) {
              await supabase
                .from('kampanya')
                .update({ bitis_date: sonuc.bitisDate, detay: detayHam })
                .eq('id', mevcut.id);
              console.log(`   🔄 Güncellendi: ${baslik}`);
            }
          } else {
            // Yeni kampanyayı doğrudan kampanya tablosuna yaz
            const { error: insertErr } = await supabase.from('kampanya').insert([
              {
                baslik,
                link,
                fayd_marka: kaynak.fayd_marka,
                yapan_marka: null,
                bitis_date: sonuc.bitisDate,
                slug: slugOlustur(baslik),
                detay: detayHam,
                kampanya_turu: null,
                gecerli_sektor_id: null
              }
            ]);

            if (insertErr) {
              console.log(`   ❌ DB Yazma Hatası: ${insertErr.message}`);
            } else {
              console.log(`   ✅ Eklendi: ${baslik} (Bitiş: ${sonuc.bitisDate})`);
            }
          }
        } catch (err) {
          console.log(`   ⚠️ Sayfa okunamadı (${link}): ${err.message}`);
        } finally {
          await detaySayfa.close();
        }
      }

      // Son tarama zamanını güncelle
      await supabase
        .from('ajan_kaynaklar')
        .update({ son_tarama: new Date().toISOString() })
        .eq('id', kaynak.id);
    } catch (err) {
      console.error(`❌ Kaynak hatası (${kaynak.site_adi}):`, err.message);
    } finally {
      await page.close();
    }
  }

  await browser.close();
  console.log('\n🏁 Haftalık tarama tamamlandı.');
}

calistir();