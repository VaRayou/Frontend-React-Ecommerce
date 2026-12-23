import assert from "node:assert/strict";
import {
  getTrustedSourceIp,
  getTrustedGeoFromHeaders,
  sanitizeEventDetails,
} from "../api/_lib/securityMonitor.js";
import securityHandler from "../api/security.js";
import telegramHandler from "../api/telegram.js";
import bakongHandler from "../api/bakong.js";

function mockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) {
      this.headers[k.toLowerCase()] = v;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
    end() {
      return this;
    },
  };
}

// Stub global fetch so security tests run 100% offline without touching production Supabase or Telegram
globalThis.fetch = async (url) => {
  const target = String(url);
  if (target.includes("/auth/v1/token")) {
    return new Response(JSON.stringify({ error_description: "Invalid login credentials" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};

// 1. Trusted IP Extraction
assert.equal(
  getTrustedSourceIp({ headers: { "cf-connecting-ip": "203.0.113.10" } }),
  "203.0.113.10"
);
assert.equal(
  getTrustedSourceIp({ headers: { "x-forwarded-for": "not-an-ip, 1.2.3.4" } }),
  null
);

// 1B. Trusted GeoIP Edge Header Extraction
{
  const geo = getTrustedGeoFromHeaders({
    headers: {
      "x-vercel-ip-country": "kh",
      "x-vercel-ip-city": "Phnom%20Penh",
      "x-vercel-ip-country-region": "12",
      "x-vercel-ip-latitude": "11.5564",
      "x-vercel-ip-longitude": "104.9282",
    },
  });
  assert.equal(geo.countryCode, "KH");
  assert.equal(geo.city, "Phnom Penh");
  assert.equal(geo.region, "12");
  assert.equal(geo.latitude, 11.5564);
  assert.equal(geo.longitude, 104.9282);
  assert.equal(getTrustedGeoFromHeaders({ headers: {} }), null);
}

// 2. Sanitization of sensitive fields
const sanitized = sanitizeEventDetails({
  password: "MySecretPassword",
  authorization: "Bearer eyJhbGciOiJIUzI1NiJ9.secret.sig",
  note: "Bearer abcdef123456",
  endpoint: "/api/login",
});
assert.equal(sanitized.password, "[REDACTED]");
assert.equal(sanitized.authorization, "[REDACTED]");
assert.equal(sanitized.note, "Bearer [REDACTED]");
assert.equal(sanitized.endpoint, "/api/login");

// 3. Sensitive-path trap returns 404 (never 200)
{
  const req = {
    method: "GET",
    url: "/api/security?action=trap&path=/.env",
    query: { action: "trap", path: "/.env" },
    headers: { "x-real-ip": "198.51.100.7", "user-agent": "sqlmap/1.7" },
  };
  const res = mockRes();
  await securityHandler(req, res);
  assert.equal(res.statusCode, 404);
}

// 4. Unauthenticated GET /api/security returns 401
{
  const req = { method: "GET", url: "/api/security", query: {}, headers: {} };
  const res = mockRes();
  await securityHandler(req, res);
  assert.equal(res.statusCode, 401);
}

// 5. Brute-force login_proxy rate limiting (5 failures -> 6th returns 429)
{
  for (let i = 1; i <= 5; i++) {
    const req = {
      method: "POST",
      url: "/api/security?action=login_proxy",
      query: { action: "login_proxy" },
      headers: { "x-real-ip": "198.51.100.99" },
      body: { email: "attacker@example.com", password: "wrong", isAdminAttempt: true },
    };
    const res = mockRes();
    await securityHandler(req, res);
    assert.equal(res.statusCode, 401, `Attempt ${i} should return 401`);
  }
  const req6 = {
    method: "POST",
    url: "/api/security?action=login_proxy",
    query: { action: "login_proxy" },
    headers: { "x-real-ip": "198.51.100.99" },
    body: { email: "attacker@example.com", password: "wrong", isAdminAttempt: true },
  };
  const res6 = mockRes();
  await securityHandler(req6, res6);
  assert.equal(res6.statusCode, 429, "6th attempt must be rate-limited with 429");
  assert.ok(res6.headers["retry-after"], "Retry-After header must be set");
}

// 6. Unauthenticated verifyBotToken on /api/telegram returns 401
{
  const req = {
    method: "POST",
    url: "/api/telegram",
    headers: {},
    body: { action: "verifyBotToken" },
  };
  const res = mockRes();
  await telegramHandler(req, res);
  assert.equal(res.statusCode, 401);
}

// 7. Invalid /api/bakong create_payment rejected with 400
{
  const req = {
    method: "POST",
    url: "/api/bakong",
    headers: {},
    body: { action: "create_payment", order_number: "ATL-2026-0001", md5_hash: "bad", qr_string: "qr", amount: -10 },
  };
  const res = mockRes();
  await bakongHandler(req, res);
  assert.equal(res.statusCode, 400);
}

// 8. Unauthenticated daily_digest cron returns 401
{
  const req = {
    method: "GET",
    url: "/api/security?action=daily_digest",
    query: { action: "daily_digest" },
    headers: {},
  };
  const res = mockRes();
  await securityHandler(req, res);
  assert.equal(res.statusCode, 401);
}

// 9. Authorized Vercel Cron daily_digest returns 200 with summary
{
  const req = {
    method: "GET",
    url: "/api/security?action=daily_digest",
    query: { action: "daily_digest" },
    headers: { "x-vercel-cron": "1" },
  };
  const res = mockRes();
  await securityHandler(req, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
}

// 10. Unauthenticated block_ip, unblock_ip, and triage_event return 401
for (const action of ["block_ip", "unblock_ip", "triage_event"]) {
  const req = {
    method: "POST",
    url: `/api/security?action=${action}`,
    query: { action },
    headers: {},
    body: { ip: "198.51.100.55", eventId: "evt_1", triageStatus: "RESOLVED" },
  };
  const res = mockRes();
  await securityHandler(req, res);
  assert.equal(res.statusCode, 401, `${action} must reject unauthenticated requests with 401`);
}

console.log("ALL_SECURITY_TESTS_PASSED");
