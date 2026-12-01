// WhatsApp Cloud API yardımcıları
const GRAPH = "https://graph.facebook.com/v21.0";

async function send(payload) {
  const r = await fetch(`${GRAPH}/${process.env.PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", ...payload }),
  });
  if (!r.ok) console.error("WhatsApp API hatası:", r.status, await r.text());
  return r.ok;
}

const text = (to, body) => send({ recipient_type: "individual", to, type: "text", text: { body, preview_url: true } });

// Onaylı şablon mesaj (24 saat penceresi dışındaki mesajlar için zorunlu)
const template = (to, name, params, lang = "tr") =>
  send({
    to,
    type: "template",
    template: { name, language: { code: lang }, components: [{ type: "body", parameters: params.map((p) => ({ type: "text", text: String(p) })) }] },
  });

// Mesajı "okundu" yap + "yazıyor…" göster
const typing = (messageId) => send({ status: "read", message_id: messageId, typing_indicator: { type: "text" } });

// Müşterinin gönderdiği fotoğrafı indir → { media_type, data(base64) }
async function downloadMedia(mediaId) {
  const h = { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` };
  const meta = await (await fetch(`${GRAPH}/${mediaId}`, { headers: h })).json();
  if (!meta.url) throw new Error("Medya bulunamadı");
  if (meta.file_size && meta.file_size > 4.5 * 1024 * 1024) throw new Error("Fotoğraf çok büyük");
  const buf = Buffer.from(await (await fetch(meta.url, { headers: h })).arrayBuffer());
  return { media_type: meta.mime_type || "image/jpeg", data: buf.toString("base64") };
}

module.exports = { send, text, template, typing, downloadMedia };
