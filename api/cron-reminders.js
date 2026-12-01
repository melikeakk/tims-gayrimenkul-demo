// Her sabah çalışır (vercel.json → crons). Meta'da onaylı şablonlar gerekir.
//  REMINDER_TEMPLATE : yarınki randevulara hatırlatma                 ({{1}} ad, {{2}} saat, {{3}} randevu türü, {{4}} danışman)
//  FOLLOWUP_TEMPLATE : dünkü gösterim/değerleme sonrası takip + yorum ({{1}} ad, {{2}} randevu türü, {{3}} Google yorum linki)
const google = require("../lib/google");
const wa = require("../lib/wa");
const S = require("../lib/slots");
const { CLINIC, STAFF, calendarOf } = require("../lib/config");

const day = (o) => S.ymd(new Date(S.nowIst().getTime() + o * 864e5));
const firstName = (p) => (p.hasta_adi || "").split(" ")[0] || "Merhaba";
const calendars = () => [...new Set(STAFF.map(calendarOf).filter(Boolean))];

async function eventsOn(dateStr) {
  const all = [];
  for (const c of calendars()) all.push(...(await google.botEventsOn(dateStr, c)));
  return all.filter((e) => e.extendedProperties?.private?.wa_id);
}

async function sendAll(templateEnv, dateOffset, params) {
  const name = process.env[templateEnv];
  if (!name) return { atlandi: `${templateEnv} tanımlı değil` };
  const events = await eventsOn(day(dateOffset));
  let sent = 0;
  for (const e of events) if (await wa.template(e.extendedProperties.private.wa_id, name, params(e, e.extendedProperties.private))) sent++;
  return { hedef: events.length, gonderilen: sent };
}

module.exports = async (req, res) => {
  if (process.env.CRON_SECRET && req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return res.status(401).send("Yetkisiz");
  const out = {};
  out.hatirlatma = await sendAll("REMINDER_TEMPLATE", 1,
    (e, p) => [firstName(p), (e.start?.dateTime || "").slice(11, 16), (p.tedavi_adi || "randevu").toLocaleLowerCase("tr"), p.uzman_adi || "danışmanımız"]);
  out.takip = await sendAll("FOLLOWUP_TEMPLATE", -1,
    (e, p) => [firstName(p), (p.tedavi_adi || "görüşme").toLocaleLowerCase("tr"), CLINIC.reviewUrl || CLINIC.mapsUrl]);
  return res.status(200).json(out);
};
