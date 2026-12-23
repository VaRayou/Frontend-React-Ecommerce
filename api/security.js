import {
  getTrustedSourceIp,
  recordSecurityEvent,
  enforceIpBlock,
  invalidateBlockedIpCache,
} from "./_lib/securityMonitor.js";

export const config = {
  regions: ["sin1"],
};

const SUPABASE_URL = (
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  "https://awcgcpoibputqrtuvrms.supabase.co"
).replace(/\/$/, "");

const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  "sb_publishable_UGc-TpOB6-ONOpUNlqYFhA_XuyDiSbv";

const SUPABASE_SERVICE_ROLE_KEY = (
  process.env.SUPABASE_SERVICE_ROLE_KEY || ""
).trim();

const LOGIN_FAIL_THRESHOLD = Math.max(
  2,
  Number(process.env.SECURITY_LOGIN_FAIL_THRESHOLD || 5)
);
const LOGIN_WINDOW_MS =
  Math.max(60, Number(process.env.SECURITY_LOGIN_WINDOW_SEC || 300)) * 1000;

const ALLOWED_ORIGINS = new Set([
  "https://youngsteav.site",
  "https://www.youngsteav.site",
  ...(process.env.NODE_ENV !== "production"
    ? ["http://localhost:5173", "http://localhost:3000", "http://127.0.0.1:5173"]
    : []),
]);

function isAllowedOrigin(origin) {
  if (!origin) return false;
  try {
    const parsed = new URL(origin);
    return ALLOWED_ORIGINS.has(`${parsed.protocol}//${parsed.host}`);
  } catch {
    return false;
  }
}

const ADMIN_EMAILS = new Set([
  "controller@steav.com",
  "admin@steav.com",
  "rayou@steav.com",
  "catalog@steav.com",
  "manager@steav.com",
  "controller@atelier.com",
  "admin@atelier.com",
  "rayou@atelier.com",
]);

function checkIsAdmin(user) {
  if (!user) return false;
  const email = String(user.email || "").toLowerCase().trim();
  const role = String(user.app_metadata?.role || "").toLowerCase().trim();
  return (
    role.includes("admin") ||
    role.includes("controller") ||
    role.includes("super") ||
    ADMIN_EMAILS.has(email)
  );
}

async function verifyAdminBearer(req) {
  const authHeader = String(req.headers.authorization || "");
  const jwt = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!jwt) return { ok: false, status: 401, user: null };

  let authUser = null;
  try {
    const userRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${jwt}` },
    });
    if (userRes.ok) authUser = await userRes.json();
  } catch {
    authUser = null;
  }

  if (!authUser || !checkIsAdmin(authUser)) {
    return { ok: false, status: 403, user: authUser };
  }
  return { ok: true, status: 200, user: authUser };
}

async function pushCloudflareIpBlock(ip, reason) {
  const cfToken = (process.env.CLOUDFLARE_API_TOKEN || "").trim();
  const cfZone = (process.env.CLOUDFLARE_ZONE_ID || "").trim();
  if (!cfToken || !cfZone) return null;
  try {
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(cfZone)}/firewall/access_rules/rules`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cfToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          mode: "block",
          configuration: { target: ip.includes(":") ? "ip6" : "ip", value: ip },
          notes: `STEAV Security Monitor: ${String(reason || "Blocked").slice(0, 120)}`,
        }),
      }
    );
    const data = await res.json().catch(() => null);
    return res.ok && data?.result?.id ? String(data.result.id) : null;
  } catch {
    return null;
  }
}

async function deleteCloudflareIpBlock(ruleId) {
  const cfToken = (process.env.CLOUDFLARE_API_TOKEN || "").trim();
  const cfZone = (process.env.CLOUDFLARE_ZONE_ID || "").trim();
  if (!cfToken || !cfZone || !ruleId) return false;
  try {
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(cfZone)}/firewall/access_rules/rules/${encodeURIComponent(ruleId)}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${cfToken}` },
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}

function buildAttackTimeline(rows, days) {
  const buckets = new Map();
  const now = Date.now();
  const isHourly = days <= 1;

  if (isHourly) {
    for (let i = 23; i >= 0; i--) {
      const d = new Date(now - i * 3600000);
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}T${String(d.getUTCHours()).padStart(2, "0")}`;
      const label = `${String(d.getUTCHours()).padStart(2, "0")}:00`;
      buckets.set(key, { key, label, high: 0, other: 0, total: 0 });
    }
  } else {
    const numDays = Math.min(30, Math.max(7, days));
    for (let i = numDays - 1; i >= 0; i--) {
      const d = new Date(now - i * 86400000);
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
      const label = `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
      buckets.set(key, { key, label, high: 0, other: 0, total: 0 });
    }
  }

  if (Array.isArray(rows)) {
    for (const r of rows) {
      if (!r?.created_at) continue;
      const d = new Date(r.created_at);
      if (Number.isNaN(d.getTime())) continue;
      const key = isHourly
        ? `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}T${String(d.getUTCHours()).padStart(2, "0")}`
        : `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
      const b = buckets.get(key);
      if (!b) continue;
      if (r.severity === "CRITICAL" || r.severity === "HIGH") {
        b.high += 1;
      } else {
        b.other += 1;
      }
      b.total += 1;
    }
  }

  return Array.from(buckets.values());
}

// In-memory brute-force tracking window
const failedLoginMap = new Map();

// In-memory repeat-scanner auto-block tracker (3+ traps/lockouts in 10m -> 24h auto-ban)
const scannerStrikeMap = new Map();
const AUTO_BLOCK_THRESHOLD = 3;
const AUTO_BLOCK_WINDOW_MS = 10 * 60 * 1000;

const DATACENTER_VPN_PATTERN =
  /(datacamp|digitalocean|amazon|aws|google cloud|microsoft|azure|hetzner|ovh|linode|akamai|vultr|choopa|m247|nordvpn|expressvpn|mullvad|proton|surfshark|private internet|leaseweb|contabo|scaleway|oracle|alibaba|tencent|hosting|datacenter|data center|server|vps|cloud|vpn|proxy|tor exit)/i;

function classifyNetworkType(isp, org) {
  const combined = `${isp || ""} ${org || ""}`.trim();
  if (!combined) return "Unknown";
  return DATACENTER_VPN_PATTERN.test(combined) ? "VPN / Datacenter" : "Residential / ISP";
}

async function maybeAutoBlockAttacker(req, sourceIp, triggerReason) {
  if (!sourceIp || isPrivateOrLoopbackIp(sourceIp) || !SUPABASE_SERVICE_ROLE_KEY) return false;
  const now = Date.now();
  const rec = scannerStrikeMap.get(sourceIp) || { count: 0, resetAt: now + AUTO_BLOCK_WINDOW_MS };
  if (now > rec.resetAt) {
    rec.count = 1;
    rec.resetAt = now + AUTO_BLOCK_WINDOW_MS;
  } else {
    rec.count += 1;
  }
  scannerStrikeMap.set(sourceIp, rec);

  if (rec.count < AUTO_BLOCK_THRESHOLD) return false;
  scannerStrikeMap.delete(sourceIp);

  const expiresAt = new Date(now + 24 * 3600000).toISOString();
  const reason = `Auto-blocked 24h (${AUTO_BLOCK_THRESHOLD}+ ${triggerReason})`;
  const cfRuleId = await pushCloudflareIpBlock(sourceIp, reason);

  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/blocked_ips?on_conflict=ip`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify({
        ip: sourceIp,
        reason,
        blocked_by: "auto-defense",
        expires_at: expiresAt,
        cloudflare_rule_id: cfRuleId,
      }),
    });
    if (res.ok) {
      invalidateBlockedIpCache();
      await recordSecurityEvent({
        req,
        eventType: "IP_AUTO_BLOCKED",
        severity: "HIGH",
        endpoint: "/api/security",
        details: {
          blocked_ip: sourceIp,
          reason,
          expires_at: expiresAt,
          cloudflare_synced: Boolean(cfRuleId),
        },
        detectionReason: reason,
        actionTaken: cfRuleId ? "Auto-blocked 24h (DB + Cloudflare WAF)" : "Auto-blocked 24h (DB Denylist)",
        notify: true,
      });
      return true;
    }
  } catch {
    // non-fatal
  }
  return false;
}

// In-memory GeoIP cache (1h TTL per serverless instance)
const geoIpCache = new Map();
const GEO_CACHE_TTL_MS = 3600 * 1000;

// In-memory summary cache (30s TTL per days window) to minimize Supabase Free Plan egress
const summaryCache = new Map();
const SUMMARY_CACHE_TTL_MS = 30 * 1000;

function isPrivateOrLoopbackIp(ip) {
  if (!ip || typeof ip !== "string") return true;
  const clean = ip.trim().toLowerCase();
  return (
    clean === "::1" ||
    clean === "localhost" ||
    clean === "unknown" ||
    clean.startsWith("127.") ||
    clean.startsWith("10.") ||
    clean.startsWith("192.168.") ||
    clean.startsWith("169.254.") ||
    clean.startsWith("fc") ||
    clean.startsWith("fd") ||
    clean.startsWith("fe80:") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(clean)
  );
}

async function resolveIpGeolocation(ip) {
  if (!ip || typeof ip !== "string") return null;
  const cleanIp = ip.trim();
  if (isPrivateOrLoopbackIp(cleanIp)) {
    return {
      country: "Private Network",
      countryCode: "LAN",
      region: null,
      city: "Local / Loopback",
      isp: "Internal",
      org: null,
      asn: null,
      latitude: null,
      longitude: null,
      isPrivate: true,
      source: "local",
    };
  }

  const now = Date.now();
  const cached = geoIpCache.get(cleanIp);
  if (cached && now < cached.expiresAt) {
    return cached.value;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);
  try {
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(cleanIp)}`, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    if (!data || data.success === false) return null;

    const isp = data.connection?.isp || null;
    const org = data.connection?.org || null;
    const networkType = classifyNetworkType(isp, org);
    const value = {
      country: data.country || null,
      countryCode: data.country_code || null,
      region: data.region || null,
      city: data.city || null,
      isp,
      org,
      asn: data.connection?.asn ? `AS${data.connection.asn}` : null,
      networkType,
      isDatacenterOrVpn: networkType === "VPN / Datacenter",
      timezone: data.timezone?.id || null,
      latitude: typeof data.latitude === "number" ? data.latitude : null,
      longitude: typeof data.longitude === "number" ? data.longitude : null,
      isPrivate: false,
      source: "ipwhois",
    };
    geoIpCache.set(cleanIp, { value, expiresAt: now + GEO_CACHE_TTL_MS });
    return value;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function recordFailedLoginAttempt(key) {
  const now = Date.now();
  const rec = failedLoginMap.get(key) || { count: 0, resetAt: now + LOGIN_WINDOW_MS };
  if (now > rec.resetAt) {
    rec.count = 1;
    rec.resetAt = now + LOGIN_WINDOW_MS;
  } else {
    rec.count += 1;
  }
  failedLoginMap.set(key, rec);
  return rec;
}

function isLoginLocked(key) {
  const now = Date.now();
  const rec = failedLoginMap.get(key);
  if (!rec) return false;
  if (now > rec.resetAt) {
    failedLoginMap.delete(key);
    return false;
  }
  return rec.count >= LOGIN_FAIL_THRESHOLD;
}

function clearLoginFailures(key) {
  failedLoginMap.delete(key);
}

async function countRecentFailedLoginsDb(sourceIp) {
  if (!SUPABASE_SERVICE_ROLE_KEY || !sourceIp || sourceIp === "unknown") return 0;
  const sinceIso = new Date(Date.now() - LOGIN_WINDOW_MS).toISOString();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/security_events?event_type=in.(FAILED_LOGIN,FAILED_ADMIN_LOGIN)&source_ip=eq.${encodeURIComponent(
        sourceIp
      )}&created_at=gte.${encodeURIComponent(sinceIso)}&select=id&limit=${LOGIN_FAIL_THRESHOLD}`,
      {
        headers: {
          apikey: SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        },
        signal: controller.signal,
      }
    );
    if (!res.ok) return 0;
    const rows = await res.json().catch(() => []);
    return Array.isArray(rows) ? rows.length : 0;
  } catch {
    return 0;
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  const origin = req.headers.origin || "";
  if (isAllowedOrigin(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
  }
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  const body =
    req.method === "POST"
      ? typeof req.body === "string"
        ? JSON.parse(req.body || "{}")
        : req.body || {}
      : {};

  const action = String(req.query?.action || body.action || "").trim();

  // -----------------------------------------------------------------
  // 1. SENSITIVE-PATH SCANNING TRAP (Never reads files; returns 404)
  // -----------------------------------------------------------------
  if (action === "trap") {
    const probedPath = String(
      req.query?.path || req.headers["x-vercel-original-path"] || req.url || "/unknown"
    )
      .split("?")[0]
      .slice(0, 200);

    await recordSecurityEvent({
      req,
      eventType: "SENSITIVE_PATH_SCAN",
      severity: "HIGH",
      endpoint: probedPath,
      details: {
        method: req.method,
        probed_path: probedPath,
        status_returned: 404,
      },
      detectionReason: `Automated or manual probe for sensitive path: ${probedPath}`,
      actionTaken: "Blocked with 404 Not Found",
      notify: true,
    });

    const trapIp = getTrustedSourceIp(req);
    await maybeAutoBlockAttacker(req, trapIp, "sensitive-path scans");

    return res.status(404).json({ error: "Not found" });
  }

  // -----------------------------------------------------------------
  // 2. RATE-LIMITED LOGIN PROXY (Preserves Supabase Auth, detects brute force)
  // -----------------------------------------------------------------
  if (req.method === "POST" && action === "login_proxy") {
    if (await enforceIpBlock(req, res, "/api/security?action=login_proxy")) return;
    const email = String(body.email || "").trim().toLowerCase().slice(0, 150);
    const password = String(body.password || "");
    const isAdminAttempt = Boolean(body.isAdminAttempt);
    const sourceIp = getTrustedSourceIp(req) || "unknown";
    const ipKey = `ip:${sourceIp}`;
    const acctKey = `acct:${email}`;

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    const dbFailCount = await countRecentFailedLoginsDb(sourceIp);
    if (isLoginLocked(ipKey) || isLoginLocked(acctKey) || dbFailCount >= LOGIN_FAIL_THRESHOLD) {
      res.setHeader("Retry-After", String(Math.ceil(LOGIN_WINDOW_MS / 1000)));
      await recordSecurityEvent({
        req,
        eventType: isAdminAttempt ? "ADMIN_BRUTE_FORCE_BLOCKED" : "BRUTE_FORCE_LOGIN",
        severity: isAdminAttempt ? "CRITICAL" : "HIGH",
        endpoint: "/api/security?action=login_proxy",
        details: {
          target_email: email,
          threshold: LOGIN_FAIL_THRESHOLD,
          window_seconds: Math.round(LOGIN_WINDOW_MS / 1000),
          is_admin_attempt: isAdminAttempt,
        },
        detectionReason: `Login failure threshold (${LOGIN_FAIL_THRESHOLD} in ${Math.round(
          LOGIN_WINDOW_MS / 1000
        )}s) exceeded`,
        actionTaken: "Temporary 429 rate limit applied",
        notify: true,
      });

      if (isAdminAttempt) {
        await maybeAutoBlockAttacker(req, sourceIp, "admin brute-force attempts");
      }

      return res.status(429).json({
        error: "Too many failed login attempts. Please wait a few minutes and try again.",
      });
    }

    try {
      const authRes = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: {
          apikey: SUPABASE_ANON_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      });

      const authData = await authRes.json().catch(() => ({}));

      if (!authRes.ok || !authData?.access_token) {
        const ipRec = recordFailedLoginAttempt(ipKey);
        const acctRec = recordFailedLoginAttempt(acctKey);
        const maxCount = Math.max(ipRec.count, acctRec.count);
        const reachedThreshold = maxCount >= LOGIN_FAIL_THRESHOLD;

        await recordSecurityEvent({
          req,
          eventType: isAdminAttempt ? "FAILED_ADMIN_LOGIN" : "FAILED_LOGIN",
          severity: reachedThreshold ? (isAdminAttempt ? "CRITICAL" : "HIGH") : "LOW",
          endpoint: "/api/security?action=login_proxy",
          details: {
            target_email: email,
            failed_attempts_in_window: maxCount,
            threshold: LOGIN_FAIL_THRESHOLD,
            is_admin_attempt: isAdminAttempt,
          },
          detectionReason: reachedThreshold
            ? `Repeated login failures (${maxCount}/${LOGIN_FAIL_THRESHOLD})`
            : "Invalid credentials supplied",
          actionTaken: reachedThreshold ? "Rate limit triggered on next attempt" : "Rejected (401)",
          notify: reachedThreshold || isAdminAttempt,
        });

        return res.status(401).json({
          error: authData?.error_description || authData?.msg || "Invalid login credentials",
        });
      }

      clearLoginFailures(ipKey);
      clearLoginFailures(acctKey);

      return res.status(200).json({
        access_token: authData.access_token,
        refresh_token: authData.refresh_token,
        expires_in: authData.expires_in,
        token_type: authData.token_type,
        user: authData.user,
      });
    } catch {
      return res.status(502).json({
        error: "Unable to reach authentication service.",
      });
    }
  }

  // -----------------------------------------------------------------
  // 2A. ADMIN SECURITY ACTIONS: BLOCK IP, UNBLOCK IP, TRIAGE EVENT
  // -----------------------------------------------------------------
  if (
    req.method === "POST" &&
    (action === "block_ip" || action === "unblock_ip" || action === "triage_event")
  ) {
    const auth = await verifyAdminBearer(req);
    if (!auth.ok) {
      await recordSecurityEvent({
        req,
        eventType: "UNAUTHORIZED_ADMIN_ACCESS",
        severity: auth.status === 403 ? "CRITICAL" : "HIGH",
        endpoint: `/api/security?action=${action}`,
        userId: auth.user?.id || null,
        details: { actor_email: auth.user?.email || "anonymous", action },
        detectionReason: `Unauthorized attempt to invoke security action: ${action}`,
        actionTaken: `Rejected (${auth.status})`,
        notify: true,
      });
      return res.status(auth.status).json({
        success: false,
        error: auth.status === 401 ? "Unauthorized." : "Forbidden: Security admin access required.",
      });
    }

    if (!SUPABASE_SERVICE_ROLE_KEY) {
      return res.status(503).json({
        success: false,
        error: "SUPABASE_SERVICE_ROLE_KEY not configured on server.",
      });
    }

    const sbHeaders = {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    };

    if (action === "block_ip") {
      const targetIp = String(body.ip || "").trim();
      if (!/^[a-fA-F0-9:.]{3,45}$/.test(targetIp)) {
        return res.status(400).json({ success: false, error: "Invalid IP address." });
      }
      const callerIp = getTrustedSourceIp(req);
      if (callerIp && callerIp === targetIp) {
        return res.status(400).json({
          success: false,
          error: "Cannot block your own active admin IP address.",
        });
      }

      const reason = String(body.reason || "Blocked from Admin Security Monitor").trim().slice(0, 200);
      const durationHours = body.durationHours ? Number(body.durationHours) : null;
      const expiresAt =
        durationHours && Number.isFinite(durationHours) && durationHours > 0
          ? new Date(Date.now() + durationHours * 3600000).toISOString()
          : null;

      const cloudflareRuleId = await pushCloudflareIpBlock(targetIp, reason);

      const upsertRes = await fetch(
        `${SUPABASE_URL}/rest/v1/blocked_ips?on_conflict=ip`,
        {
          method: "POST",
          headers: {
            ...sbHeaders,
            Prefer: "resolution=merge-duplicates,return=representation",
          },
          body: JSON.stringify({
            ip: targetIp,
            reason,
            blocked_by: auth.user.email || auth.user.id,
            expires_at: expiresAt,
            cloudflare_rule_id: cloudflareRuleId,
          }),
        }
      );

      if (!upsertRes.ok) {
        const errText = await upsertRes.text().catch(() => "");
        if (upsertRes.status === 404 || errText.includes("does not exist")) {
          return res.status(400).json({
            success: false,
            migrationRequired: true,
            error: "Run frontend/supabase_security_v2.sql in Supabase SQL Editor to enable persistent IP blocking.",
          });
        }
        return res.status(502).json({ success: false, error: "Failed to save blocked IP." });
      }

      invalidateBlockedIpCache();
      await recordSecurityEvent({
        req,
        eventType: "IP_BLOCKED",
        severity: "INFO",
        endpoint: "/api/security?action=block_ip",
        userId: auth.user.id,
        details: {
          blocked_ip: targetIp,
          reason,
          expires_at: expiresAt || "permanent",
          cloudflare_synced: Boolean(cloudflareRuleId),
        },
        detectionReason: `Admin ${auth.user.email} blocked IP ${targetIp}`,
        actionTaken: cloudflareRuleId ? "Blocked in DB + Cloudflare WAF" : "Blocked in DB denylist",
        notify: false,
      });

      return res.status(200).json({
        success: true,
        ip: targetIp,
        expiresAt,
        cloudflareSynced: Boolean(cloudflareRuleId),
      });
    }

    if (action === "unblock_ip") {
      const targetIp = String(body.ip || "").trim();
      if (!/^[a-fA-F0-9:.]{3,45}$/.test(targetIp)) {
        return res.status(400).json({ success: false, error: "Invalid IP address." });
      }

      // Check if Cloudflare rule ID exists first
      let cfRuleId = null;
      try {
        const existingRes = await fetch(
          `${SUPABASE_URL}/rest/v1/blocked_ips?ip=eq.${encodeURIComponent(targetIp)}&select=cloudflare_rule_id`,
          { headers: sbHeaders }
        );
        const rows = existingRes.ok ? await existingRes.json() : [];
        cfRuleId = rows?.[0]?.cloudflare_rule_id || null;
      } catch {
        // non-fatal
      }

      const delRes = await fetch(
        `${SUPABASE_URL}/rest/v1/blocked_ips?ip=eq.${encodeURIComponent(targetIp)}`,
        { method: "DELETE", headers: sbHeaders }
      );
      if (!delRes.ok) {
        return res.status(502).json({ success: false, error: "Failed to unblock IP." });
      }

      if (cfRuleId) {
        await deleteCloudflareIpBlock(cfRuleId);
      }
      invalidateBlockedIpCache();

      await recordSecurityEvent({
        req,
        eventType: "IP_UNBLOCKED",
        severity: "INFO",
        endpoint: "/api/security?action=unblock_ip",
        userId: auth.user.id,
        details: { unblocked_ip: targetIp },
        detectionReason: `Admin ${auth.user.email} removed IP ${targetIp} from denylist`,
        actionTaken: "Unblocked",
        notify: false,
      });

      return res.status(200).json({ success: true, ip: targetIp });
    }

    if (action === "triage_event") {
      const eventId = String(body.eventId || "").trim();
      const status = String(body.triageStatus || "").trim().toUpperCase();
      const note = String(body.triageNote || "").trim().slice(0, 400);
      const validStatuses = new Set(["OPEN", "INVESTIGATING", "RESOLVED", "FALSE_POSITIVE"]);

      if (!eventId || !validStatuses.has(status)) {
        return res.status(400).json({
          success: false,
          error: "Valid eventId and triageStatus (OPEN, INVESTIGATING, RESOLVED, FALSE_POSITIVE) are required.",
        });
      }

      const patchRes = await fetch(
        `${SUPABASE_URL}/rest/v1/security_events?id=eq.${encodeURIComponent(eventId)}`,
        {
          method: "PATCH",
          headers: sbHeaders,
          body: JSON.stringify({
            triage_status: status,
            triage_note: note || null,
            triaged_by: auth.user.email || auth.user.id,
            triaged_at: new Date().toISOString(),
          }),
        }
      );

      if (!patchRes.ok) {
        const errText = await patchRes.text().catch(() => "");
        if (errText.includes("triage_status") || errText.includes("does not exist")) {
          return res.status(400).json({
            success: false,
            migrationRequired: true,
            error: "Run frontend/supabase_security_v2.sql in Supabase SQL Editor to enable incident triage columns.",
          });
        }
        return res.status(502).json({ success: false, error: "Failed to update incident triage status." });
      }

      return res.status(200).json({
        success: true,
        eventId,
        triageStatus: status,
        triageNote: note || null,
        triagedBy: auth.user.email || auth.user.id,
      });
    }
  }

  // -----------------------------------------------------------------
  // 2B. DAILY SECURITY DIGEST & 90-DAY RETENTION CRON (GET /api/security?action=daily_digest)
  // -----------------------------------------------------------------
  if (req.method === "GET" && action === "daily_digest") {
    const cronSecret = (process.env.CRON_SECRET || "").trim();
    const authHeader = String(req.headers.authorization || "");
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const isVercelCron = req.headers["x-vercel-cron"] === "1";

    if (cronSecret && bearer !== cronSecret) {
      return res.status(401).json({ success: false, error: "Unauthorized cron invocation." });
    }
    if (!cronSecret && !isVercelCron) {
      return res.status(401).json({ success: false, error: "Unauthorized: CRON_SECRET or Vercel Cron header required." });
    }

    let purgedCount = 0;
    let summary24h = { total: 0, criticalHigh: 0, blocked: 0, failedLogins: 0 };
    let topIps = [];

    if (SUPABASE_SERVICE_ROLE_KEY) {
      const sbHeaders = {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        "Content-Type": "application/json",
      };
      try {
        const purgeRes = await fetch(`${SUPABASE_URL}/rest/v1/rpc/purge_old_security_events`, {
          method: "POST",
          headers: sbHeaders,
          body: JSON.stringify({ days_to_keep: 30 }),
        });
        if (purgeRes.ok) {
          const val = await purgeRes.json().catch(() => 0);
          purgedCount = Number(val || 0);
        }
      } catch {
        // non-fatal retention error
      }

      try {
        const since24h = new Date(Date.now() - 86400000).toISOString();
        const rowsRes = await fetch(
          `${SUPABASE_URL}/rest/v1/security_events?created_at=gte.${encodeURIComponent(
            since24h
          )}&select=severity,event_type,action_taken,source_ip&limit=1000`,
          { headers: sbHeaders }
        );
        const rows = rowsRes.ok ? await rowsRes.json() : [];
        const ipCounts = new Map();
        if (Array.isArray(rows)) {
          summary24h.total = rows.length;
          for (const r of rows) {
            if (r.severity === "CRITICAL" || r.severity === "HIGH") summary24h.criticalHigh += 1;
            if (/blocked|rejected|429|403|401|404/i.test(String(r.action_taken || ""))) summary24h.blocked += 1;
            if (/LOGIN|BRUTE_FORCE/i.test(String(r.event_type || ""))) summary24h.failedLogins += 1;
            if (r.source_ip) ipCounts.set(r.source_ip, (ipCounts.get(r.source_ip) || 0) + 1);
          }
        }
        topIps = Array.from(ipCounts.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([ip, count]) => ({ ip, count }));
      } catch {
        // non-fatal summary error
      }
    }

    const tgToken = (process.env.TELEGRAM_BOT_TOKEN || process.env.VITE_TELEGRAM_BOT_TOKEN || "").trim();
    const tgChatId = String(
      process.env.TELEGRAM_SECURITY_CHAT_ID ||
        process.env.TELEGRAM_CHAT_ID ||
        process.env.VITE_TELEGRAM_CHAT_ID ||
        ""
    ).trim();

    let telegramSent = false;
    if (tgToken && tgChatId) {
      const topIpLines =
        topIps.length > 0
          ? topIps.map((x) => `  • <code>${x.ip}</code> (${x.count} events)`).join("\n")
          : "  • None";
      const text =
        `🛡️ <b>DAILY SECURITY DIGEST (24h)</b>\n` +
        `━━━━━━━━━━━━━━━━━━\n` +
        `<b>Total Events:</b> ${summary24h.total}\n` +
        `<b>Critical / High:</b> ${summary24h.criticalHigh}\n` +
        `<b>Blocked Requests:</b> ${summary24h.blocked}\n` +
        `<b>Failed Logins:</b> ${summary24h.failedLogins}\n\n` +
        `<b>Top Source IPs:</b>\n${topIpLines}\n\n` +
        `<b>Retention Cleanup (&gt;90d):</b> ${purgedCount} old rows purged\n` +
        `<i>STEAV Security Monitoring</i>`;
      try {
        const tgRes = await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: tgChatId,
            text,
            parse_mode: "HTML",
            disable_web_page_preview: true,
          }),
        });
        telegramSent = tgRes.ok;
      } catch {
        // non-fatal telegram digest error
      }
    }

    return res.status(200).json({
      success: true,
      purgedCount,
      summary24h,
      topIps,
      telegramSent,
    });
  }

  // -----------------------------------------------------------------
  // 3. ADMIN SECURITY DASHBOARD API (GET /api/security)
  // -----------------------------------------------------------------
  if (req.method === "GET") {
    const authHeader = String(req.headers.authorization || "");
    const jwt = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

    if (!jwt) {
      await recordSecurityEvent({
        req,
        eventType: "UNAUTHORIZED_ADMIN_ACCESS",
        severity: "HIGH",
        endpoint: "/api/security",
        details: { reason: "missing_bearer_token" },
        detectionReason: "Unauthenticated access attempt to security dashboard API",
        actionTaken: "Rejected (401)",
        notify: true,
      });
      return res.status(401).json({ success: false, error: "Unauthorized." });
    }

    let authUser = null;
    try {
      const userRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
        headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${jwt}` },
      });
      if (userRes.ok) authUser = await userRes.json();
    } catch {
      authUser = null;
    }

    if (!authUser || !checkIsAdmin(authUser)) {
      await recordSecurityEvent({
        req,
        eventType: "UNAUTHORIZED_ADMIN_ACCESS",
        severity: "CRITICAL",
        endpoint: "/api/security",
        userId: authUser?.id || null,
        details: { actor_email: authUser?.email || "anonymous" },
        detectionReason: "Non-admin user attempted to query security_events",
        actionTaken: "Rejected (403)",
        notify: true,
      });
      return res.status(403).json({ success: false, error: "Forbidden: Security admin access required." });
    }

    if (!SUPABASE_SERVICE_ROLE_KEY) {
      return res.status(200).json({
        success: true,
        tableReady: false,
        message: "SUPABASE_SERVICE_ROLE_KEY not configured on server.",
        events: [],
        summary: { total: 0, criticalHigh: 0, blocked: 0, failedLogins: 0 },
      });
    }

    const page = Math.max(1, Number(req.query?.page || 1));
    const limit = Math.min(100, Math.max(10, Number(req.query?.limit || 25)));
    const offset = (page - 1) * limit;
    const severity = String(req.query?.severity || "").trim().toUpperCase();
    const eventType = String(req.query?.event_type || "").trim();
    const triageStatus = String(req.query?.triage_status || "").trim().toUpperCase();
    const days = Math.min(90, Math.max(1, Number(req.query?.days || 30)));
    const sinceIso = new Date(Date.now() - days * 86400000).toISOString();

    const filters = [`created_at=gte.${encodeURIComponent(sinceIso)}`];
    if (["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"].includes(severity)) {
      filters.push(`severity=eq.${encodeURIComponent(severity)}`);
    }
    if (eventType) {
      filters.push(`event_type=eq.${encodeURIComponent(eventType)}`);
    }
    if (["OPEN", "INVESTIGATING", "RESOLVED", "FALSE_POSITIVE"].includes(triageStatus)) {
      filters.push(`triage_status=eq.${encodeURIComponent(triageStatus)}`);
    }

    const queryStr = filters.join("&");
    const headers = {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      Prefer: "count=exact",
    };

    const EVENT_COLUMNS =
      "id,event_type,severity,source_ip,endpoint,action_taken,detection_reason,correlation_id,created_at,triage_status,triage_note,triaged_by,event_details,user_agent";

    const cachedSummary = summaryCache.get(days);
    const hasFreshSummary = Boolean(cachedSummary && Date.now() < cachedSummary.expiresAt);

    try {
      const [listRes, summaryRes, blockedRes] = await Promise.all([
        fetch(
          `${SUPABASE_URL}/rest/v1/security_events?select=${EVENT_COLUMNS}&${queryStr}&order=created_at.desc&limit=${limit}&offset=${offset}`,
          { headers }
        ),
        hasFreshSummary
          ? Promise.resolve(null)
          : fetch(
              `${SUPABASE_URL}/rest/v1/security_events?created_at=gte.${encodeURIComponent(
                sinceIso
              )}&select=severity,event_type,action_taken,source_ip,created_at&order=created_at.desc&limit=400`,
              {
                headers: {
                  apikey: SUPABASE_SERVICE_ROLE_KEY,
                  Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
                },
              }
            ),
        fetch(
          `${SUPABASE_URL}/rest/v1/blocked_ips?select=ip,reason,blocked_by,expires_at,created_at&order=created_at.desc&limit=100`,
          {
            headers: {
              apikey: SUPABASE_SERVICE_ROLE_KEY,
              Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
            },
          }
        ),
      ]);

      if (!listRes.ok) {
        const errText = await listRes.text().catch(() => "");
        if (listRes.status === 404 || errText.includes("does not exist")) {
          return res.status(200).json({
            success: true,
            tableReady: false,
            message: "Run supabase_security_events.sql migration in Supabase to enable persistent event logs.",
            events: [],
            summary: { total: 0, criticalHigh: 0, blocked: 0, failedLogins: 0 },
          });
        }
        return res.status(502).json({ success: false, error: "Failed to query security_events." });
      }

      const events = await listRes.json();
      const contentRange = listRes.headers.get("content-range") || "";
      const totalMatched = Number(contentRange.split("/")[1] || events.length || 0);

      const allSummaryRows = hasFreshSummary
        ? cachedSummary.rows
        : summaryRes?.ok
          ? await summaryRes.json()
          : [];
      if (!hasFreshSummary && Array.isArray(allSummaryRows)) {
        summaryCache.set(days, {
          rows: allSummaryRows,
          expiresAt: Date.now() + SUMMARY_CACHE_TTL_MS,
        });
      }
      const summary = {
        total: Array.isArray(allSummaryRows) ? allSummaryRows.length : 0,
        criticalHigh: 0,
        blocked: 0,
        failedLogins: 0,
      };

      const ipCounts = new Map();
      if (Array.isArray(allSummaryRows)) {
        for (const r of allSummaryRows) {
          if (r.severity === "CRITICAL" || r.severity === "HIGH") summary.criticalHigh += 1;
          if (/blocked|rejected|429|403|401|404/i.test(String(r.action_taken || ""))) {
            summary.blocked += 1;
          }
          if (/LOGIN|BRUTE_FORCE/i.test(String(r.event_type || ""))) {
            summary.failedLogins += 1;
          }
          if (r.source_ip) {
            ipCounts.set(r.source_ip, (ipCounts.get(r.source_ip) || 0) + 1);
          }
        }
      }

      const rawEvents = Array.isArray(events) ? events : [];
      const rawTopIps = Array.from(ipCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([ip, count]) => ({ ip, count }));

      // Collect unique public IPs across current page + top IPs (bounded to 15 lookups max)
      const uniqueIpsToResolve = new Set();
      for (const item of rawTopIps) {
        if (item.ip && uniqueIpsToResolve.size < 15) uniqueIpsToResolve.add(item.ip);
      }
      for (const ev of rawEvents) {
        if (ev.source_ip && uniqueIpsToResolve.size < 15) uniqueIpsToResolve.add(ev.source_ip);
      }

      const geoEntries = await Promise.all(
        Array.from(uniqueIpsToResolve).map(async (ip) => [ip, await resolveIpGeolocation(ip)])
      );
      const geoByIp = new Map(geoEntries);

      const enrichedEvents = rawEvents.map((ev) => {
        const edgeGeo = ev.event_details?.geo || null;
        const resolvedGeo = ev.source_ip ? geoByIp.get(ev.source_ip) || null : null;
        const geo = resolvedGeo
          ? {
              ...edgeGeo,
              ...resolvedGeo,
              city: resolvedGeo.city || edgeGeo?.city || null,
              region: resolvedGeo.region || edgeGeo?.region || null,
              countryCode: resolvedGeo.countryCode || edgeGeo?.countryCode || null,
              latitude: resolvedGeo.latitude ?? edgeGeo?.latitude ?? null,
              longitude: resolvedGeo.longitude ?? edgeGeo?.longitude ?? null,
            }
          : edgeGeo;
        return { ...ev, geo: geo || null };
      });

      const topIps = rawTopIps.map((item) => ({
        ...item,
        geo: geoByIp.get(item.ip) || null,
      }));

      // Aggregate country distribution from resolved top IPs
      const countryMap = new Map();
      for (const item of topIps) {
        const cc = item.geo?.countryCode;
        const country = item.geo?.country || cc;
        if (cc) {
          const prev = countryMap.get(cc) || { countryCode: cc, country, count: 0 };
          prev.count += item.count;
          countryMap.set(cc, prev);
        }
      }
      const topCountries = Array.from(countryMap.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);

      const blockedTableReady = blockedRes.ok;
      const rawBlocked = blockedRes.ok ? await blockedRes.json().catch(() => []) : [];
      const nowMs = Date.now();
      const blockedIps = Array.isArray(rawBlocked)
        ? rawBlocked.filter((b) => !b.expires_at || new Date(b.expires_at).getTime() > nowMs)
        : [];
      const timeline = buildAttackTimeline(allSummaryRows, days);

      res.setHeader("Cache-Control", "private, max-age=15");
      return res.status(200).json({
        success: true,
        tableReady: true,
        blockedTableReady,
        page,
        limit,
        totalMatched,
        events: enrichedEvents,
        summary,
        topIps,
        topCountries,
        blockedIps,
        timeline,
      });
    } catch {
      return res.status(500).json({ success: false, error: "Internal security dashboard error." });
    }
  }

  return res.status(405).json({ error: "Method not allowed" });
}

