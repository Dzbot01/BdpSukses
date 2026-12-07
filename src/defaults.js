export const PRIMARY_ADMIN_EMAIL = 'servindo342@gmail.com';

/** URL logo lama pada bundle produksi — dipetakan otomatis ke logo SMK Globin oleh mediaInterceptor. */
export const LEGACY_LOGO_URL = 'https://cdn.phototourl.com/free/2026-04-23-7c5b3087-d424-412c-83d9-43f7388cabf9.jpg';

export const PORTAL_ASSETS = {
  logo: '/assets/portal/logo-smk-globin.png',
  favicon: '/favicon.png',
  roadmap: '/assets/portal/challenge-roadmap.webp',
  qris: '/assets/portal/qris-kontribusi.png',
  kontribusiBanner: 'https://cdn.phototourl.com/free/2026-04-23-e8e1f57a-6426-409c-bb44-cc0048394005.jpg',
};

export const DEFAULT_DEVELOPER_NOTE =
  'Terima kasih sudah menjadi bagian dari perjalanan BDP 2023–2026. Kontribusi teman-teman membantu biaya perpanjangan domain, server, dan pengembangan fitur portal kelas (Room Chat, Sorotan, Artikel, hingga arsip kenangan kita). Pilih opini domain di bawah — setiap dukungan sangat berarti agar rumah digital kita tetap hidup!';

export const DEFAULT_SITE_CONFIG = {
  configured: false,
  music: {
    title: 'Lagu Latar BDP 2023-2026',
    url: 'https://www.image2url.com/r2/default/audio/1777913496649-4bad056a-ef8f-4d51-bfa5-c4d3492fb78b.mp3',
  },
  ai_modal: {
    title: 'Tanya AI',
    assistantName: 'BDP Assistant',
    greeting:
      'Halo! Aku adalah AI Asisten BDP 2023-2026. Ada yang bisa aku bantu? Kamu bisa menanyakan sesuatu seperti berapa total member disini? Hingga hal kecil Seperti Siapa nama Ibu kantin disana',
    placeholder: 'Tulis pesan...',
    accentColor: '#2563eb',
    avatarUrl: PORTAL_ASSETS.logo,
    systemPrompt: '',
    endpoint: 'https://api.siputzx.my.id/api/ai/glm47flash',
    temperature: 0.7,
    quickPrompts: [
      'Berapa total member BDP 2023-2026?',
      'Siapa saja guru produktif BDP?',
      'Apa saja tempat PKL jurusan BDP?',
    ],
  },
  kontribusi: {
    bannerUrl: '',
    developerNote: DEFAULT_DEVELOPER_NOTE,
  },
  assets: {},
};
