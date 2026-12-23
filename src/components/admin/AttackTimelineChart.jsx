import { Activity } from "lucide-react";

/**
 * Compact stacked bar chart displaying security event spikes over time
 * (Critical/High vs Medium/Low/Info) with zero external chart library bloat.
 */
function AttackTimelineChart({ timeline = [], daysFilter = 30 }) {
  const maxVal = Math.max(1, ...timeline.map((b) => b.total || 0));
  const totalInWindow = timeline.reduce((sum, b) => sum + (b.total || 0), 0);
  const highInWindow = timeline.reduce((sum, b) => sum + (b.high || 0), 0);

  return (
    <div className="admin-card p-4 space-y-3 flex flex-col justify-between">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider opacity-70">
          <Activity className="w-3.5 h-3.5 text-amber-500" />
          <span>
            Attack Volume ({daysFilter <= 1 ? "Hourly, 24h" : `Daily, ${daysFilter}d`})
          </span>
        </div>
        <div className="flex items-center gap-3 text-[10px] font-semibold">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-xs bg-rose-500" />
            <span className="opacity-75">Critical/High ({highInWindow})</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-xs bg-slate-400/70" />
            <span className="opacity-75">Other ({totalInWindow - highInWindow})</span>
          </span>
        </div>
      </div>

      {timeline.length === 0 ? (
        <div className="h-36 flex items-center justify-center text-xs opacity-60">
          No timeline data available for this window.
        </div>
      ) : (
        <div className="space-y-2">
          <div className="h-36 flex items-end gap-1 pt-2">
            {timeline.map((bucket) => {
              const totalPct = bucket.total > 0 ? Math.max(8, (bucket.total / maxVal) * 100) : 2;
              const highShare = bucket.total > 0 ? (bucket.high / bucket.total) * 100 : 0;
              return (
                <div
                  key={bucket.key}
                  className="flex-1 h-full flex flex-col justify-end group relative"
                  title={`${bucket.label}: ${bucket.total} total (${bucket.high} Critical/High, ${bucket.other} Other)`}
                >
                  <div
                    className="w-full rounded-t-xs overflow-hidden flex flex-col justify-end transition-all bg-slate-400/20"
                    style={{ height: `${totalPct}%` }}
                  >
                    {bucket.other > 0 && (
                      <div
                        className="w-full bg-slate-400/70 group-hover:bg-slate-400 transition-colors"
                        style={{ height: `${100 - highShare}%` }}
                      />
                    )}
                    {bucket.high > 0 && (
                      <div
                        className="w-full bg-rose-500 group-hover:bg-rose-400 transition-colors"
                        style={{ height: `${highShare}%` }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[10px] font-mono opacity-55">
            <span>{timeline[0]?.label}</span>
            <span>{timeline[Math.floor(timeline.length / 2)]?.label}</span>
            <span>{timeline[timeline.length - 1]?.label}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default AttackTimelineChart;
