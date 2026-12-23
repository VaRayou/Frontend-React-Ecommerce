import { useState, useEffect, useCallback } from "react";
import {
  ShieldAlert,
  RefreshCw,
  Search,
  AlertTriangle,
  X,
  ChevronLeft,
  ChevronRight,
  Download,
  Globe,
  Radio,
  Copy,
  Check,
  RotateCcw,
  MapPin,
  ExternalLink,
  Network,
} from "lucide-react";
import { supabase } from "../../services/supabase";

const SEVERITY_BADGES = {
  CRITICAL: "bg-rose-50 text-rose-700 border-rose-200",
  HIGH: "bg-orange-50 text-orange-700 border-orange-200",
  MEDIUM: "bg-amber-50 text-amber-800 border-amber-200",
  LOW: "bg-sky-50 text-sky-700 border-sky-200",
  INFO: "bg-slate-100 text-slate-600 border-slate-200",
};

const EVENT_TYPES = [
  "ALL",
  "SENSITIVE_PATH_SCAN",
  "FAILED_LOGIN",
  "FAILED_ADMIN_LOGIN",
  "BRUTE_FORCE_LOGIN",
  "ADMIN_BRUTE_FORCE_BLOCKED",
  "UNAUTHORIZED_ADMIN_ACCESS",
  "API_ABUSE_RATE_LIMIT",
  "INVALID_WEBHOOK_SIGNATURE",
  "PAYMENT_AMOUNT_MISMATCH",
  "PRODUCT_PRICE_CHANGED",
  "ORDER_PAYMENT_STATUS_CHANGED",
  "USER_ROLE_CHANGED",
];

function formatGeoLocation(geo) {
  if (!geo) return null;
  if (geo.isPrivate) return "Local / Private Network";
  const parts = [geo.city, geo.countryCode || geo.country].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : geo.country || null;
}

function formatFullGeoLocation(geo) {
  if (!geo) return "Unavailable";
  if (geo.isPrivate) return "Local / Private Network";
  const parts = [geo.city, geo.region, geo.country].filter(Boolean);
  const base = parts.join(", ") || geo.countryCode || "Unavailable";
  return geo.countryCode && !base.includes(geo.countryCode)
    ? `${base} (${geo.countryCode})`
    : base;
}

function SecurityMonitor() {
  const [events, setEvents] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    criticalHigh: 0,
    blocked: 0,
    failedLogins: 0,
  });
  const [topIps, setTopIps] = useState([]);
  const [topCountries, setTopCountries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tableReady, setTableReady] = useState(true);
  const [statusMessage, setStatusMessage] = useState("");
  const [severityFilter, setSeverityFilter] = useState("ALL");
  const [eventTypeFilter, setEventTypeFilter] = useState("ALL");
  const [daysFilter, setDaysFilter] = useState(30);
  const [searchQuery, setSearchQuery] = useState("");
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [page, setPage] = useState(1);
  const [totalMatched, setTotalMatched] = useState(0);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [copiedKey, setCopiedKey] = useState("");

  const limit = 20;

  const fetchSecurityEvents = useCallback(async () => {
    setLoading(true);
    setStatusMessage("");
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess?.session?.access_token;
      if (!token) {
        setStatusMessage("Admin authentication session required.");
        setLoading(false);
        return;
      }

      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        days: String(daysFilter),
      });
      if (severityFilter !== "ALL") {
        params.set("severity", severityFilter);
      }
      if (eventTypeFilter !== "ALL") {
        params.set("event_type", eventTypeFilter);
      }

      const res = await fetch(`/api/security?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusMessage(
          data?.error || `Failed to load security telemetry (${res.status}).`,
        );
        setLoading(false);
        return;
      }

      setTableReady(data.tableReady !== false);
      if (data.message) setStatusMessage(data.message);
      setEvents(Array.isArray(data.events) ? data.events : []);
      setTotalMatched(Number(data.totalMatched || 0));
      if (data.summary) setSummary(data.summary);
      setTopIps(Array.isArray(data.topIps) ? data.topIps : []);
      setTopCountries(Array.isArray(data.topCountries) ? data.topCountries : []);
    } catch (err) {
      setStatusMessage(err?.message || "Unable to reach /api/security.");
    } finally {
      setLoading(false);
    }
  }, [page, daysFilter, severityFilter, eventTypeFilter]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (active) {
        await fetchSecurityEvents();
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [fetchSecurityEvents]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = setInterval(() => {
      void fetchSecurityEvents();
    }, 30000);
    return () => clearInterval(id);
  }, [autoRefresh, fetchSecurityEvents]);

  useEffect(() => {
    if (!selectedEvent) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setSelectedEvent(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedEvent]);

  const filteredEvents = events.filter((ev) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const geo = ev.geo || ev.event_details?.geo || {};
    return (
      String(ev.event_type || "").toLowerCase().includes(q) ||
      String(ev.endpoint || "").toLowerCase().includes(q) ||
      String(ev.source_ip || "").toLowerCase().includes(q) ||
      String(ev.detection_reason || "").toLowerCase().includes(q) ||
      String(ev.correlation_id || "").toLowerCase().includes(q) ||
      String(geo.country || "").toLowerCase().includes(q) ||
      String(geo.countryCode || "").toLowerCase().includes(q) ||
      String(geo.city || "").toLowerCase().includes(q) ||
      String(geo.isp || "").toLowerCase().includes(q) ||
      String(geo.asn || "").toLowerCase().includes(q)
    );
  });

  const hasActiveFilters =
    severityFilter !== "ALL" ||
    eventTypeFilter !== "ALL" ||
    searchQuery.trim().length > 0;

  const resetFilters = () => {
    setSeverityFilter("ALL");
    setEventTypeFilter("ALL");
    setSearchQuery("");
    setPage(1);
  };

  const handleCopy = async (key, text) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(""), 1800);
    } catch {
      // Clipboard unavailable in insecure contexts
    }
  };

  const exportFile = (format) => {
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
    let content;
    let mime = "application/json";
    let ext = "json";

    if (format === "csv") {
      mime = "text/csv;charset=utf-8;";
      ext = "csv";
      const cols = [
        "created_at",
        "severity",
        "event_type",
        "source_ip",
        "country",
        "city",
        "isp",
        "endpoint",
        "action_taken",
        "detection_reason",
        "correlation_id",
      ];
      const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      content = [
        cols.join(","),
        ...filteredEvents.map((ev) => {
          const geo = ev.geo || ev.event_details?.geo || {};
          const row = {
            ...ev,
            country: geo.country || geo.countryCode || "",
            city: geo.city || "",
            isp: geo.isp || geo.org || "",
          };
          return cols.map((c) => esc(row[c])).join(",");
        }),
      ].join("\n");
    } else {
      content = JSON.stringify(filteredEvents, null, 2);
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `steav-security-events-${stamp}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalPages = Math.max(1, Math.ceil(totalMatched / limit));
  const maxCountryCount = Math.max(1, ...topCountries.map((c) => c.count || 0));
  const selectedGeo = selectedEvent
    ? selectedEvent.geo || selectedEvent.event_details?.geo || null
    : null;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            Security Events &amp; Threat Radar
          </h1>
          <p className="text-xs opacity-70 mt-1">
            Live intrusion telemetry with automatic attacker IP geolocation, ISP attribution, and audit trails.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={autoRefresh}
            onClick={() => setAutoRefresh((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black ${
              autoRefresh
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600"
                : "admin-card hover:opacity-100 opacity-85"
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>{autoRefresh ? "Live (30s)" : "Auto-Refresh"}</span>
            {autoRefresh && (
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            )}
          </button>

          <button
            type="button"
            onClick={() => exportFile("csv")}
            disabled={filteredEvents.length === 0}
            className="admin-card inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={() => exportFile("json")}
            disabled={filteredEvents.length === 0}
            className="admin-card inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black"
          >
            <Download className="w-3.5 h-3.5" />
            <span>JSON</span>
          </button>

          <button
            type="button"
            onClick={fetchSecurityEvents}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#D6FF00] text-black font-bold text-xs uppercase tracking-wider hover:bg-[#c5eb00] transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>{loading ? "Refreshing..." : "Refresh"}</span>
          </button>
        </div>
      </div>

      {/* Status / Error Banners */}
      {!tableReady && (
        <div
          role="alert"
          className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-600 text-xs flex items-start gap-3"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold uppercase tracking-wider">Database Migration Pending</p>
            <p className="mt-1 opacity-90">
              {statusMessage ||
                "Run frontend/supabase_security_events.sql in your Supabase SQL Editor to enable persistent security event storage."}
            </p>
          </div>
        </div>
      )}

      {tableReady && statusMessage && (
        <div
          role="alert"
          className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500 text-xs font-semibold flex items-center justify-between gap-3"
        >
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={fetchSecurityEvents}
            className="px-3 py-1.5 rounded-lg border border-rose-500/30 hover:bg-rose-500/10 text-xs font-bold cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Triage Summary Bar */}
      <div className="admin-card p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-5 flex items-center justify-between lg:border-r lg:border-gray-200/20 lg:pr-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-500">
              <ShieldAlert className="w-4 h-4" />
              <span>Critical &amp; High Alerts</span>
            </div>
            <p className="text-3xl font-black mt-1.5 tabular-nums text-rose-500">
              {summary.criticalHigh}
            </p>
            <p className="text-[11px] opacity-65 mt-0.5">
              Escalated to Telegram in the last {daysFilter} {daysFilter === 1 ? "day" : "days"}
            </p>
          </div>
          {summary.criticalHigh > 0 && severityFilter !== "HIGH" && (
            <button
              type="button"
              onClick={() => {
                setPage(1);
                setSeverityFilter("HIGH");
              }}
              className="px-3 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 text-xs font-bold cursor-pointer transition-colors"
            >
              Filter High
            </button>
          )}
        </div>

        <div className="lg:col-span-7 grid grid-cols-3 gap-4">
          <div>
            <p className="text-[11px] font-semibold opacity-65">Total Events</p>
            <p className="text-xl font-extrabold mt-1 tabular-nums">{summary.total}</p>
            <p className="text-[11px] opacity-55 mt-0.5">Last {daysFilter}d</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold opacity-65">Blocked Requests</p>
            <p className="text-xl font-extrabold mt-1 tabular-nums text-amber-500">
              {summary.blocked}
            </p>
            <p className="text-[11px] opacity-55 mt-0.5">401 / 403 / 404 / 429</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold opacity-65">Failed Logins</p>
            <p className="text-xl font-extrabold mt-1 tabular-nums text-orange-500">
              {summary.failedLogins}
            </p>
            <p className="text-[11px] opacity-55 mt-0.5">DB brute-force checks</p>
          </div>
        </div>
      </div>

      {/* Attacker Origin Intelligence: Top Source IPs + Country Breakdown */}
      {(topIps.length > 0 || topCountries.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Top Offending IPs with Resolved Location */}
          <div className="admin-card p-4 lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider opacity-70">
                <MapPin className="w-3.5 h-3.5 text-rose-500" />
                <span>Top Source IPs &amp; Locations ({daysFilter}d)</span>
              </div>
              <span className="text-[10px] opacity-55">Click an IP to filter</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {topIps.map((item) => {
                const isSelected = searchQuery.trim() === item.ip;
                const loc = formatGeoLocation(item.geo);
                return (
                  <button
                    key={item.ip}
                    type="button"
                    onClick={() => setSearchQuery(isSelected ? "" : item.ip)}
                    className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6FF00] ${
                      isSelected
                        ? "border-[#D6FF00] bg-[#D6FF00]/10"
                        : "border-gray-200/20 hover:bg-gray-500/5"
                    }`}
                    title={
                      item.geo?.isp
                        ? `${item.ip} · ${loc || "Unknown"} · ${item.geo.isp}`
                        : `Filter events by ${item.ip}`
                    }
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-mono font-bold truncate">{item.ip}</p>
                      <p className="text-[11px] opacity-65 truncate mt-0.5">
                        {loc || "Resolving location..."}
                        {item.geo?.isp ? ` · ${item.geo.isp}` : ""}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-500 font-bold text-[11px] tabular-nums shrink-0">
                      {item.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Attacking Countries Distribution */}
          <div className="admin-card p-4 lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider opacity-70">
                <Globe className="w-3.5 h-3.5 text-amber-500" />
                <span>Origin Countries ({daysFilter}d)</span>
              </div>
              <span className="text-[10px] opacity-55">Top {topCountries.length}</span>
            </div>

            {topCountries.length === 0 ? (
              <p className="text-xs opacity-60 py-4">
                Country breakdown appears once public source IPs are recorded.
              </p>
            ) : (
              <div className="space-y-2.5">
                {topCountries.map((c) => {
                  const pct = Math.max(8, Math.round((c.count / maxCountryCount) * 100));
                  const isSelected =
                    searchQuery.trim().toUpperCase() === String(c.countryCode || "").toUpperCase();
                  return (
                    <button
                      key={c.countryCode}
                      type="button"
                      onClick={() =>
                        setSearchQuery(isSelected ? "" : c.countryCode || c.country)
                      }
                      className="w-full text-left group cursor-pointer"
                      title={`Filter events from ${c.country}`}
                    >
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="flex items-center gap-2 font-semibold truncate">
                          <span className="px-1.5 py-0.5 rounded bg-gray-500/15 font-mono text-[10px] font-bold">
                            {c.countryCode}
                          </span>
                          <span className="truncate group-hover:underline">{c.country}</span>
                        </span>
                        <span className="font-mono text-[11px] font-bold tabular-nums opacity-80">
                          {c.count}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-gray-500/15 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-rose-500 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Events Panel */}
      <div className="admin-card overflow-hidden">
        {/* Filter Toolbar */}
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between p-4 border-b border-gray-200/15">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50 pointer-events-none" />
            <input
              type="text"
              aria-label="Search security events by type, endpoint, IP, country, city, or ISP"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search IP, country, city, ISP, event type, endpoint..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-transparent border border-gray-300/30 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6FF00]"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Filter by event type"
              value={eventTypeFilter}
              onChange={(e) => {
                setPage(1);
                setEventTypeFilter(e.target.value);
              }}
              className="px-3 py-2 rounded-lg bg-transparent border border-gray-300/30 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6FF00]"
            >
              {EVENT_TYPES.map((t) => (
                <option key={t} value={t} className="text-black bg-white">
                  {t === "ALL" ? "All Event Types" : t}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by severity"
              value={severityFilter}
              onChange={(e) => {
                setPage(1);
                setSeverityFilter(e.target.value);
              }}
              className="px-3 py-2 rounded-lg bg-transparent border border-gray-300/30 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6FF00]"
            >
              <option value="ALL" className="text-black bg-white">
                All Severities
              </option>
              <option value="CRITICAL" className="text-black bg-white">
                CRITICAL
              </option>
              <option value="HIGH" className="text-black bg-white">
                HIGH
              </option>
              <option value="MEDIUM" className="text-black bg-white">
                MEDIUM
              </option>
              <option value="LOW" className="text-black bg-white">
                LOW
              </option>
              <option value="INFO" className="text-black bg-white">
                INFO
              </option>
            </select>

            <select
              aria-label="Filter by time window"
              value={daysFilter}
              onChange={(e) => {
                setPage(1);
                setDaysFilter(Number(e.target.value));
              }}
              className="px-3 py-2 rounded-lg bg-transparent border border-gray-300/30 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6FF00]"
            >
              <option value={1} className="text-black bg-white">
                Last 24 hours
              </option>
              <option value={7} className="text-black bg-white">
                Last 7 days
              </option>
              <option value={30} className="text-black bg-white">
                Last 30 days
              </option>
              <option value={90} className="text-black bg-white">
                Last 90 days
              </option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-300/30 hover:bg-gray-500/10 text-xs font-semibold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Events Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-gray-200/15 uppercase tracking-wider text-[10px] opacity-65">
              <tr>
                <th className="py-3 px-4">Severity</th>
                <th className="py-3 px-4">Event Type</th>
                <th className="py-3 px-4">Source IP</th>
                <th className="py-3 px-4">Location / Network</th>
                <th className="py-3 px-4">Endpoint</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Time</th>
                <th className="py-3 px-4 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200/10">
              {loading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={8} className="py-3.5 px-4">
                      <div className="h-4 rounded bg-gray-400/15 w-full" />
                    </td>
                  </tr>
                ))
              ) : filteredEvents.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-4 text-center">
                    <p className="text-sm font-semibold">
                      {hasActiveFilters
                        ? "No security events match your active filters."
                        : `No security events logged in the last ${daysFilter} ${daysFilter === 1 ? "day" : "days"}.`}
                    </p>
                    <p className="text-xs opacity-65 mt-1">
                      {hasActiveFilters
                        ? "Clear your search or severity filters to inspect all recorded events."
                        : "Brute-force attempts, path scans, and unauthorized admin probes will appear here automatically."}
                    </p>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#D6FF00] text-black text-xs font-bold cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset Filters</span>
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredEvents.map((ev) => {
                  const geo = ev.geo || ev.event_details?.geo || null;
                  const locLabel = formatGeoLocation(geo);
                  return (
                    <tr
                      key={ev.id}
                      className="hover:bg-gray-500/5 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                            SEVERITY_BADGES[ev.severity] || SEVERITY_BADGES.INFO
                          }`}
                        >
                          {ev.severity}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold whitespace-nowrap">
                        {ev.event_type}
                      </td>
                      <td className="py-3 px-4 font-mono opacity-90 whitespace-nowrap">
                        {ev.source_ip || "-"}
                      </td>
                      <td className="py-3 px-4 max-w-[200px]">
                        {locLabel ? (
                          <div className="min-w-0">
                            <span className="font-semibold block truncate">
                              {locLabel}
                            </span>
                            {(geo?.isp || geo?.asn) && (
                              <span className="text-[10px] opacity-60 block truncate">
                                {[geo.isp, geo.asn].filter(Boolean).join(" · ")}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="opacity-50">-</span>
                        )}
                      </td>
                      <td
                        className="py-3 px-4 font-mono opacity-80 max-w-[180px] truncate"
                        title={ev.endpoint}
                      >
                        {ev.endpoint}
                      </td>
                      <td className="py-3 px-4 opacity-90 max-w-[160px] truncate" title={ev.action_taken}>
                        {ev.action_taken}
                      </td>
                      <td className="py-3 px-4 opacity-70 whitespace-nowrap tabular-nums">
                        {ev.created_at
                          ? new Date(ev.created_at).toLocaleString()
                          : "-"}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedEvent(ev)}
                          className="px-2.5 py-1 rounded-lg border border-gray-300/30 hover:bg-gray-500/10 text-[11px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6FF00]"
                        >
                          Details
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-gray-200/15 text-xs">
          <span className="opacity-70 tabular-nums">
            Page {page} of {totalPages} ({totalMatched} events)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              aria-label="Previous page"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg border border-gray-300/30 disabled:opacity-40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6FF00]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Next page"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded-lg border border-gray-300/30 disabled:opacity-40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6FF00]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Incident Detail & Attacker Geolocation Modal */}
      {selectedEvent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="security-event-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedEvent(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
        >
          <div className="w-full max-w-xl rounded-2xl border border-white/15 bg-[#121215] text-white p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`px-2 py-0.5 rounded-md border text-[10px] font-bold shrink-0 ${
                    SEVERITY_BADGES[selectedEvent.severity] ||
                    SEVERITY_BADGES.INFO
                  }`}
                >
                  {selectedEvent.severity}
                </span>
                <h3
                  id="security-event-modal-title"
                  className="text-sm font-bold font-mono truncate"
                >
                  {selectedEvent.event_type}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close event details"
                onClick={() => setSelectedEvent(null)}
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6FF00]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Attacker IP & Geolocation Intelligence Card */}
            <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#D6FF00]">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Attacker Network &amp; Location</span>
                </span>
                {selectedEvent.source_ip && (
                  <button
                    type="button"
                    onClick={() => handleCopy("ip", selectedEvent.source_ip)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[10px] font-semibold cursor-pointer"
                  >
                    {copiedKey === "ip" ? (
                      <>
                        <Check className="w-3 h-3 text-[#D6FF00]" />
                        <span>IP Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy IP</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div>
                  <span className="block text-[10px] uppercase tracking-wider opacity-55">
                    Source IP
                  </span>
                  <code className="font-mono font-bold text-white">
                    {selectedEvent.source_ip || "Unavailable"}
                  </code>
                </div>
                <div>
                  <span className="block text-[10px] uppercase tracking-wider opacity-55">
                    Location
                  </span>
                  <span className="font-semibold">
                    {formatFullGeoLocation(selectedGeo)}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase tracking-wider opacity-55">
                    ISP / Organization
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Network className="w-3 h-3 opacity-60 shrink-0" />
                    <span className="truncate">
                      {selectedGeo?.isp || selectedGeo?.org || "Unavailable"}
                    </span>
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase tracking-wider opacity-55">
                    ASN / Coordinates
                  </span>
                  <span className="font-mono text-[11px] opacity-90">
                    {selectedGeo?.asn || "-"}
                    {selectedGeo?.latitude != null && selectedGeo?.longitude != null
                      ? ` · ${selectedGeo.latitude.toFixed(3)}, ${selectedGeo.longitude.toFixed(3)}`
                      : ""}
                  </span>
                </div>
              </div>

              {/* External Investigation Links */}
              {selectedEvent.source_ip && !selectedGeo?.isPrivate && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-white/10">
                  {selectedGeo?.latitude != null && selectedGeo?.longitude != null && (
                    <a
                      href={`https://www.openstreetmap.org/?mlat=${selectedGeo.latitude}&mlon=${selectedGeo.longitude}#map=10/${selectedGeo.latitude}/${selectedGeo.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold transition-colors"
                    >
                      <MapPin className="w-3 h-3 text-[#D6FF00]" />
                      <span>Open on Map</span>
                      <ExternalLink className="w-3 h-3 opacity-65" />
                    </a>
                  )}
                  <a
                    href={`https://www.abuseipdb.com/check/${encodeURIComponent(selectedEvent.source_ip)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold transition-colors"
                  >
                    <ShieldAlert className="w-3 h-3 text-rose-400" />
                    <span>AbuseIPDB Report</span>
                    <ExternalLink className="w-3 h-3 opacity-65" />
                  </a>
                </div>
              )}
            </div>

            {/* Event Core Fields */}
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate">
                  <span className="opacity-60">Correlation ID:</span>{" "}
                  <code>{selectedEvent.correlation_id || "-"}</code>
                </p>
                {selectedEvent.correlation_id && (
                  <button
                    type="button"
                    onClick={() => handleCopy("corr", selectedEvent.correlation_id)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[10px] font-semibold cursor-pointer shrink-0"
                  >
                    {copiedKey === "corr" ? (
                      <>
                        <Check className="w-3 h-3 text-[#D6FF00]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy ID</span>
                      </>
                    )}
                  </button>
                )}
              </div>
              <p>
                <span className="opacity-60">Endpoint:</span>{" "}
                <code>{selectedEvent.endpoint}</code>
              </p>
              <p>
                <span className="opacity-60">Detection Reason:</span>{" "}
                {selectedEvent.detection_reason}
              </p>
              <p>
                <span className="opacity-60">Action Taken:</span>{" "}
                {selectedEvent.action_taken}
              </p>
              <p>
                <span className="opacity-60">Timestamp:</span>{" "}
                {selectedEvent.created_at
                  ? new Date(selectedEvent.created_at).toISOString()
                  : "-"}
              </p>
              {selectedEvent.user_agent && (
                <p className="break-all">
                  <span className="opacity-60">User-Agent:</span>{" "}
                  <code className="text-[11px] opacity-85">
                    {selectedEvent.user_agent}
                  </code>
                </p>
              )}
            </div>

            <div>
              <p className="text-[11px] uppercase tracking-wider opacity-60 font-bold mb-1">
                Sanitized Metadata
              </p>
              <pre className="p-3 rounded-xl bg-black/50 border border-white/10 text-[11px] overflow-x-auto max-h-52">
                {JSON.stringify(selectedEvent.event_details || {}, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default SecurityMonitor;
