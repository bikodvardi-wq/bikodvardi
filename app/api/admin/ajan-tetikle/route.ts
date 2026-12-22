import { NextResponse } from 'next/server';

export async function POST() {
  try {
    const token = process.env.GITHUB_TOKEN;
    const repo = process.env.GITHUB_REPO; // örn: "buket/bikodvardi"

    if (!token || !repo) {
      return NextResponse.json(
        { error: 'GITHUB_TOKEN veya GITHUB_REPO eksik.' },
        { status: 500 }
      );
    }

    const res = await fetch(
      `https://api.github.com/repos/${repo}/actions/workflows/haftalik-ajan.yml/dispatches`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github.v3+json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ref: 'main' }), // Ana dalın 'master' ise 'master' yap
      }
    );

    if (!res.ok) {
      const hata = await res.text();
      return NextResponse.json({ error: `GitHub Hatası: ${hata}` }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      mesaj: 'Ajan başlatıldı! 1-2 dakika içinde yeni veriler veritabanına düşecektir.',
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}