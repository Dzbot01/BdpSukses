/* global j, wt */
import { usePortal } from './store.jsx';
import { getAssetUrl } from './mediaInterceptor.js';

const { useState, useEffect, useRef, useMemo } = j;
const motion = wt;

const MEMBER_NAMES = [
  'Dimas', 'Yusril', 'Aqil', 'Diaz', 'Romi', 'Fahri', 'Atikah', 'Aen', 'Septi', 'Fitri', 'Yusuf',
  'Haikal', 'M Rizky', 'Febri', 'Bayu', 'Raihan A', 'Rehan F', 'Riki', 'Firman', 'Fauzan', 'Risma',
  'Sela', 'Ramadhan', 'Yulfi', 'Fadhil', 'Baim', 'Imam', 'Nazar', 'Rafi', 'Reja', 'Dapit', 'Firman',
  'Rasya', 'Maulana', 'Mulyana', 'Riski P', 'Afdal', 'Ilham', 'Luthfi', 'Syauqi', 'Farel', 'Dinda', 'Pasya',
];

export const BASE_AI_SYSTEM_PROMPT = `Kamu adalah asisten AI untuk komunitas BDP 2023-2026.
Kamu tahu segala hal tentang jurusan Bisnis Daring dan Pemasaran (BDP).
BDP adalah jurusan yang mempelajari strategi bisnis digital, e-commerce, marketing digital, dan manajemen ritel.
Data Komunitas:
- Jumlah Member: 44 orang.
- Daftar Nama Member: ${MEMBER_NAMES.join(', ')}.
- Nama Developer Website: Dimas.
- Nama Ketua Kelas: Riki.
- Nama Wakil: Febri.
- Nama Guru Produktif: Ibu Diana Rahmi S. Pd., Ibu Andriani, Bapak Irwan Ruswandi S. M.
- Nama Ibu Kantin: Ibu Ade
- Harga Parkir: Rp. 1000
- Tempat PKL: Yogya Cimanggu, Yogya Dramaga dan PT. BAP (Balqis Argo Persada)
- Nama Guru kesiswaan: Pak Khoirul Muslihin dan Ibu Sarimaya
- Kriteria Developer: Suka belajar hal baru dan hobi dengan hal Digital, Koding dan Cyber Security
- Bu Lina : Dia itu Baik, Tegas, dan menjadi salah satu guru Favorit di SMK Globin termasuk kelas 12 BDP 2023-2036
- Bu Dian : Dia guru paling ditakuti karna sikap nya yang tegas yang menggambarkan realita Atasan di lingkungan kerja tetapi dia juga baik karna sikapnya lemah lembut
- Pak Irwan : Dia sangat cerdas dalam hal marketing, semua orang pasti punya kelebihan dan kekurangan dan kelebihan beliau dalah mempunyai sifat sabar yang tinggi
Jawablah pertanyaan dengan gaya bahasa yang ramah, membantu, dan sedikit santai namun profesional, Selalu berikan saran pertanyaan dari data ini dan selalu gunakan emoji agar terlihat hidup.`;

function SendIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" />
    </svg>
  );
}

function normalizeAiReply(raw) {
  let out = '';
  try {
    const parsed = JSON.parse(raw);
    if (parsed.data && typeof parsed.data === 'string') out = parsed.data;
    else if (parsed.result && typeof parsed.result === 'string') out = parsed.result;
    else out = parsed.message || parsed.response || raw;
  } catch {
    out = raw;
  }
  let text = String(out).replace(/\\n/g, '\n').replace(/\\"/g, '"').trim();
  if (text.startsWith('"') && text.endsWith('"')) {
    text = text.slice(1, -1).replace(/\\n/g, '\n').trim();
  }
  if (text.includes('{"') || text.includes('":')) {
    try {
      const m = text.match(/"(?:data|result|response|content)"\s*:\s*"((?:[^"\\]|\\.)*)"/);
      if (m && m[1]) text = m[1].replace(/\\n/g, '\n').replace(/\\"/g, '"').trim();
    } catch { /* abaikan */ }
  }
  return text || 'Maaf, respons kosong dari server AI.';
}

export function TanyaAiPage() {
  const { config, user } = usePortal();
  const ai = config.ai_modal || {};
  const assistantName = ai.assistantName || 'BDP Assistant';
  const greeting = ai.greeting || 'Halo! Ada yang bisa aku bantu seputar BDP 2023-2026?';
  const accent = /^#[0-9a-fA-F]{6}$/.test(ai.accentColor || '') ? ai.accentColor : '#2563eb';
  const aiAvatar = ai.avatarUrl || getAssetUrl('global.header-logo');
  const userAvatar = user?.avatar || getAssetUrl('tanya-ai.user-avatar');

  const [messages, setMessages] = useState(() => [{ role: 'ai', text: greeting }]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [online, setOnline] = useState(true);
  const scrollRef = useRef(null);

  // Bila admin memperbarui sapaan & percakapan belum dimulai user, sinkronkan pesan pembuka.
  useEffect(() => {
    setMessages((prev) => (prev.length === 1 && prev[0].role === 'ai' ? [{ role: 'ai', text: greeting }] : prev));
  }, [greeting]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, sending]);

  const fullSystemPrompt = useMemo(() => {
    const extra = String(ai.systemPrompt || '').trim();
    return extra ? `${BASE_AI_SYSTEM_PROMPT}\n\nInstruksi & Persona Tambahan dari Admin:\n${extra}` : BASE_AI_SYSTEM_PROMPT;
  }, [ai.systemPrompt]);

  const quickPrompts = Array.isArray(ai.quickPrompts) ? ai.quickPrompts.filter(Boolean) : [];

  const sendMessage = async (preset) => {
    const text = String(preset ?? input).trim();
    if (!text || sending) return;
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text }]);
    setSending(true);
    try {
      const endpoint = ai.endpoint || 'https://api.siputzx.my.id/api/ai/glm47flash';
      const temp = Number.isFinite(Number(ai.temperature)) ? Number(ai.temperature) : 0.7;
      const url = `${endpoint}?prompt=${encodeURIComponent(text)}&system=${encodeURIComponent(fullSystemPrompt)}&temperature=${temp}`;
      const res = await fetch(url, { method: 'GET', headers: { accept: '*/*' } });
      if (!res.ok) {
        setOnline(false);
        throw new Error(`HTTP ${res.status}`);
      }
      setOnline(true);
      const raw = await res.text();
      const reply = normalizeAiReply(raw);
      setMessages((prev) => [...prev, { role: 'ai', text: reply }]);
    } catch {
      setOnline(false);
      setMessages((prev) => [...prev, { role: 'ai', text: 'Maaf, sepertinya sistem sedang mengalami kendala. Coba lagi nanti ya!' }]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="bdp-ai-page" style={{ '--ai-accent': accent }}>
      <div className="bdp-ai-container">
        <div className="bdp-ai-page-head">
          <h1>{ai.title || 'Tanya AI'}</h1>
          <div className="bdp-ai-title-underline" style={{ background: accent }} />
        </div>

        <section className="bdp-ai-shell" aria-label={`Percakapan ${assistantName}`}>
          <header className="bdp-ai-shell-header">
            <div className="bdp-ai-identity">
              <div className="bdp-ai-avatar-ring">
                <img src={aiAvatar} alt={assistantName} />
              </div>
              <div>
                <h2>{assistantName}</h2>
                <div className="bdp-ai-status">
                  <span className={`bdp-ai-dot ${online ? 'is-online' : 'is-offline'}`} />
                  <span className={online ? 'is-online' : 'is-offline'}>{online ? 'Online' : 'Offline'}</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              className="bdp-ai-reset"
              onClick={() => { setMessages([{ role: 'ai', text: greeting }]); setOnline(true); }}
              title="Mulai percakapan baru"
            >
              ↺ Baru
            </button>
          </header>

          <div ref={scrollRef} className="bdp-ai-messages" aria-live="polite">
            {messages.map((msg, idx) => {
              const isAi = msg.role === 'ai';
              return (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`bdp-ai-row ${isAi ? 'is-ai' : 'is-user'}`}
                >
                  <div className={`bdp-ai-bubble-group ${isAi ? 'is-ai' : 'is-user'}`}>
                    <div className={`bdp-ai-msg-avatar ${isAi ? 'is-ai' : 'is-user'}`} style={!isAi && !user?.avatar ? {} : undefined}>
                      <img src={isAi ? aiAvatar : userAvatar} alt={isAi ? assistantName : (user?.name || 'Anda')} referrerPolicy="no-referrer" />
                    </div>
                    <div className={`bdp-ai-bubble ${isAi ? 'is-ai' : 'is-user'}`} style={!isAi ? { background: accent } : undefined}>
                      <p>{msg.text}</p>
                    </div>
                  </div>
                </motion.div>
              );
            })}
            {sending ? (
              <div className="bdp-ai-row is-ai">
                <div className="bdp-ai-bubble-group is-ai">
                  <div className="bdp-ai-msg-avatar is-ai"><img src={aiAvatar} alt={assistantName} /></div>
                  <div className="bdp-ai-bubble is-typing" aria-label="Sedang mengetik">
                    <span /><span /><span />
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          {quickPrompts.length > 0 ? (
            <div className="bdp-ai-quick" aria-label="Saran pertanyaan">
              {quickPrompts.map((q, i) => (
                <button key={`${q}-${i}`} type="button" onClick={() => sendMessage(q)} disabled={sending} style={{ borderColor: `${accent}55` }}>
                  {q}
                </button>
              ))}
            </div>
          ) : null}

          <form
            className="bdp-ai-composer"
            onSubmit={(e) => { e.preventDefault(); sendMessage(); }}
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={ai.placeholder || 'Tulis pesan...'}
              aria-label={ai.placeholder || 'Tulis pesan'}
            />
            <button type="submit" disabled={sending || !input.trim()} style={{ background: accent }} aria-label="Kirim pesan">
              <SendIcon />
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
