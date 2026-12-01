// GERÇEK SİSTEM — Emlak ofisinin WhatsApp numarasına gelen mesajları yapay zekâ yanıtlar,
// müşteri talebini kaydeder, danışmanların Google Takvim'lerinden boş saatleri okur,
// gösterim/değerleme randevusunu takvime yazar, ofise bildirim gönderir.
// Müşteri ilan ekran görüntüsü gönderirse yapay zekâ okur.
const crypto = require("crypto");
const { CLINIC, STAFF, calendarOf } = require("../lib/config");
const { runAgent, makeCalendarTools } = require("../lib/agent");
const google = require("../lib/google");
const store = require("../lib/store");
const wa = require("../lib/wa");

const staffCal = (id) => calendarOf(STAFF.find((s) => s.id === id) || STAFF[0]);

async function notifyStaff(kind, data) {
  const to = process.env.STAFF_NUMBER;
  if (!to) return;
  if (kind === "booking") {
    const when = `${data.b.gun} ${data.b.saat}`;
    if (process.env.STAFF_TEMPLATE) return wa.template(to, process.env.STAFF_TEMPLATE, [data.b.hasta_adi, `${data.b.tedavi_adi} (${data.b.uzman_adi})`, when, data.waId]);
    return wa.text(to, `🔔 *Yeni randevu (WhatsApp asistanı)*\n👤 ${data.b.hasta_adi}\n🏠 ${data.b.tedavi_adi}\n🤝 ${data.b.uzman_adi}\n📅 ${when}\n📞 +${data.waId}${data.b.not ? `\n📝 ${data.b.not}` : ""}`);
  }
  if (kind === "lead") {
    const t = data.t, tipler = { satilik_ariyor: "🔎 Satılık arıyor", kiralik_ariyor: "🔎 Kiralık arıyor", arsa_ariyor: "🌾 Arsa / arazi arıyor", yatirim: "📈 Yatırım danışmanlığı", satmak_istiyor: "🏷️ SATMAK istiyor (portföy)", kiraya_vermek_istiyor: "🔑 KİRAYA VERMEK istiyor (portföy)", diger: "💬 Diğer" };
    const body = [tipler[t.tip] || t.tip, t.musteri_adi && `👤 ${t.musteri_adi}`, t.mulk_turu && `🏠 ${t.mulk_turu}${t.oda ? " · " + t.oda : ""}`, t.bolge && `📍 ${t.bolge}`, t.butce_veya_beklenti && `💰 ${t.butce_veya_beklenti}`, t.detay && `📝 ${t.detay}`, `📞 +${data.waId}`].filter(Boolean).join("\n");
    if (process.env.STAFF_LEAD_TEMPLATE) return wa.template(to, process.env.STAFF_LEAD_TEMPLATE, [tipler[t.tip] || t.tip, t.musteri_adi || "-", [t.mulk_turu, t.oda, t.bolge, t.butce_veya_beklenti].filter(Boolean).join(", ") || "-", data.waId]);
    return wa.text(to, `📋 *Yeni talep*\n${body}`);
  }
  if (kind === "handoff") {
    if (process.env.STAFF_HANDOFF_TEMPLATE) return wa.template(to, process.env.STAFF_HANDOFF_TEMPLATE, [data.name || "Müşteri", data.waId, data.sebep]);
    return wa.text(to, `💬 *Yetkili isteniyor*\n👤 ${data.name || "-"} (+${data.waId})\n📝 ${data.sebep}\nYanıtla: https://wa.me/${data.waId}`);
  }
}

async function handleMessage(msg, profileName) {
  const waId = msg.from;
  if (!(await store.firstTime(msg.id))) return;
  wa.typing(msg.id).catch(() => {});

  // Mesajı yapay zekânın anlayacağı içeriğe çevir
  let content, historyText;
  if (msg.type === "text") {
    content = historyText = msg.text.body.slice(0, 1000);
  } else if (msg.type === "image") {
    const caption = (msg.image.caption || "").slice(0, 500);
    try {
      const img = await wa.downloadMedia(msg.image.id);
      content = [
        { type: "image", source: { type: "base64", media_type: img.media_type, data: img.data } },
        { type: "text", text: caption || "Bu ilanla / bu evle ilgileniyorum." },
      ];
      historyText = `[Müşteri bir fotoğraf/ilan ekran görüntüsü gönderdi] ${caption}`;
    } catch (e) {
      console.error(e);
      return wa.text(waId, "Görseli açamadım 🙏 İlan numarasını ya da linkini yazabilir misiniz?");
    }
  } else {
    const body = msg.interactive?.button_reply?.title || msg.interactive?.list_reply?.title || msg.button?.text;
    if (!body) return wa.text(waId, "Şu an yazılı mesajları ve ekran görüntülerini anlayabiliyorum 🙏 Nasıl bir ev aradığınızı ya da satmak istediğiniz mülkü yazabilirsiniz.");
    content = historyText = body;
  }

  const history = await store.getHistory(waId);
  const impl = makeCalendarTools({
    busyFor: (d, staffId) => google.busyFor(d, staffCal(staffId)),
    save: async (b) => {
      await google.createEvent(b, waId, staffCal(b.uzman));
      await notifyStaff("booking", { b, waId });
    },
    handoff: (sebep) => notifyStaff("handoff", { sebep, waId, name: profileName }),
    saveLead: async (t) => {
      const lead = { ...t, telefon: waId, whatsapp_adi: profileName || "", tarih: new Date().toISOString() };
      // İsteğe bağlı: talepleri Google Sheets / Make / Zapier'e gönder
      if (process.env.LEADS_WEBHOOK_URL) {
        await fetch(process.env.LEADS_WEBHOOK_URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(lead) }).catch((e) => console.error("Lead webhook", e));
      }
      await notifyStaff("lead", { t: lead, waId });
    },
  });

  let reply;
  try {
    ({ text: reply } = await runAgent({ history: [...history, { role: "user", content }], impl, patientName: profileName }));
  } catch (e) {
    console.error(e);
    reply = `Şu an kısa süreli bir yoğunluk var 🙏 Lütfen birazdan tekrar yazın ya da ${CLINIC.phoneDisplay} numarasını arayın.`;
    await notifyStaff("handoff", { sebep: "Asistan hata verdi, müşteriye dönüş yapın.", waId, name: profileName });
  }

  history.push({ role: "user", content: historyText }, { role: "assistant", content: reply });
  await store.saveHistory(waId, history);
  await wa.text(waId, reply);
}

function readRaw(req) {
  return new Promise((resolve, reject) => {
    let d = "";
    req.on("data", (c) => (d += c));
    req.on("end", () => resolve(d));
    req.on("error", reject);
  });
}

module.exports = async (req, res) => {
  if (req.method === "GET") {
    const q = req.query || {};
    if (q["hub.mode"] === "subscribe" && q["hub.verify_token"] === process.env.VERIFY_TOKEN) return res.status(200).send(q["hub.challenge"]);
    return res.status(403).send("Doğrulama başarısız");
  }
  if (req.method !== "POST") return res.status(405).end();
  const raw = await readRaw(req);
  if (process.env.APP_SECRET) {
    const sig = req.headers["x-hub-signature-256"] || "";
    const exp = "sha256=" + crypto.createHmac("sha256", process.env.APP_SECRET).update(raw).digest("hex");
    if (sig.length !== exp.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(exp))) return res.status(401).send("Geçersiz imza");
  }
  let body;
  try { body = JSON.parse(raw); } catch { return res.status(400).end(); }
  try {
    for (const entry of body.entry || []) for (const change of entry.changes || []) {
      const v = change.value || {};
      const name = v.contacts?.[0]?.profile?.name;
      for (const msg of v.messages || []) await handleMessage(msg, name);
    }
  } catch (e) { console.error(e); }
  return res.status(200).send("OK");
};
