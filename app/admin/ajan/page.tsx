'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

export default function AjanKontrolPage() {
  const [kaynaklar, setKaynaklar] = useState<any[]>([]);
  const [kuyrukSayisi, setKuyrukSayisi] = useState(0);
  const [calisiyor, setCalisiyor] = useState(false);
  const [mesaj, setMesaj] = useState('');

  async function verileriGetir() {
    const { data: kData } = await supabase
      .from('ajan_kaynaklar')
      .select('*')
      .order('created_at', { ascending: false });

    const { count } = await supabase
      .from('ajan_onay_kuyrugu')
      .select('*', { count: 'exact', head: true })
      .eq('durum', 'bekliyor');

    setKaynaklar(kData || []);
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
      if (!res.ok) throw new Error(data.error);
      setMesaj('✅ ' + data.mesaj);
    } catch (err: any) {
      setMesaj('❌ Hata: ' + err.message);
    } finally {
      setCalisiyor(false);
    }
  }

  async function durumDegistir(id: string, mevcutDurum: boolean) {
    await supabase
      .from('ajan_kaynaklar')
      .update({ aktif: !mevcutDurum })
      .eq('id', id);
    verileriGetir();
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

        <button
          onClick={ajaniTetikle}
          disabled={calisiyor}
          className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg disabled:opacity-50"
        >
          {calisiyor ? 'Başlatılıyor...' : '▶ Ajanı Şimdi Çalıştır'}
        </button>
      </div>

      {mesaj && (
        <div className="p-3 rounded-lg bg-gray-100 text-sm font-medium">
          {mesaj}
        </div>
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
              <th className="p-3">Son Tarama</th>
              <th className="p-3">Durum</th>
              <th className="p-3 text-right">İşlem</th>
            </tr>
          </thead>
          <tbody>
            {kaynaklar.map((k) => (
              <tr key={k.id} className="border-b last:border-0">
                <td className="p-3 font-medium">{k.site_adi}</td>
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
                <td className="p-3 text-right">
                  <button
                    onClick={() => durumDegistir(k.id, k.aktif)}
                    className="text-blue-600 hover:underline text-xs font-medium"
                  >
                    {k.aktif ? 'Pasife Al' : 'Aktif Et'}
                  </button>
                </td>
              </tr>
            ))}
            {kaynaklar.length === 0 && (
              <tr>
                <td colSpan={4} className="p-6 text-center text-gray-400">
                  Henüz kaynak site eklenmedi.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}