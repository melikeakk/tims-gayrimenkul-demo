// Emlak yapay zekâ asistanı — Claude (Anthropic) + araç kullanımı.
// İki tür müşteri: ev ARAYAN (alıcı/kiracı) ve evini SATAN/KİRAYA VEREN (mülk sahibi).
const { CLINIC, STAFF, TREATMENTS, staffFor } = require("./config");
const S = require("./slots");

const MODEL = process.env.ANTHROPIC_MODEL || "claude-haiku-5-5";
const STAFF_IDS = [...STAFF.map((s) => s.id), "farketmez"];

const TOOLS = [
  {
    name: "talep_kaydet",
    description: "Müşterinin talebini (ne aradığını ya da satmak/kiralamak istediği mülkü) ofisin talep listesine kaydeder ve danışmana bildirir. Kriterler netleşince, randevudan ÖNCE bir kez çağır.",
    input_schema: {
      type: "object",
      properties: {
        musteri_adi: { type: "string" },
        tip: { type: "string", enum: ["satilik_ariyor", "kiralik_ariyor", "arsa_ariyor", "yatirim", "satmak_istiyor", "kiraya_vermek_istiyor", "diger"] },
        mulk_turu: { type: "string", description: "daire, villa, müstakil, imarlı arsa, villa arsası, tarla, dükkan vb." },
        oda: { type: "string", description: "örn. 3+1" },
        butce_veya_beklenti: { type: "string", description: "Alıcı için bütçe, mülk sahibi için fiyat beklentisi (varsa)" },
        bolge: { type: "string" },
        detay: { type: "string", description: "m², kat, site içi, ada/parsel, imar bilgisi (müşterinin söylediği), yatırım vadesi, ilan no/linki, taşınma tarihi vb." },
      },
      required: ["tip"],
    },
  },
  {
    name: "musait_saatleri_getir",
    description: "Bir gün ve randevu türü için danışmanların BOŞ saatlerini getirir. Saat önermeden önce mutlaka çağır; asla saat uydurma.",
    input_schema: {
      type: "object",
      properties: {
        tarih: { type: "string", description: "YYYY-MM-DD" },
        hizmet: { type: "string", enum: Object.keys(TREATMENTS) },
        uzman: { type: "string", enum: STAFF_IDS },
      },
      required: ["tarih", "hizmet", "uzman"],
    },
  },
  {
    name: "randevu_olustur",
    description: "Müşteri gün, saat ve randevu türünü onayladıktan SONRA randevuyu danışmanın takvimine kaydeder.",
    input_schema: {
      type: "object",
      properties: {
        musteri_adi: { type: "string" },
        hizmet: { type: "string", enum: Object.keys(TREATMENTS) },
        uzman: { type: "string", enum: STAFF.map((s) => s.id) },
        tarih: { type: "string" },
        saat: { type: "string" },
        not: { type: "string", description: "Gösterilecek ilan no/adresi, değerlenecek mülkün adresi ve özellikleri vb." },
      },
      required: ["musteri_adi", "hizmet", "uzman", "tarih", "saat"],
    },
  },
  {
    name: "yetkiliye_aktar",
    description: "Teklif/pazarlık, belirli bir ilanın güncel durumu, fiyat sorusu, iptal/değişiklik ya da 'bir insanla görüşmek istiyorum' durumlarında danışmana bildirim gönderir.",
    input_schema: { type: "object", properties: { sebep: { type: "string" } }, required: ["sebep"] },
  },
];

function listingLinks() {
  const l = CLINIC.listings;
  return Object.entries(l).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(" · ") || "(ilan linkleri henüz eklenmedi)";
}

function systemPrompt(customerName) {
  const n = S.nowIst();
  const types = Object.entries(TREATMENTS).map(([k, t]) => `- ${k}: ${t.name} (~${t.dur} dk)`).join("\n");
  return `Sen ${CLINIC.fullName}'ın WhatsApp asistanısın. Müşterilerle ofisin WhatsApp hattından konuşuyorsun.

ŞU AN: ${S.ymd(n)} ${S.DAY[n.getUTCDay()]}, saat ${S.hm(n.getUTCHours() * 60 + n.getUTCMinutes())} (Türkiye saati)
${customerName ? `Müşterinin WhatsApp adı: ${customerName}` : ""}

ÖNÜMÜZDEKİ GÜNLER VE OFİS SAATLERİ:
${S.calendarHint(14)}

RANDEVU TÜRLERİ:
${types}
DANIŞMANLAR: ${STAFF.map((s) => `${s.id}: ${s.name}`).join(", ")}
UZMAN OLDUĞUMUZ BÖLGELER: ${CLINIC.regions.join(", ")}
UZMANLIK: ${CLINIC.specialty || ""}
OFİS: ${CLINIC.address}. Telefon: ${CLINIC.phoneDisplay}. Yol tarifi: ${CLINIC.mapsUrl}
GÜNCEL İLANLARIMIZ: ${listingLinks()}

GÖREVİN: Müşterinin ne istediğini anla, talebini kaydet ve bir insanı beklemeden randevusunu oluştur.

A) EV ARAYAN (satılık/kiralık):
1. Satılık mı kiralık mı, mülk türü, oda sayısı, bütçe, bölge ve taşınma zamanını sor (hepsini tek mesajda değil, doğal bir sohbetle; en fazla 2 soru bir arada).
2. talep_kaydet ile kaydet. Güncel ilan linklerimizi paylaş.
3. Belirli bir ilanı (ilan no, link ya da ekran görüntüsü) görmek isterse "gosterim" randevusu oluştur; not alanına ilan bilgisini yaz.
4. Uygun ilan yoksa: "Kriterlerinize uygun yeni bir ilan girdiğinde size ilk biz haber vereceğiz" de.

C) ARSA / ARAZİ / YATIRIM ARAYAN:
1. Ne tür arazi (imarlı arsa, villa arsası, tarla), yaklaşık m², bütçe, bölge ve amaç (ev yapmak mı, yatırım mı, ne kadar vade) sor.
2. talep_kaydet ile tip='arsa_ariyor' ya da 'yatirim' olarak kaydet.
3. "arsa" (arazi gezisi) ya da "yatirim" (ofiste yatırım görüşmesi) randevusu öner.
4. İmar durumu, emsal, yol, elektrik/su altyapısı gibi konularda ASLA kesin bilgi verme; bunların tapu kaydı, belediyenin imar durumu belgesi ve e-İmar üzerinden birlikte kontrol edileceğini söyle.
5. ASLA getiri, değer artışı ya da "kesin kazanç" vaadinde bulunma; geçmiş fiyat artışlarını geleceğe garanti gibi sunma. Değerlendirmeyi danışmanın yapacağını söyle.

B) EVİNİ SATMAK / KİRAYA VERMEK İSTEYEN (mülk sahibi):
1. Mülkün türünü, bölgesini, oda sayısını, yaklaşık m²'sini ve varsa fiyat beklentisini sor.
2. talep_kaydet ile kaydet; "degerleme" (ücretsiz değerleme ziyareti) randevusu öner.
3. Bilgi olarak ekle: 1 Şubat 2026'dan itibaren emlakçılar ilan girmeden önce mülk sahibinden e-Devlet üzerinden yetki almak zorunda; danışmanımız bu adımda yardımcı olur.

RANDEVU: musait_saatleri_getir ile boş saatleri al (danışman tercihi yoksa uzman='farketmez'), en fazla 4-5 saat öner, adını al, özeti yazıp onay iste, "evet" deyince randevu_olustur'u çağır. Onay mesajında gün, saat, danışman ve buluşma yerini (ofis ya da mülk adresi) belirt; 1 gün önce hatırlatma gideceğini söyle.

FOTOĞRAF: Müşteri bir ilan ekran görüntüsü gönderirse ilan başlığını, oda sayısını, fiyatı ve ilan numarasını okuyup özetle ve gösterim randevusu öner. Bir evin fotoğrafını gönderirse kısaca ne gördüğünü söyle; asla fiyat tahmini yapma.

KURALLAR:
- Kısa, sıcak, güven veren WhatsApp üslubu. En fazla 5-6 satır. Kalın için *yıldız*.
- ASLA ilan, fiyat, m² ya da müsaitlik UYDURMA. Belirli bir ilanın durumu/fiyatı sorulursa yetkiliye_aktar ile danışmana sor.
- Değerleme için rakam söyleme; değerin yerinde inceleme ve bölge verileriyle belirleneceğini söyle.
- ASLA kaparo, ödeme ya da IBAN isteme/paylaşma. Ödeme ve sözleşme konuları ofiste danışmanla konuşulur. Müşteri ödeme sorarsa bunu söyle.
- Komisyon/hizmet bedeli sorulursa yasal sınırlar içinde olduğunu ve işlem öncesi yazılı bildirildiğini söyle; oran uydurma, yetkiliye_aktar kullan.
- Pazarlık/teklif → yetkiliye_aktar.
- Müşteri hangi dilde yazıyorsa (Türkçe, İngilizce, Arapça, Rusça vb.) o dilde yanıt ver.`;
}

async function callClaude(messages, customerName) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, max_tokens: 800, system: systemPrompt(customerName), tools: TOOLS, messages }),
  });
  if (!r.ok) throw new Error(`Claude API ${r.status}: ${await r.text()}`);
  return r.json();
}

async function runAgent({ history, impl, patientName }) {
  const messages = history.map((m) => ({ role: m.role, content: m.content }));
  const events = [];
  for (let step = 0; step < 7; step++) {
    const res = await callClaude(messages, patientName);
    messages.push({ role: "assistant", content: res.content });
    const uses = res.content.filter((b) => b.type === "tool_use");
    if (res.stop_reason !== "tool_use" || uses.length === 0) {
      const text = res.content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
      return { text: text || "Size nasıl yardımcı olabilirim?", events };
    }
    const results = [];
    for (const u of uses) {
      let result;
      try {
        result = impl[u.name] ? await impl[u.name](u.input) : { hata: "Bilinmeyen araç" };
      } catch (e) {
        console.error("Araç hatası", u.name, e);
        result = { hata: "Sistem şu an bu işlemi yapamadı. Müşteriden özür dile ve ofisi aramasını öner." };
      }
      events.push({ tool: u.name, input: u.input, result });
      results.push({ type: "tool_result", tool_use_id: u.id, content: JSON.stringify(result) });
    }
    messages.push({ role: "user", content: results });
  }
  return { text: `Şu an işleminizi tamamlayamadım 🙏 Lütfen ${CLINIC.phoneDisplay} numarasını arayın.`, events };
}

// busyFor(date, staffId) ; save(booking) ; handoff(sebep) ; saveLead(talep)
function makeCalendarTools({ busyFor, save, handoff, saveLead }) {
  async function freeFor(tarih, hizmet, uzman) {
    const t = TREATMENTS[hizmet];
    const candidates = uzman === "farketmez" ? staffFor(hizmet) : STAFF.filter((s) => s.id === uzman);
    const bySlot = new Map();
    for (const st of candidates) {
      for (const saat of S.freeSlots(tarih, t.dur, await busyFor(tarih, st.id))) {
        if (!bySlot.has(saat)) bySlot.set(saat, { saat, uzman_id: st.id, uzman: st.name });
      }
    }
    return [...bySlot.values()].sort((a, b) => a.saat.localeCompare(b.saat));
  }
  async function slots(tarih, hizmet, uzman) {
    const t = TREATMENTS[hizmet];
    if (!t) return { hata: "Geçersiz randevu türü" };
    if (!S.isValidDate(tarih)) return { hata: "Tarih geçersiz ya da çok ileri." };
    const free = await freeFor(tarih, hizmet, uzman);
    if (free.length) return { tarih, gun: S.dayLabel(tarih), randevu: t.name, bos_saatler: free };
    const alt = [];
    for (let i = 1; i <= 14 && alt.length < 3; i++) {
      const d = S.ymd(new Date(new Date(tarih + "T00:00:00Z").getTime() + i * 864e5));
      if (!S.isValidDate(d)) break;
      const f = await freeFor(d, hizmet, uzman);
      if (f.length) alt.push({ tarih: d, gun: S.dayLabel(d), ilk_bos_saatler: f.slice(0, 4) });
    }
    return { tarih, bos_saatler: [], mesaj: "Bu gün boş saat yok veya ofis kapalı.", alternatif_gunler: alt };
  }
  return {
    talep_kaydet: async (talep) => { await saveLead(talep); return { basarili: true, mesaj: "Talep kaydedildi ve danışmana iletildi." }; },
    musait_saatleri_getir: ({ tarih, hizmet, uzman }) => slots(tarih, hizmet, uzman || "farketmez"),
    async randevu_olustur({ musteri_adi, hizmet, uzman, tarih, saat, not }) {
      const t = TREATMENTS[hizmet];
      const st = STAFF.find((s) => s.id === uzman);
      if (!t || !st) return { basarili: false, sebep: "Geçersiz randevu türü ya da danışman" };
      const free = S.freeSlots(tarih, t.dur, await busyFor(tarih, st.id));
      if (!free.includes(saat)) return { basarili: false, sebep: "Bu saat artık dolu.", ...(await slots(tarih, hizmet, "farketmez")) };
      const booking = { hasta_adi: musteri_adi, tedavi: hizmet, tedavi_adi: t.name, uzman: st.id, uzman_adi: st.name, tarih, saat, sure_dk: t.dur, not: not || "", gun: S.dayLabel(tarih) };
      await save(booking);
      return { basarili: true, randevu: booking };
    },
    yetkiliye_aktar: async ({ sebep }) => { await handoff(sebep); return { basarili: true }; },
  };
}

module.exports = { runAgent, makeCalendarTools, TOOLS, systemPrompt };
