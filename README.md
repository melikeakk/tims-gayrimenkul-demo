# TİMS Gayrimenkul — Web Sitesi + WhatsApp Yapay Zekâ Asistanı

**Tek demo linki:** `https://<proje-adın>.vercel.app`
- `/` → fotoğraflı web sitesi. Arama kutusu (Satılık / Kiralık / Evimi satmak), ilan platformu butonları, kategoriler, mülk sahibi bölümü, bölgeler, ekip, Google puanı, saatler, SSS. Tüm WhatsApp butonları doğrudan `wa.me/905522711806`'i açar.
- `/whatsapp` → yapay zekâ asistanının canlı demosu: müşteri ekranı + ofis ekranı (bildirimler, **talep listesi**, 2 danışman takvimi) + otomasyon simülasyonları.
- `/neden` → "Bu sistem ofisinize ne kazandırır?" sayfası: emlakçının 6 derdi → çözüm, mevcut durum, **yıllık ek hizmet bedeli hesaplayıcı**. Alttaki `SATICI_WA` satırına kendi numaranı yaz.

## ⚠️ İlk iş: ilan linklerini koy (2 dk)
`index.html` en alttaki `LISTINGS` kısmına ofisin **mağaza linklerini** yapıştır:
```js
const LISTINGS = {
  sahibinden: "https://....sahibinden.com",
  hepsiemlak: "https://www.hepsiemlak.com/emlak-ofisi/....",
  emlakjet:   "https://www.emlakjet.com/emlak-ofisleri-detay/...."
};
```
Linki bulmak için: sahibinden'de ofisin herhangi bir ilanını aç → ilan veren kısmındaki mağaza adına tıkla → adres çubuğundaki linki kopyala. Boş kalırsa butonlar platformda genel bir aramaya/bölge sayfasına gider. `whatsapp.html` içindeki `LIST_URL` ve gerçek sistem için Vercel'de `SAHIBINDEN_URL` / `HEPSIEMLAK_URL` / `EMLAKJET_URL` değişkenlerini de aynı linklerle doldur.

## Emlak için neler var?
- **İki tür müşteri:** Ev arayan (satılık/kiralık → oda, bölge, bütçe) ve **mülk sahibi** (sat/kirala → ücretsiz değerleme). Mülk sahibi talepleri "PORTFÖY" olarak işaretlenir ve ofise ayrıca bildirilir.
- **Talep kaydı:** Asistan her talebi `talep_kaydet` aracıyla kaydeder; ofise WhatsApp bildirimi gider. `LEADS_WEBHOOK_URL` tanımlarsan talepler Google Sheets / Make / Zapier'e de düşer.
- **Randevu türleri:** Yer gösterme (60 dk), ücretsiz değerleme (60 dk), ofiste görüşme, telefonla görüşme. Her danışmanın ayrı takvimi var; asistan iki takvime bakıp boş saat önerir.
- **İlan ekran görüntüsü:** Müşteri sahibinden'deki ilanın ekran görüntüsünü atarsa yapay zekâ okur, özetler, gösterim randevusu önerir; ilanın güncel durumunu uydurmaz, danışmana sorar.
- **Güvenlik kuralları:** Asistan asla ilan/fiyat/değerleme rakamı uydurmaz; asla kaparo/IBAN istemez ve müşteriyi bu konuda uyarır; komisyon oranı söylemez (yasal sınırlar içinde ve yazılı bildirildiğini söyler); pazarlık/teklif danışmana aktarılır.
- **e-Devlet yetkisi:** 1 Şubat 2026'dan itibaren ilan için mülk sahibinden e-Devlet üzerinden yetki zorunlu; asistan mülk sahiplerine bunu anlatır.
- **Dil:** Müşteri hangi dilde yazarsa o dilde cevap verir (expat ve diplomat aileler için İngilizce).

## Gerçek sistem kurulumu (ofis "evet" derse)
Önceki kurulumlarla aynı (Meta WhatsApp Cloud API, Google servis hesabı, Upstash). Farklar:

| Değişken | Değer |
|---|---|
| `GOOGLE_CALENDAR_ID_OSMAN` / `GOOGLE_CALENDAR_ID_EKIP` | iki danışmanın takvim kimlikleri |
| `STAFF_NUMBER` | `905522711806` (bildirimlerin gideceği numara) |
| `STAFF_TEMPLATE` / `STAFF_LEAD_TEMPLATE` / `STAFF_HANDOFF_TEMPLATE` | `yeni_randevu` / `yeni_talep` / `yetkili_talebi` |
| `REMINDER_TEMPLATE` / `FOLLOWUP_TEMPLATE` | `randevu_hatirlatma` / `gosterim_sonrasi` |
| `LEADS_WEBHOOK_URL` | (isteğe bağlı) Google Sheets'e yazan Apps Script / Make webhook'u |
| `SAHIBINDEN_URL`, `HEPSIEMLAK_URL`, `EMLAKJET_URL` | mağaza linkleri |
| `GOOGLE_REVIEW_URL` | Google İşletme Profili yorum linki |
| diğerleri | `ANTHROPIC_API_KEY`, `WHATSAPP_TOKEN`, `PHONE_NUMBER_ID`, `VERIFY_TOKEN`, `APP_SECRET`, `GOOGLE_SERVICE_ACCOUNT_JSON`, `CRON_SECRET` |

**Şablonlar (Utility, Türkçe):**
- `randevu_hatirlatma`: Merhaba {{1}}, yarın saat {{2}}'de {{3}} randevunuz var (danışman: {{4}}). Gelemeyecekseniz bu mesaja yanıt vermeniz yeterli. Ofisimiz WhatsApp'tan kaparo veya IBAN istemez.
- `gosterim_sonrasi`: Merhaba {{1}}, dünkü {{2}} için teşekkür ederiz. Görüşlerinizi bu mesaja yazabilirsiniz; memnun kaldıysanız yorumunuz bizi çok mutlu eder: {{3}}
- `yeni_talep` (ofise): Yeni talep: {{1}} – {{2}}, {{3}}. Telefon: +{{4}}.
- `yeni_randevu` (ofise): Yeni randevu: {{1}} – {{2}}, {{3}}. Telefon: +{{4}}.

## Ofisten alınacaklar / teyit edilecekler
- İlan mağaza linkleri (yukarıda), yetki belge numarası (footer), KVKK aydınlatma metni.
- Ekip: Osman Bey ve Saha danışmanı isimleri Google yorumlarından alındı; unvan, soyad ve fotoğrafları ofisle teyit et.
- Çalışma saatleri (Google Haritalar'dan: hafta içi 09:30–18:30, cumartesi 10:30–18:30, pazar kapalı).
- SSS'deki "Kaparo yalnızca ofiste, WhatsApp'tan IBAN istemeyiz" ifadesi ofisin gerçek uygulamasıyla aynı olmalı.
- Fotoğraflar Unsplash'ten temsili görsellerdir (Unsplash License); canlıda ofisin kendi portföy fotoğraflarıyla değiştir.

## İkinci aşama fikirleri
Yeni ilan girildiğinde kriteri uyan bekleyen müşterilere otomatik eşleşme mesajı (talepler Sheets'te tutulursa kolay), kira kontratı bitimine 60 gün kala ev sahibine hatırlatma, haftalık "kaç talep / kaç portföy / kaç gösterim" raporu.


## TİMS'e özel notlar
- Ofisle teyit edin: Osman Bey'in tam adı ve unvanı, saha ekibinin isimleri, yetki belge numarası, çalışma saatleri (Google'da her gün 09:00–19:00 görünüyor).
- `index.html` içindeki `LISTINGS` alanına ofisin sahibinden / hepsiemlak / emlakjet mağaza linklerini yapıştırın.
- Arsa gezisi (90 dk) ve yatırım görüşmesi (45 dk) yalnızca Osman Bey'in takvimine düşer; villa gösterimi ve ofis görüşmesi saha danışmanına da atanabilir (`lib/config.js` → STAFF).
- Asistan kesin imar/emsal bilgisi vermez, getiri vaat etmez, WhatsApp'tan kaparo/IBAN istemez.
