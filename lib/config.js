// Emlak ofisi ayarları — başka bir emlakçı için sadece bu dosyayı değiştirmen yeterli.
const CLINIC = {
  name: "Tims Gayrimenkul",
  fullName: "TİMS Gayrimenkul",
  phoneDisplay: "0552 271 18 06",
  phoneIntl: "905522711806",
  address: "Kızılçaşar Mah. 4200. Cad. No:1/1 İç Kapı No:2, İncek, 06770 Gölbaşı / Ankara",
  mapsUrl: "https://www.google.com/maps/search/?api=1&query=39.8126621,32.7110691",
  reviewUrl: process.env.GOOGLE_REVIEW_URL || "",
  regions: ["İncek", "Kızılçaşar", "Hacılar", "Tulumtaş", "Taşpınar", "Gölbaşı"],
  specialty: "İncek ve çevresinde villa, site dairesi, arsa ve arazi; yatırım danışmanlığı",
  listings: {
    sahibinden: process.env.SAHIBINDEN_URL || "",
    hepsiemlak: process.env.HEPSIEMLAK_URL || "",
    emlakjet: process.env.EMLAKJET_URL || "",
  },
  // Haftanın 7 günü 09:00–19:00 (Google Haritalar'dan; ofisle teyit et)
  hours: { 0: [9, 19], 1: [9, 19], 2: [9, 19], 3: [9, 19], 4: [9, 19], 5: [9, 19], 6: [9, 19] },
  breaks: [],
  slotStep: 30,
  minLeadMinutes: 90,
  maxDaysAhead: 30,
};

// Danışmanlar — her birinin kendi Google Takvim'i (isim Google yorumlarından; ofisle teyit et)
const STAFF = [
  { id: "osman", name: "Osman Bey", calendarEnv: "GOOGLE_CALENDAR_ID_OSMAN", services: "*" },
  { id: "ekip", name: "Saha Danışmanı", calendarEnv: "GOOGLE_CALENDAR_ID_EKIP", services: ["gosterim", "ofis", "telefon"] },
];

const TREATMENTS = {
  gosterim:  { name: "Villa / daire gösterme", dur: 60 },
  arsa:      { name: "Arsa / arazi gezisi", dur: 90 },
  yatirim:   { name: "Yatırım danışmanlığı görüşmesi (ofiste)", dur: 45 },
  degerleme: { name: "Ücretsiz değerleme ziyareti", dur: 60 },
  ofis:      { name: "Ofiste görüşme", dur: 30 },
  telefon:   { name: "Telefonla görüşme", dur: 30 },
};

const staffFor = (serviceId) => STAFF.filter((s) => s.services === "*" || s.services.includes(serviceId));
const calendarOf = (staff) => process.env[staff.calendarEnv] || process.env.GOOGLE_CALENDAR_ID;

module.exports = { CLINIC, STAFF, TREATMENTS, staffFor, calendarOf };
