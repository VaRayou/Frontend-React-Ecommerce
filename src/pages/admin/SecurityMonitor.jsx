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

function SecurityMonitor() {
  const [events, setEvents] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    criticalHigh: 0,
    blocked: 0,
    failedLogins: 0,
  });
  const [topIps, setTopIps] = useState([]);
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
  const [copiedId, setCopiedId] = useState(false);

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

  // Escape key closes event details modal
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
    return (
      String(ev.event_type || "").toLowerCase().includes(q) ||
      String(ev.endpoint || "").toLowerCase().includes(q) ||
      String(ev.source_ip || "").toLowerCase().includes(q) ||
      String(ev.detection_reason || "").toLowerCase().includes(q) ||
      String(ev.correlation_id || "").toLowerCase().includes(q)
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

  const handleCopyCorrelationId = async (id) => {
    if (!id) return;
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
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
        "endpoint",
        "action_taken",
        "detection_reason",
        "correlation_id",
      ];
      const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      content = [
        cols.join(","),
        ...filteredEvents.map((ev) => cols.map((c) => esc(ev[c])).join(",")),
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

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            Security Events &amp; Threat Radar
          </h1>
          <p className="text-xs opacity-70 mt-1">
            Server-side audit logs for brute-force logins, path probes, rate-limit blocks, and database changes.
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

      {/* Triage Summary Bar: Focal Priority Metric + Compact Breakdown */}
      <div className="admin-card p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        {/* Primary Decision Signal: Critical & High Severity */}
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

        {/* Supporting Counters */}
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

      {/* Top Offending Source IPs (shown only when real IPs exist) */}
      {topIps.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 px-1">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider opacity-65 mr-1">
            <Globe className="w-3.5 h-3.5 text-amber-500" />
            <span>Top Source IPs ({daysFilter}d):</span>
          </span>
          {topIps.map((item) => {
            const isSelected = searchQuery.trim() === item.ip;
            return (
              <button
                key={item.ip}
                type="button"
                onClick={() => setSearchQuery(isSelected ? "" : item.ip)}
                className={`admin-card inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black ${
                  isSelected ? "ring-2 ring-[#D6FF00]" : ""
                }`}
                title={
                  isSelected
                    ? "Click to clear IP filter"
                    : "Click to filter events by this IP"
                }
              >
                <span>{item.ip}</span>
                <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 font-bold text-[10px]">
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Main Events Panel (Filters + Table + Pagination in one container) */}
      <div className="admin-card overflow-hidden">
        {/* Filter Toolbar */}
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between p-4 border-b border-gray-200/15">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50 pointer-events-none" />
            <input
              type="text"
              aria-label="Search security events by type, endpoint, IP, or correlation ID"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search event type, endpoint, IP, correlation ID..."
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

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-gray-200/15 uppercase tracking-wider text-[10px] opacity-65">
              <tr>
                <th className="py-3 px-4">Severity</th>
                <th className="py-3 px-4">Event Type</th>
                <th className="py-3 px-4">Endpoint</th>
                <th className="py-3 px-4">Source IP</th>
                <th className="py-3 px-4">Action Taken</th>
                <th className="py-3 px-4">Time</th>
                <th className="py-3 px-4 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200/10">
              {loading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={7} className="py-3.5 px-4">
                      <div className="h-4 rounded bg-gray-400/15 w-full" />
                    </td>
                  </tr>
                ))
              ) : filteredEvents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 px-4 text-center">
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
                filteredEvents.map((ev) => (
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
                    <td className="py-3 px-4 font-mono font-semibold">
                      {ev.event_type}
                    </td>
                    <td
                      className="py-3 px-4 font-mono opacity-80 max-w-[200px] truncate"
                      title={ev.endpoint}
                    >
                      {ev.endpoint}
                    </td>
                    <td className="py-3 px-4 font-mono opacity-80">
                      {ev.source_ip || "-"}
                    </td>
                    <td className="py-3 px-4 opacity-90">{ev.action_taken}</td>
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
                ))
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

      {/* Sanitized Detail Modal */}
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
          <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#121215] text-white p-6 space-y-4 shadow-2xl">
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

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate">
                  <span className="opacity-60">Correlation ID:</span>{" "}
                  <code>{selectedEvent.correlation_id || "-"}</code>
                </p>
                {selectedEvent.correlation_id && (
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyCorrelationId(selectedEvent.correlation_id)
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[10px] font-semibold cursor-pointer shrink-0"
                  >
                    {copiedId ? (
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
                <span className="opacity-60">Source IP:</span>{" "}
                <code>{selectedEvent.source_ip || "-"}</code>
              </p>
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
            </div>

            <div>
              <p className="text-[11px] uppercase tracking-wider opacity-60 font-bold mb-1">
                Sanitized Metadata
              </p>
              <pre className="p-3 rounded-xl bg-black/50 border border-white/10 text-[11px] overflow-x-auto max-h-60">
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
