import { recordSecurityEvent, enforceIpBlock } from "./_lib/securityMonitor.js";

export const config = {
  regions: ["sin1"],
};

// Server-side environment configuration (Strict fail-closed security — set BAKONG_API_TOKEN in Vercel)
const BAKONG_API_TOKEN = (
  process.env.BAKONG_API_TOKEN ||
  process.env.VITE_BAKONG_API_TOKEN ||
  ""
).trim();
const BAKONG_API_URL = (
  process.env.BAKONG_API_URL || "https://api-bakong.nbc.gov.kh"
).replace(/\/$/, "");
const SUPABASE_URL = (
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  "https://awcgcpoibputqrtuvrms.supabase.co"
).replace(/\/$/, "");
const SUPABASE_SERVICE_ROLE_KEY = (
  process.env.SUPABASE_SERVICE_ROLE_KEY || ""
).trim();

// Strict CORS allowlist
const ALLOWED_ORIGINS = new Set([
  "https://youngsteav.site",
  "https://www.youngsteav.site",
  ...(process.env.NODE_ENV !== "production"
    ? [
        "http://localhost:5173",
        "http://localhost:3000",
        "http://127.0.0.1:5173",
      ]
    : []),
]);

function isAllowedOrigin(origin) {
  if (!origin) return false;
  try {
    const parsed = new URL(origin);
    const originNormalized = `${parsed.protocol}//${parsed.host}`;
    return ALLOWED_ORIGINS.has(originNormalized);
  } catch {
    return false;
  }
}

// In-memory sliding window rate limiter: 60 requests per minute per IP
const rateLimitMap = new Map();
const RATE_LIMIT_WINDOW_MS = 60000;
const MAX_REQUESTS_PER_WINDOW = 60;

function isRateLimited(ip) {
  const now = Date.now();
  const record = rateLimitMap.get(ip) || {
    count: 0,
    resetAt: now + RATE_LIMIT_WINDOW_MS,
  };
  if (now > record.resetAt) {
    record.count = 1;
    record.resetAt = now + RATE_LIMIT_WINDOW_MS;
    rateLimitMap.set(ip, record);
    return false;
  }
  record.count += 1;
  rateLimitMap.set(ip, record);
  return record.count > MAX_REQUESTS_PER_WINDOW;
}

export default async function handler(req, res) {
  const origin = req.headers.origin || "";
  if (isAllowedOrigin(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
  } else if (!origin && process.env.NODE_ENV !== "production") {
    // Local dev or non-browser tooling
  }

  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-Requested-With",
  );

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (await enforceIpBlock(req, res, "/api/bakong")) return;

  // Rate Limiting
  const clientIp =
    (req.headers["x-forwarded-for"] || "").split(",")[0].trim() ||
    req.socket?.remoteAddress ||
    "unknown";
  if (isRateLimited(clientIp)) {
    res.setHeader("Retry-After", "60");
    await recordSecurityEvent({
      req,
      eventType: "API_ABUSE_RATE_LIMIT",
      severity: "MEDIUM",
      endpoint: "/api/bakong",
      details: { limit_per_min: MAX_REQUESTS_PER_WINDOW },
      detectionReason: `Bakong endpoint rate limit (${MAX_REQUESTS_PER_WINDOW}/min) exceeded`,
      actionTaken: "Rate limited (429)",
      notify: true,
    });
    return res.status(429).json({
      responseCode: 1,
      responseMessage:
        "Rate limit exceeded. Please wait 60 seconds before retrying.",
    });
  }

  try {
    const body =
      typeof req.body === "string"
        ? JSON.parse(req.body || "{}")
        : req.body || {};

    const action =
      body.action || req.query?.action || "check_transaction_by_md5";

    // Server-side PENDING payment persistence (allows denying direct anon INSERT on public.payments)
    if (action === "create_payment") {
      if (process.env.NODE_ENV === "production" && origin && !isAllowedOrigin(origin)) {
        return res.status(403).json({ success: false, error: "Forbidden origin." });
      }
      const orderNumber = String(body.order_number || "").trim().slice(0, 64);
      const md5Hash = String(body.md5_hash || "").trim();
      const qrString = String(body.qr_string || "").trim();
      const amount = Number(body.amount);
      const currency = String(body.currency || "USD").toUpperCase() === "KHR" ? "KHR" : "USD";

      if (!orderNumber || !/^[a-fA-F0-9]{32}$/.test(md5Hash) || !qrString || qrString.length > 1024) {
        return res.status(400).json({ success: false, error: "Invalid payment payload." });
      }
      if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000) {
        return res.status(400).json({ success: false, error: "Invalid payment amount." });
      }
      if (!SUPABASE_SERVICE_ROLE_KEY) {
        return res.status(200).json({ success: false, skipped: true, error: "Server DB key not configured." });
      }

      const insertRes = await fetch(`${SUPABASE_URL}/rest/v1/payments`, {
        method: "POST",
        headers: {
          apikey: SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        },
        body: JSON.stringify({
          order_number: orderNumber,
          gateway: "BAKONG_KHQR",
          amount,
          currency,
          md5_hash: md5Hash,
          qr_string: qrString,
          qr_image: String(body.qr_image || "").slice(0, 2048),
          status: "PENDING",
          customer_name: String(body.customer_name || "Patron Client").slice(0, 120),
          customer_email: String(body.customer_email || "").slice(0, 150),
          customer_phone: String(body.customer_phone || "").slice(0, 40),
          expires_at: body.expires_at || new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        }),
      });
      return res.status(insertRes.ok ? 200 : 502).json({ success: insertRes.ok });
    }

    // Fail-closed enforcement: Server MUST have BAKONG_API_TOKEN configured
    if (!BAKONG_API_TOKEN) {
      console.error(
        "[CRITICAL] BAKONG_API_TOKEN environment variable is not configured on server.",
      );
      return res.status(500).json({
        responseCode: 1,
        responseMessage:
          "Bakong gateway is temporarily unavailable due to missing server configuration.",
      });
    }

    const rawMd5 =
      body.md5 ||
      body.md5_hash ||
      body.hash ||
      req.query?.md5 ||
      req.query?.md5_hash;
    const cleanMd5 = typeof rawMd5 === "string" ? rawMd5.trim() : "";
    const qr = body.qr || req.query?.qr;

    let targetPath = "/v1/check_transaction_by_md5";
    let upstreamBody = { md5: cleanMd5 };

    if (action === "generate_deeplink_by_qr" && qr) {
      targetPath = "/v1/generate_deeplink_by_qr";
      upstreamBody = { qr: String(qr).trim() };
    } else {
      if (!cleanMd5 || !/^[a-fA-F0-9]{32}$/.test(cleanMd5)) {
        return res.status(400).json({
          responseCode: 1,
          responseMessage:
            "Invalid or missing 32-character hexadecimal MD5 transaction hash.",
          received: cleanMd5,
        });
      }
    }

    const upstreamRes = await fetch(`${BAKONG_API_URL}${targetPath}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${BAKONG_API_TOKEN}`,
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": "STEAV-HauteCouture/2.0 (Security-Hardened-Gateway)",
      },
      body: JSON.stringify(upstreamBody),
    });

    const text = await upstreamRes.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      return res.status(upstreamRes.status || 502).json({
        responseCode: 1,
        responseMessage: "Upstream NBC Bakong returned non-JSON response",
        rawStatus: upstreamRes.status,
      });
    }

    if (
      action === "check_transaction_by_md5" &&
      data?.responseCode === 0 &&
      data?.data &&
      SUPABASE_SERVICE_ROLE_KEY &&
      cleanMd5
    ) {
      const txnData = data.data;
      const txnId = String(
        txnData.hash ||
          txnData.externalRef ||
          txnData.externalTransactionId ||
          txnData.trx_id ||
          `NBC-${Date.now()}`
      );
      const paidAtIso = txnData.acknowledgedDateMs
        ? new Date(Number(txnData.acknowledgedDateMs)).toISOString()
        : new Date().toISOString();
      await fetch(`${SUPABASE_URL}/rest/v1/payments?md5_hash=eq.${encodeURIComponent(cleanMd5)}`, {
        method: "PATCH",
        headers: {
          apikey: SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        },
        body: JSON.stringify({
          status: "PAID",
          transaction_id: txnId,
          paid_at: paidAtIso,
        }),
      }).catch(() => {});
    }

    return res.status(200).json(data);
  } catch (err) {
    return res.status(500).json({
      responseCode: 1,
      responseMessage: err?.message || "Internal Bakong proxy error",
    });
  }
}
