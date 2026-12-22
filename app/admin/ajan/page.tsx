'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

interface AjanKaynak {
  id: string;
  site_adi: string;
  fayd_marka: string;
  liste_url: string;
  kart_selector: string;
  link_selector: string;
  baslik_selector: string;
  tarih_selector: string;
  detay_selector: string;
  aktif: boolean;
  son_tarama: string | null;
}

interface Marka {
  id: string | number;
  ad?: string;
  isim?: string;
  marka_adi?: string;
  name?: string;
}

const BOS_FORM = {
  site_adi: '',
  fayd_marka: '',
  liste_url: '',
  kart_selector: '',
  link_selector: 'a',
  baslik_selector: 'h1',
  tarih_selector: '',
  detay_selector: '',
};

function markaAdiGetir(m: Marka): string {
  return m.ad || m.isim || m.marka_adi || m.name || String(m.id);
}

export default function AjanKontrolPage() {
  const [kaynaklar, setKaynaklar] = useState<AjanKaynak[]>([]);
  const [markalar, setMarkalar] = useState<Marka[]>([]);
  const [kuyrukSayisi, setKuyrukSayisi] = useState(0);
  const [calisiyor, setCalisiyor] = useState(false);
  const [mesaj, setMesaj] = useState('');
  const [formAcik, setFormAcik] = useState(false);
  const [kaydediliyor, setKaydediliyor] = useState(false);
  const [form, setForm] = useState(BOS_FORM);

  async function verileriGetir() {
    const [{ data: kData }, { data: mData }, { count }] = await Promise.all([
      supabase
        .from('ajan_kaynaklar')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase.from('marka').select('*'), // Tablo adın 'markalar' ise burayı değiştir
      supabase
        .from('ajan_onay_kuyrugu')
        .select('*', { count: 'exact', head: true })
        .eq('durum', 'bekliyor'),
    ]);

    setKaynaklar((kData as AjanKaynak[]) || []);

    const siraliMarkalar = ((mData as Marka[]) || []).sort((a, b) =>
      markaAdiGetir(a).localeCompare(markaAdiGetir(b), 'tr')
    );
    setMarkalar(siraliMarkalar);
    setKuyrukSayisi(count || 0);
  }

  useEffect(() => {
    verileriGetir();
  }, []);

  async function ajaniTetikle() {
    setCalisiyor(true);
    setMesaj('');
    try {
      const res = await fetch('/api/admin/ajan-tetikle', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Bilinmeyen hata');
      setMesaj('✅ ' + data.mesaj);
    } catch (err: unknown) {
      const hataMetni = err instanceof Error ? err.message : 'Bilinmeyen hata';
      setMesaj('❌ Hata: ' + hataMetni);
    } finally {
      setCalisiyor(false);
    }
  }

  async function kaynakEkle(e: React.FormEvent) {
    e.preventDefault();
    setKaydediliyor(true);
    setMesaj('');

    const { error } = await supabase.from('ajan_kaynaklar').insert([
      {
        site_adi: form.site_adi.trim(),
        fayd_marka: form.fayd_marka.trim(),
        liste_url: form.liste_url.trim(),
        kart_selector: form.kart_selector.trim(),
        link_selector: form.link_selector.trim(),
        baslik_selector: form.baslik_selector.trim(),
        tarih_selector: form.tarih_selector.trim(),
        detay_selector: form.detay_selector.trim(),
        aktif: true,
      },
    ]);

    setKaydediliyor(false);

    if (error) {
      setMesaj('❌ Kayıt hatası: ' + error.message);
      return;
    }

    setForm(BOS_FORM);
    setFormAcik(false);
    setMesaj('✅ Yeni kaynak site eklendi.');
    verileriGetir();
  }

  async function durumDegistir(id: string, mevcutDurum: boolean) {
    await supabase
      .from('ajan_kaynaklar')
      .update({ aktif: !mevcutDurum })
      .eq('id', id);
    verileriGetir();
  }

  async function kaynakSil(id: string, siteAdi: string) {
    if (!confirm(`"${siteAdi}" kaynağını silmek istediğine emin misin?`)) return;
    await supabase.from('ajan_kaynaklar').delete().eq('id', id);
    verileriGetir();
  }

  function iddenMarkaAdi(id: string): string {
    const bulunan = markalar.find((m) => String(m.id) === String(id));
    return bulunan ? markaAdiGetir(bulunan) : id;
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
        <div>
          <h1 className="text-2xl font-bold">Otonom Fırsat Ajanı</h1>
          <p className="text-sm text-gray-500">
            Haftalık otomatik tarama (Her Pazartesi 04:00) ve manuel kontrol
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setFormAcik(!formAcik)}
            className="px-4 py-2.5 border border-gray-300 hover:bg-gray-50 font-medium rounded-lg text-sm"
          >
            {formAcik ? 'Formu Kapat' : '+ Yeni Kaynak Site Ekle'}
          </button>

          <button
            onClick={ajaniTetikle}
            disabled={calisiyor}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg text-sm disabled:opacity-50"
          >
            {calisiyor ? 'Başlatılıyor...' : '▶ Ajanı Şimdi Çalıştır'}
          </button>
        </div>
      </div>

      {mesaj && (
        <div className="p-3 rounded-lg bg-gray-100 text-sm font-medium">
          {mesaj}
        </div>
      )}

      {/* Yeni Kaynak Ekleme Formu */}
      {formAcik && (
        <form onSubmit={kaynakEkle} className="p-5 border rounded-lg bg-gray-50 space-y-4">
          <h2 className="font-semibold text-base">Yeni Site Haritası (CSS Seçiciler)</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div>
              <label className="block font-medium mb-1">Site Adı *</label>
              <input
                required
                placeholder="Örn: Türk Telekom Kampanyaları"
                value={form.site_adi}
                onChange={(e) => setForm({ ...form, site_adi: e.target.value })}
                className="w-full p-2 border rounded bg-white"
              />
            </div>

            <div>
              <label className="block font-medium mb-1">Marka (fayd_marka) *</label>
              <select
                required
                value={form.fayd_marka}
                onChange={(e) => setForm({ ...form, fayd_marka: e.target.value })}
                className="w-full p-2 border rounded bg-white"
              >
                <option value="">-- Marka Seçin --</option>
                {markalar.map((m) => (
                  <option key={String(m.id)} value={String(m.id)}>
                    {markaAdiGetir(m)}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block font-medium mb-1">Kampanya Liste URL *</label>
              <input
                required
                type="url"
                placeholder="https://..."
                value={form.liste_url}
                onChange={(e) => setForm({ ...form, liste_url: e.target.value })}
                className="w-full p-2 border rounded bg-white"
              />
            </div>

            <div>
              <label className="block font-medium mb-1">Liste Kart Seçici (kart_selector) *</label>
              <input
                required
                placeholder="Örn: .campaign-card"
                value={form.kart_selector}
                onChange={(e) => setForm({ ...form, kart_selector: e.target.value })}
                className="w-full p-2 border rounded bg-white font-mono"
              />
            </div>

            <div>
              <label className="block font-medium mb-1">Detay Link Seçici (link_selector) *</label>
              <input
                required
                placeholder="Örn: a"
                value={form.link_selector}
                onChange={(e) => setForm({ ...form, link_selector: e.target.value })}
                className="w-full p-2 border rounded bg-white font-mono"
              />
            </div>

            <div>
              <label className="block font-medium mb-1">Detay Başlık Seçici (baslik_selector) *</label>
              <input
                required
                placeholder="Örn: h1"
                value={form.baslik_selector}
                onChange={(e) => setForm({ ...form, baslik_selector: e.target.value })}
                className="w-full p-2 border rounded bg-white font-mono"
              />
            </div>

            <div>
              <label className="block font-medium mb-1">Detay Tarih Seçici (tarih_selector) *</label>
              <input
                required
                placeholder="Örn: .campaign-date"
                value={form.tarih_selector}
                onChange={(e) => setForm({ ...form, tarih_selector: e.target.value })}
                className="w-full p-2 border rounded bg-white font-mono"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block font-medium mb-1">Detay İçerik/Koşullar Seçici (detay_selector) *</label>
              <input
                required
                placeholder="Örn: .campaign-terms"
                value={form.detay_selector}
                onChange={(e) => setForm({ ...form, detay_selector: e.target.value })}
                className="w-full p-2 border rounded bg-white font-mono"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormAcik(false)}
              className="px-4 py-2 text-sm border rounded-lg bg-white"
            >
              İptal
            </button>
            <button
              type="submit"
              disabled={kaydediliyor}
              className="px-5 py-2 text-sm bg-green-600 hover:bg-green-700 text-white font-medium rounded-lg disabled:opacity-50"
            >
              {kaydediliyor ? 'Kaydediliyor...' : 'Kaynağı Kaydet'}
            </button>
          </div>
        </form>
      )}

      {/* Özet Kartları */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 border rounded-lg">
          <div className="text-sm text-gray-500">Toplam Kaynak Site</div>
          <div className="text-2xl font-bold">{kaynaklar.length}</div>
        </div>
        <div className="p-4 border rounded-lg">
          <div className="text-sm text-gray-500">Aktif Kaynak</div>
          <div className="text-2xl font-bold text-green-600">
            {kaynaklar.filter((k) => k.aktif).length}
          </div>
        </div>
        <div className="p-4 border rounded-lg">
          <div className="text-sm text-gray-500">Onay Bekleyen Şüpheli Kayıt</div>
          <div className="text-2xl font-bold text-amber-600">{kuyrukSayisi}</div>
        </div>
      </div>

      {/* Kaynaklar Tablosu */}
      <div className="border rounded-lg overflow-hidden">
        <table className="w-full text-sm text-left">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="p-3">Site Adı</th>
              <th className="p-3">Marka</th>
              <th className="p-3">Son Tarama</th>
              <th className="p-3">Durum</th>
              <th className="p-3 text-right">İşlem</th>
            </tr>
          </thead>
          <tbody>
            {kaynaklar.map((k) => (
              <tr key={k.id} className="border-b last:border-0">
                <td className="p-3 font-medium">
                  <a
                    href={k.liste_url}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:underline text-blue-700"
                  >
                    {k.site_adi}
                  </a>
                </td>
                <td className="p-3 text-gray-700 font-medium">{iddenMarkaAdi(k.fayd_marka)}</td>
                <td className="p-3 text-gray-500">
                  {k.son_tarama
                    ? new Date(k.son_tarama).toLocaleString('tr-TR')
                    : 'Henüz taranmadı'}
                </td>
                <td className="p-3">
                  <span
                    className={`px-2 py-1 rounded text-xs font-medium ${
                      k.aktif
                        ? 'bg-green-100 text-green-700'
                        : 'bg-gray-200 text-gray-600'
                    }`}
                  >
                    {k.aktif ? 'Aktif' : 'Pasif'}
                  </span>
                </td>
                <td className="p-3 text-right space-x-3">
                  <button
                    onClick={() => durumDegistir(k.id, k.aktif)}
                    className="text-blue-600 hover:underline text-xs font-medium"
                  >
                    {k.aktif ? 'Pasife Al' : 'Aktif Et'}
                  </button>
                  <button
                    onClick={() => kaynakSil(k.id, k.site_adi)}
                    className="text-red-600 hover:underline text-xs font-medium"
                  >
                    Sil
                  </button>
                </td>
              </tr>
            ))}
            {kaynaklar.length === 0 && (
              <tr>
                <td colSpan={5} className="p-6 text-center text-gray-400">
                  Henüz kaynak site eklenmedi. Sağ üstten &quot;+ Yeni Kaynak Site Ekle&quot; butonuna basabilirsin.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}