import { useState } from "react";
import { MapPin } from "lucide-react";

/**
 * Lightweight, zero-dependency vector world map (equirectangular projection).
 * Plots resolved attacker IP coordinates (latitude/longitude) with hover tooltips
 * and click-to-filter support. Works cleanly in Light Mode and Night Mode.
 */
function project(lat, lon) {
  const x = ((lon + 180) / 360) * 600;
  const y = ((90 - lat) / 180) * 300;
  return { x, y };
}

function ThreatWorldMap({ points = [], selectedIp = "", onSelectIp }) {
  const [hovered, setHovered] = useState(null);

  const validPoints = points.filter(
    (p) =>
      p?.geo &&
      !p.geo.isPrivate &&
      typeof p.geo.latitude === "number" &&
      typeof p.geo.longitude === "number"
  );

  return (
    <div className="admin-card p-4 space-y-3 flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider opacity-70">
          <MapPin className="w-3.5 h-3.5 text-rose-500" />
          <span>Attacker Origin Map</span>
        </div>
        <span className="text-[10px] opacity-60 tabular-nums">
          {validPoints.length} {validPoints.length === 1 ? "origin" : "origins"} plotted
        </span>
      </div>

      <div className="relative w-full aspect-[2/1] rounded-xl bg-[#0d0f14] border border-white/10 overflow-hidden">
        <svg
          viewBox="0 0 600 300"
          className="w-full h-full block"
          role="img"
          aria-label="World map showing attacker IP origin locations"
        >
          {/* Subtle latitude / longitude gridlines */}
          <g stroke="rgba(255,255,255,0.06)" strokeWidth="0.6">
            <line x1="0" y1="75" x2="600" y2="75" />
            <line x1="0" y1="150" x2="600" y2="150" />
            <line x1="0" y1="225" x2="600" y2="225" />
            <line x1="150" y1="0" x2="150" y2="300" />
            <line x1="300" y1="0" x2="300" y2="300" />
            <line x1="450" y1="0" x2="450" y2="300" />
          </g>

          {/* Simplified continental silhouettes (equirectangular 600x300) */}
          <g fill="rgba(255,255,255,0.11)" stroke="rgba(255,255,255,0.16)" strokeWidth="0.6">
            {/* North America */}
            <path d="M45,42 L118,32 L162,48 L178,76 L154,108 L134,126 L124,148 L108,136 L92,115 L72,96 L52,72 Z" />
            {/* Greenland */}
            <path d="M188,22 L226,18 L238,44 L212,56 L192,42 Z" />
            {/* South America */}
            <path d="M148,154 L182,158 L206,186 L192,226 L168,266 L154,252 L144,202 L138,174 Z" />
            {/* Europe */}
            <path d="M276,44 L318,38 L352,48 L358,76 L332,88 L302,86 L282,78 L274,62 Z" />
            {/* Africa */}
            <path d="M274,94 L326,92 L360,118 L366,154 L344,212 L316,228 L296,196 L286,154 L268,128 Z" />
            {/* Asia */}
            <path d="M352,42 L442,36 L522,52 L536,84 L506,118 L478,142 L452,148 L434,132 L416,144 L394,128 L368,112 L352,82 Z" />
            {/* Maritime SE Asia */}
            <path d="M462,156 L498,158 L512,172 L476,174 Z" />
            {/* Australia */}
            <path d="M482,192 L536,194 L552,226 L532,250 L492,244 L476,218 Z" />
          </g>

          {/* Plotted Attacker Origin Pins */}
          {validPoints.map((pt) => {
            const { x, y } = project(pt.geo.latitude, pt.geo.longitude);
            const isSelected = selectedIp && selectedIp === pt.ip;
            const radius = Math.min(8, 3.5 + Math.log2((pt.count || 1) + 1) * 1.4);
            return (
              <g
                key={pt.ip}
                transform={`translate(${x}, ${y})`}
                className="cursor-pointer"
                onMouseEnter={() => setHovered({ ...pt, x, y })}
                onMouseLeave={() => setHovered(null)}
                onClick={() => onSelectIp?.(isSelected ? "" : pt.ip)}
              >
                <circle
                  r={radius + 4}
                  fill={isSelected ? "rgba(214,255,0,0.28)" : "rgba(244,63,94,0.25)"}
                />
                <circle
                  r={radius}
                  fill={isSelected ? "#D6FF00" : "#f43f5e"}
                  stroke="#0d0f14"
                  strokeWidth="1.2"
                />
              </g>
            );
          })}
        </svg>

        {/* Empty Overlay */}
        {validPoints.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="px-3 py-1.5 rounded-lg bg-black/70 border border-white/10 text-[11px] text-white/75">
              Public attacker coordinates will appear here as events are logged.
            </span>
          </div>
        )}

        {/* Hover Tooltip */}
        {hovered && (
          <div className="absolute bottom-2.5 left-2.5 right-2.5 sm:right-auto bg-[#111111]/95 border border-white/15 text-white rounded-lg px-3 py-2 text-[11px] pointer-events-none shadow-lg">
            <p className="font-mono font-bold text-[#D6FF00]">
              {hovered.ip}{" "}
              <span className="text-rose-400 font-sans">
                ({hovered.count} {hovered.count === 1 ? "event" : "events"})
              </span>
            </p>
            <p className="text-white/80">
              {[hovered.geo.city, hovered.geo.country].filter(Boolean).join(", ")}
              {hovered.geo.isp ? ` · ${hovered.geo.isp}` : ""}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export default ThreatWorldMap;
