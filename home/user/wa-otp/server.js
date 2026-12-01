/**
 * server.js — backend login nomor + OTP WhatsApp
 * Node 18+ (global fetch), Express 4/5
...
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("cloud: " + JSON.stringify(data.error || data).slice(0, 200));
}

Berpikir selama 1d
Upload File
index.html +1 more
Lihat

Berpikir selama 2d
Tangkap Layar
https://www.genspark.ai/api/files/s/djv7SRhs
Lihat
Tangkap Layar
https://www.genspark.ai/api/files/s/djv7SRhs?step=otp
Lihat

Berpikir selama 15d
Tampilan login "nomor + verifikasi OTP WhatsApp" sudah jadi, terdiri dari 3 layar dalam satu file HTML: input nomor → 6 kotak kode OTP → status berhasil. Kedua layar sudah saya render untuk memastikan tampilannya benar.

Layar 1 — input nomor (+62) Tampilan login dengan nomor WhatsApp

Layar 2 — verifikasi 6 digit + countdown kirim ulang Tampilan verifikasi kode OTP WhatsApp

📎 File:

index.html — https://www.genspark.ai/api/files/s/djv7SRhs (UI lengkap, bisa dibuka langsung di browser)
server.js — https://www.genspark.ai/api/files/s/DVB8K2I9 (backend kirim & verifikasi OTP)
Alur yang dipakai
User isi nomor → dinormalisasi 0812… / 812… / 62812… → 62812… (selalu disimpan dalam format 62).
Frontend POST /send-otp → server membuat kode sendiri (bukan browser), hash, simpan dengan TTL 5 menit, lalu kirim ke WhatsApp.
User isi 6 digit → POST /verify-otp → server bandingkan hash, maksimal 5 percobaan, kode hangus setelah dipakai.
Kalau backend belum jalan, halaman otomatis masuk mode demo — kode ditampilkan di kotak "Kode demo" dan diberi label jelas bahwa itu demo. Jadi tidak ada klaim palsu seolah pesan WhatsApp benar-benar terkirim.

Logika inti frontend
Normalisasi & validasi nomor Indonesia:

Copyfunction normalize(raw) {
  var d = String(raw).replace(/\D+/g, "");
  if (d.indexOf("62") === 0) d = d.slice(2);
  if (d.charAt(0) === "0") d = d.slice(1);
  if (d.charAt(0) !== "8") return { ok:false, reason:"awalan" };
  if (d.length < 8)  return { ok:false, reason:"pendek"  };
  if (d.length > 11) return { ok:false, reason:"panjang" };
  return { ok:true, e164:"62" + d };          // 6281234567890
}
Kirim OTP, dengan fallback ke mode demo bila endpoint belum tersedia:

Copyrequest("/send-otp", { phone: state.phone })
  .then(function () { state.demo = false; startOtpStep(); })
  .catch(function () {                        // backend belum ada
    state.demo = true;
    state.demoCode = String(Math.floor(100000 + Math.random() * 900000));
    startOtpStep();                           // kode ditampilkan = jelas demo
  });
6 kotak OTP: auto-advance, backspace mundur, dukung paste/autofill one-time-code, auto-submit saat digit ke-6 terisi:

Copyinput.addEventListener("input", function (e) {
  e.target.value = e.target.value.replace(/\D+/g, "").slice(-1);
  if (e.target.value && idx < otps.length - 1) otps[idx + 1].focus();
  if (getCode().length === 6) verify();
});

input.addEventListener("paste", function (e) {
  var t = (e.clipboardData || window.clipboardData).getData("text").replace(/\D+/g, "");
  if (!t) return;
  e.preventDefault();
  setCode(t.slice(0, 6));
  if (getCode().length === 6) verify();
});
State salah/benar: kotak bergetar merah + pesan error, dan countdown "Kirim ulang dalam 00:59" sebelum tombol kirim ulang aktif.

Backend: OTP dibuat & dikirim di server (kunci tidak pernah di frontend)
Copyconst OTP_TTL_MS = 5 * 60 * 1000;   // 5 menit
const RESEND_COOLDOWN = 60 * 1000;  // jeda kirim ulang
const MAX_VERIFY_TRIES = 5;

app.post("/send-otp", sendLimiter, async (req, res) => {
  const id = normalizeId(req.body.phone);          // 62812...
  if (!id) return res.status(400).json({ ok:false, error:"nomor_invalid" });

  if (prev && Date.now() - prev.sentAt < RESEND_COOLDOWN)
    return res.status(429).json({ ok:false, error:"cooldown" });

  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  store.set(id, {
    hash: crypto.createHmac("sha256", PEPPER).update(`${id}:${code}`).digest("hex"),
    expiresAt: Date.now() + OTP_TTL_MS, attempts: 0, sentAt: Date.now()
  });

  try { await sendWhatsApp(id, code); }
  catch (e) { store.delete(id); return res.status(502).json({ ok:false, error:"gagal_kirim" }); }

  return res.json({ ok:true, expires_in: 300 });    // `code` TIDAK dikirim ke browser
});
Verifikasi memakai perbandingan timingSafeEqual, lalu kode dihapus (one-time use) dan sesi dibuat lewat cookie httpOnly.

Pilihan pengiriman ke WhatsApp (sudah saya cek dokumentasinya)
Provider	Cara kirim	Catatan
Fonnte	POST https://api.fonnte.com/send, header Authorization: TOKEN (tanpa Bearer), parameter target, message, countryCode docs	Paling cepat untuk mulai di Indonesia, tidak perlu template. Set countryCode=0 karena nomor sudah 62812…
Wablas	GET https://wablas.com/api/send-message?token=TOKEN.SECRET&phone=…&message=…&flag=instant docs	Ada endpoint khusus "Send Message OTP" yang dikirim instan
WhatsApp Cloud API (Meta)	POST graph.facebook.com/v22.0/{phone_number_id}/messages, type: "template"	Wajib template kategori authentication: teks body-nya sudah ditetapkan Meta ("<CODE> is your verification code…") dan wajib punya tombol OTP (Copy code / One-tap / Zero-tap) Meta docs, Twilio help
Untuk Cloud API, tombol "Copy code" mengirim parameter coupon_code, bukan text:

Copycomponents: [
  { type: "body", parameters: [{ type: "text", text: code }] },
  { type: "button", sub_type: "copy_code", index: "0",
    parameters: [{ type: "coupon_code", coupon_code: code }] }
]
Contoh isi pesan teks (Fonnte/Wablas): Kode verifikasi Anda: 482913 — berlaku 5 menit. Jangan bagikan kode ini kepada siapa pun.

Checklist keamanan yang sudah diterapkan
Kode dibuat dengan crypto.randomInt, bukan Math.random.
Disimpan sebagai HMAC-SHA256 dengan pepper dari ENV — bukan plaintext.
TTL 5 menit, jeda kirim ulang 60 detik, batas 8 kirim/nomor/hari.
Maksimal 5 percobaan verifikasi, lalu kode dihapus.
Rate limit per IP untuk /send-otp dan /verify-otp (cegah SMS/WA bombing).
Respons tidak pernah memuat kode — kode hanya muncul di kotak demo ketika backend tidak ada.
Token provider hanya di server (ENV), tidak ada di HTML.
Cara menjalankan
Copynpm init -y && npm i express express-rate-limit
export OTP_PEPPER="string-acak-panjang-minimal-16-karakter"
export WA_PROVIDER=fonnte FONNTE_TOKEN="token-anda"
mkdir -p public && cp index.html public/
node server.js        # buka http://localhost:3000
Untuk produksi, ganti Map di server.js dengan Redis (TTL otomatis) agar tetap jalan saat multi-instance, dan simpan kode di hash + crypto.timingSafeEqual seperti contoh.

Mau saya lanjutkan ke salah satu ini: (a) versi React/Tailwind komponen, (b) tambah endpoint /me + middleware sesi JWT, atau (c) tinggal aktifkan provider tertentu (misal Cloud API) dengan template yang sudah disetujui?




Coba Genspark Design untuk membuat mockup login nomor telepon yang bisa Anda edit, lengkap dengan alur OTP WhatsApp. Jangan tampilkan lagi
Coba Genspark Design


Black Friday ·
50% DISKON
Upgrade

Tanyakan apa saja, buat apa saja




Tool Call
Function Name:
Write
Arguments:
file_path:
/home/user/wa-otp/server.js
content:
/**
 * server.js — backend login nomor + OTP WhatsApp
 * Node 18+ (global fetch), Express 4/5
 *
 * npm init -y && npm i express express-rate-limit
 * node server.js
 *
 * ENV wajib:
 *   OTP_PEPPER=<string acak panjang>
 *   WA_PROVIDER=fonnte | wablas | cloud
 *   FONNTE_TOKEN / WABLAS_* / WA_*  (lihat bagian provider)
 *   APP_ORIGIN=https://app.anda.com
 */
const express = require("express");
const crypto = require("crypto");
const rateLimit = require("express-rate-limit");

const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "10kb" }));

/* ================= KONFIGURASI ================= */
const OTP_TTL_MS        = 5 * 60 * 1000;   // kode berlaku 5 menit
const RESEND_COOLDOWN   = 60 * 1000;       // jeda kirim ulang 60 detik
const MAX_VERIFY_TRIES  = 5;               // maksimal percobaan per kode
const MAX_SEND_PER_DAY  = 8;               // batas kirim per nomor / hari
const PEPPER            = process.env.OTP_PEPPER || "";

if (PEPPER.length < 16) {
  console.error("OTP_PEPPER wajib di-set (min. 16 karakter).");
  process.exit(1);
}

/* ================= PENYIMPANAN =================
 * Map in-memory cukup untuk demo / 1 instance.
 * Produksi & multi-instance: pindahkan ke Redis dengan TTL,
 * kunci: `otp:<nomor>`, value: JSON entry di bawah.
 */
const store = new Map(); // key: e164 ("62812...")

function normalizeId(raw) {
  let d = String(raw || "").replace(/\D+/g, "");
  if (d.startsWith("62")) d = d.slice(2);
  if (d.startsWith("0")) d = d.slice(1);
  if (d.charAt(0) !== "8") return null;         // nomor seluler Indonesia
  if (d.length < 8 || d.length > 11) return null;
  return "62" + d;
}

const hashOtp = (id, code) =>
  crypto.createHmac("sha256", PEPPER).update(`${id}:${code}`).digest("hex");

function sameHash(a, b) {
  const A = Buffer.from(a);
  const B = Buffer.from(b);
  return A.length === B.length && crypto.timingSafeEqual(A, B);
}

/* ================= RATE LIMIT ================= */
const sendLimiter = rateLimit({ windowMs: 60 * 1000, max: 5,
  standardHeaders: true, legacyHeaders: false });

const verifyLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 20,
  standardHeaders: true, legacyHeaders: false });

/* ================= KIRIM OTP ================= */
app.post("/send-otp", sendLimiter, async (req, res) => {
  const id = normalizeId(req.body && req.body.phone);
  if (!id) return res.status(400).json({ ok: false, error: "nomor_invalid" });

  const prev = store.get(id);
  const now = Date.now();

  if (prev && now - prev.sentAt < RESEND_COOLDOWN) {
    return res.status(429).json({
      ok: false,
      error: "cooldown",
      retry_after: Math.ceil((RESEND_COOLDOWN - (now - prev.sentAt)) / 1000)
    });
  }

  const dayKey = new Date(now).toISOString().slice(0, 10);
  const sendsToday = prev && prev.dayKey === dayKey ? prev.sendsToday : 0;
  if (sendsToday >= MAX_SEND_PER_DAY) {
    return res.status(429).json({ ok: false, error: "batas_harian" });
  }

  // crypto.randomInt -> aman secara kriptografis (jangan pakai Math.random)
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");

  const entry = {
    hash: hashOtp(id, code),
    expiresAt: now + OTP_TTL_MS,
    attempts: 0,
    sentAt: now,
    dayKey,
    sendsToday: sendsToday + 1
  };
  store.set(id, entry);

  try {
    await sendWhatsApp(id, code);
  } catch (err) {
    store.delete(id);                                   // jangan tinggalkan kode hidup
    console.error("gagal kirim OTP:", err.message);
    return res.status(502).json({ ok: false, error: "gagal_kirim" });
  }

  // JANGAN pernah kirim `code` di response produksi.
  return res.json({ ok: true, expires_in: OTP_TTL_MS / 1000 });
});

/* ================= VERIFIKASI ================= */
app.post("/verify-otp", verifyLimiter, (req, res) => {
  const id = normalizeId(req.body && req.body.phone);
  const code = String((req.body && req.body.code) || "").replace(/\D+/g, "");

  if (!id) return res.status(400).json({ ok: false, error: "nomor_invalid" });
  if (code.length !== 6) return res.status(400).json({ ok: false, error: "kode_invalid" });

  const entry = store.get(id);
  if (!entry) return res.status(400).json({ ok: false, error: "tidak_ada_kode" });
  if (Date.now() > entry.expiresAt) {
    store.delete(id);
    return res.status(400).json({ ok: false, error: "kedaluwarsa" });
  }
  if (entry.attempts >= MAX_VERIFY_TRIES) {
    store.delete(id);
    return res.status(429).json({ ok: false, error: "terlalu_banyak_percobaan" });
  }
  entry.attempts += 1;

  if (!sameHash(hashOtp(id, code), entry.hash)) {
    return res.status(400).json({
      ok: false,
      error: "kode_salah",
      attempts_left: MAX_VERIFY_TRIES - entry.attempts
    });
  }

  store.delete(id);   // one-time use

  /* ---- Buat sesi. Ganti dengan session store / JWT Anda. ---- */
  const sessionId = crypto.randomBytes(32).toString("hex");
  res.cookie("sid", sessionId, {
    httpOnly: true, secure: true, sameSite: "lax", maxAge: 7 * 24 * 3600 * 1000
  });
  // TODO: simpan { sessionId -> userId } ; buat/lookup user berdasarkan nomor `id`.

  return res.json({ ok: true });
});

app.use(express.static("public"));   // index.html ditaruh di folder public/

app.listen(process.env.PORT || 3000, () =>
  console.log("Server jalan di http://localhost:3000")
);

/* ================= PROVIDER WHATSAPP ================= */
async function sendWhatsApp(id, code) {
  const provider = process.env.WA_PROVIDER || "fonnte";
  const text =
    `Kode verifikasi Anda: ${code}\n` +
    `Berlaku 5 menit. Jangan bagikan kode ini kepada siapa pun, ` +
    `termasuk yang mengaku dari pihak kami.`;

  if (provider === "fonnte") return viaFonnte(id, text);
  if (provider === "wablas") return viaWablas(id, text);
  if (provider === "cloud")  return viaCloudApi(id, code);
  throw new Error("provider tidak dikenal: " + provider);
}

/* --- 1. Fonnte (gateway lokal Indonesia, paling cepat mulai) --- */
async function viaFonnte(id, text) {
  const body = new URLSearchParams({
    target: id,            // "62812..."
    message: text,
    countryCode: "0"       // "0" = jangan ubah nomor, sudah berformat 62
  });

  const r = await fetch("https://api.fonnte.com/send", {
    method: "POST",
    headers: { Authorization: process.env.FONNTE_TOKEN }, // tanpa "Bearer"
    body
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data.status !== true) {
    throw new Error("fonnte: " + (data.reason || r.status));
  }
}

/* --- 2. Wablas --- */
async function viaWablas(id, text) {
  const token = process.env.WABLAS_TOKEN;       // token + secret, dipisah titik
  const domain = process.env.WABLAS_DOMAIN;     // dari dashboard, mis. "xxx.wablas.com"
  const url =
    `https://${domain}/api/send-message` +
    `?token=${encodeURIComponent(token)}` +
    `&phone=${id}` +
    `&message=${encodeURIComponent(text)}` +
    `&flag=instant`;

  const r = await fetch(url, { method: "GET" });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data.status === false) {
    throw new Error("wablas: " + JSON.stringify(data).slice(0, 160));
  }
}

/* --- 3. WhatsApp Cloud API resmi (butuh WABA + template disetujui Meta) ---
 * Template kategori "authentication": teks body-nya sudah ditentukan Meta
 * ("<CODE> is your verification code...") dan WAJIB punya tombol OTP
 * (Copy code / One-tap / Zero-tap). Yang Anda kirim hanya nilai kodenya.
 */
async function viaCloudApi(id, code) {
  const url =
    `https://graph.facebook.com/v22.0/${process.env.WA_PHONE_NUMBER_ID}/messages`;

  const body = {
    messaging_product: "whatsapp",
    to: id,
    type: "template",
    template: {
      name: process.env.WA_TEMPLATE_NAME,      // mis. "kode_verifikasi"
      language: { code: process.env.WA_TEMPLATE_LANG || "id" },
      components: [
        { type: "body", parameters: [{ type: "text", text: code }] },
        // Tombol "Copy code": parameter bernama coupon_code
        { type: "button", sub_type: "copy_code", index: "0",
          parameters: [{ type: "coupon_code", coupon_code: code }] }
        // Kalau tombolnya bertipe URL, ganti dengan:
        // { type: "button", sub_type: "url", index: "0",
        //   parameters: [{ type: "text", text: code }] }
      ]
    }
  };

  const r = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.WA_TOKEN}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("cloud: " + JSON.stringify(data.error || data).slice(0, 200));
}
