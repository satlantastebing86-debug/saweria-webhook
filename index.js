const express = require("express");
const crypto  = require("crypto");
const app     = express();
app.use(express.json());

// Kunci diambil dari Railway → Variables → SECRET_KEY
const KEY = process.env.SECRET_KEY;
const cekKey = (req, res, next) =>
  KEY && req.params.key === KEY ? next() : res.sendStatus(403);

let donationQueue  = [];
let latestDonation = null;

// HEALTH CHECK
app.get("/", (req, res) => {
  res.json({
    status:       "online",
    versi:        2,
    secretExists: !!KEY,
    queueLength:  donationQueue.length,
    latestDonation: latestDonation
      ? { donor: latestDonation.donorName, amount: latestDonation.amount }
      : null,
  });
});

// SAWERIA WEBHOOK  →  POST /saweria/KUNCI
app.post("/saweria/:key", cekKey, (req, res) => {
  console.log("[Saweria] Webhook:", JSON.stringify(req.body));

  const raw = req.body || {};
  const donorName = raw.donator_name || raw.donatur_name || raw.donor_name || raw.name || "Anonymous";
  const amount    = parseInt(raw.amount_raw || raw.amount || raw.nominal || 0, 10);
  const message   = raw.message || raw.pesan || "";
  const avatarUrl = raw.avatar_url || raw.donatur_avatar || "";
  const donorUserId = raw.roblox_user_id || raw.roblox_id || null;

  if (!amount || amount <= 0) {
    console.warn("[Saweria] Amount tidak valid, skip.");
    return res.status(200).send("OK (skipped)");
  }

  const donation = {
    id: crypto.randomUUID(),
    donorName,
    amount,
    message,
    avatarUrl,
    donorUserId: donorUserId ? String(donorUserId) : null,
    timestamp: Date.now(),
  };

  donationQueue.push(donation);
  latestDonation = donation;
  console.log(`[Saweria] ✅ ${donorName} — Rp${amount.toLocaleString("id-ID")}`);
  res.status(200).send("OK");
});

// ROBLOX POLLING  →  GET /poll-donation/KUNCI
app.get("/poll-donation/:key", cekKey, (req, res) => {
  const first = donationQueue.shift();   // satu donasi per panggilan
  if (!first) return res.json({ hasDonation: false });

  console.log(`[Poll] Roblox ambil: ${first.donorName} — Rp${first.amount.toLocaleString("id-ID")}`);
  res.json({ hasDonation: true, ...first, pending: donationQueue.length });
});

// DEBUG (hanya aktif kalau DEBUG_SECRET diisi)
app.get("/debug", (req, res) => {
  const secret = process.env.DEBUG_SECRET;
  if (!secret || req.query.key !== secret) return res.sendStatus(403);
  res.json({ queueLength: donationQueue.length, latestDonation, queue: donationQueue.slice(0, 10) });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`[Railway] ✅ Server port ${PORT}`);
  console.log(`[Railway] SECRET_KEY: ${KEY ? "ADA ✅" : "TIDAK ADA ❌"}`);
});
