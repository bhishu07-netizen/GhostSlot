import React, { useEffect, useMemo, useRef, useState } from "react";
import { CalendarClock, MapPin, Clock, Users, ChevronRight, Search, Navigation, Crosshair, ArrowRight } from "lucide-react";
import { MAP_ZONES, CAMPUS_MAP_IMAGE } from "./campus";
import { walkMinutes, walkLabel, nearestPlace, fitGeo, loadAnchors, directionsUrl } from "./location";

// Night palette: amber = free now, white = yours, slate = class on, dim = closed.
const TONE = { free: "#FFB547", mine: "#EEF0F3", busy: "#5C6878", closed: "#3A424C" };

// One status → colour/label rule for every pin and row on the map.
export function pinState(room, status, booking) {
  if (booking && booking.roomId === room.id) return { tone: "mine", text: "booked by you" };
  if (status.closed) return { tone: "closed", text: `closed · opens ${status.busyUntil}` };
  return status.free ? { tone: "free", text: "free now" } : { tone: "busy", text: `class on · free at ${status.busyUntil}` };
}

export default function CampusMap({ rooms, booking, onShowInFind, onBook, you, onSetYou, places = [], focusId, anchorsVersion = 0 }) {
  const [selectedId, setSelectedId] = useState(focusId || null);
  const [placing, setPlacing] = useState(false);
  const svgRef = useRef(null);
  // "Take me there" from Find: jump to that place and show the route.
  useEffect(() => { if (focusId) setSelectedId(focusId); }, [focusId]);
  const geo = useMemo(() => fitGeo(loadAnchors()), [anchorsVersion]);

  // Tap on the map in "set my spot" mode → convert screen → map coordinates.
  function handleMapTap(e) {
    if (!placing || !onSetYou || !svgRef.current) return;
    const svg = svgRef.current;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const p = pt.matrixTransform(ctm.inverse());
    const near = nearestPlace(places, p.x, p.y);
    onSetYou({ x: p.x, y: p.y, label: near ? `near ${near.label}` : "on campus", source: "map", at: Date.now() });
    setPlacing(false);
  }
  const shown = rooms;
  const selected = rooms.find(({ room }) => room.id === selectedId) || shown[0];

  const counts = useMemo(() => {
    const c = { free: 0, mine: 0, busy: 0, closed: 0 };
    shown.forEach(({ room, status }) => { c[pinState(room, status, booking).tone] += 1; });
    return c;
  }, [shown, booking]);

  return (
    <div className="gx-stack-sm" style={{ gap: 14 }}>
      <div className="map-legend" aria-label="Right now">
        {[["free", "free"], ["mine", "yours"], ["busy", "class on"], ["closed", "closed"]].filter(([t]) => t !== "mine" || counts.mine).map(([t, l]) => (
          <span key={t}><i className={`dot ${t}`} aria-hidden="true" /> {counts[t]} {l}</span>
        ))}
      </div>

      {onSetYou && (
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <button type="button" onClick={() => setPlacing((v) => !v)} aria-pressed={placing} className={`btn btn-sm ${placing ? "btn-light" : "btn-ghost"}`}>
            <Crosshair size={13} /> {placing ? "Tap the map where you are…" : you ? "Move my spot" : "Set my spot on the map"}
          </button>
          {you && <span className="small faint">Routes and walking times start from the <b style={{ color: "var(--ink)" }}>You</b> dot.</span>}
        </div>
      )}

      {/* The map scrolls sideways on phones so pins stay big enough to tap. */}
      <div className="map-frame">
        <svg ref={svgRef} onClick={handleMapTap} viewBox="90 96 910 544" role="img" aria-label="Schematic map of Chandigarh University campus with free and busy rooms" style={{ cursor: placing ? "crosshair" : "default" }}>
          <style>{`
            @keyframes gs-pulse { 0% { r: 12; opacity: .55 } 100% { r: 30; opacity: 0 } }
            .gs-pulse { animation: gs-pulse 1.8s ease-out infinite; }
            @keyframes gs-dash { to { stroke-dashoffset: -28 } }
            .gs-route { animation: gs-dash 1.2s linear infinite; }
            @media (prefers-reduced-motion: reduce) { .gs-pulse { animation: none; opacity: 0 } .gs-route { animation: none } }
          `}</style>
          <defs>
            <pattern id="gs-grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M40 0H0V40" fill="none" stroke="rgba(255,255,255,0.035)" strokeWidth="1" />
            </pattern>
            <radialGradient id="gs-free-glow">
              <stop offset="0" stopColor="#FFB547" stopOpacity="0.45" />
              <stop offset="1" stopColor="#FFB547" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect x="0" y="0" width="1000" height="640" fill="url(#gs-grid)" />
          {CAMPUS_MAP_IMAGE ? (
            <image href={CAMPUS_MAP_IMAGE} x="0" y="0" width="1000" height="640" preserveAspectRatio="xMidYMid slice" opacity="0.4" />
          ) : (
            <>
              {/* roads */}
              <rect x="0" y="596" width="1000" height="44" fill="rgba(255,255,255,0.04)" />
              <line x1="0" y1="618" x2="1000" y2="618" stroke="rgba(255,255,255,0.12)" strokeDasharray="14 12" strokeWidth="1.5" />
              <text x="110" y="633" fill="#4A525C" fontSize="11" letterSpacing="1.5" fontFamily="'JetBrains Mono', monospace">NH-05 · CHANDIGARH–LUDHIANA HIGHWAY</text>
              <rect x="486" y="80" width="26" height="516" rx="4" fill="rgba(255,255,255,0.03)" />
              <rect x="90" y="266" width="900" height="16" rx="4" fill="rgba(255,255,255,0.03)" />
              <rect x="90" y="472" width="530" height="16" rx="4" fill="rgba(255,255,255,0.03)" />
              <g transform="translate(499 590)">
                <rect x="-40" y="-13" width="80" height="20" rx="10" fill="#EEF0F3" />
                <text x="0" y="1" textAnchor="middle" fill="#07090D" fontSize="10" fontWeight="600" letterSpacing="1.2" fontFamily="'JetBrains Mono', monospace">MAIN GATE</text>
              </g>
              {/* buildings and areas */}
              {MAP_ZONES.map((z) => (
                <g key={z.label}>
                  <rect x={z.x} y={z.y} width={z.w} height={z.h} rx="12"
                    fill={z.kind ? "rgba(255,255,255,0.015)" : "#121821"}
                    stroke={z.kind ? "rgba(255,255,255,0.1)" : "rgba(255,255,255,0.09)"} strokeDasharray={z.kind ? "4 5" : undefined} strokeWidth="1" />
                  <text x={z.x + 12} y={z.y + 20} fill="#8A93A0" fontSize="10.5" fontWeight="500" letterSpacing="1" fontFamily="'JetBrains Mono', monospace">{z.label.toUpperCase()}</text>
                </g>
              ))}
              <circle cx="552" cy="418" r="32" fill="none" stroke="rgba(255,255,255,0.08)" strokeDasharray="4 5" />
            </>
          )}
          {/* route from you to the selected place */}
          {you && selected?.room.pos && (() => {
            const p = selected.room.pos, mx = (you.x + p.x) / 2, my = (you.y + p.y) / 2;
            const mins = walkMinutes(you, p);
            return (
              <g style={{ pointerEvents: "none" }}>
                <line x1={you.x} y1={you.y} x2={p.x} y2={p.y} stroke="#EEF0F3" strokeOpacity="0.1" strokeWidth="9" strokeLinecap="round" />
                <line className="gs-route" x1={you.x} y1={you.y} x2={p.x} y2={p.y} stroke="#EEF0F3" strokeOpacity="0.85" strokeWidth="2" strokeDasharray="8 6" strokeLinecap="round" />
                <g transform={`translate(${mx} ${my - 14})`}>
                  <rect x="-32" y="-11" width="64" height="20" rx="10" fill="#07090D" stroke="rgba(255,255,255,0.3)" />
                  <text y="3" textAnchor="middle" fill="#EEF0F3" fontSize="11" fontWeight="500" fontFamily="'JetBrains Mono', monospace">~{mins} min</text>
                </g>
              </g>
            );
          })()}
          {/* pins */}
          {shown.map(({ room, status }) => {
            const p = room.pos;
            if (!p) return null;
            const st = pinState(room, status, booking);
            const isSel = selected && selected.room.id === room.id;
            const col = TONE[st.tone];
            return (
              <g key={room.id} className="map-pin" transform={`translate(${p.x} ${p.y})`} onClick={(e) => { e.stopPropagation(); if (placing && onSetYou) { onSetYou({ x: p.x, y: p.y, label: room.name, placeId: room.id, source: "map", at: Date.now() }); setPlacing(false); } else setSelectedId(room.id); }}
                role="button" tabIndex={0} aria-label={`${room.name}: ${st.text}`} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setSelectedId(room.id)}>
                {st.tone === "free" && <circle r="30" fill="url(#gs-free-glow)" />}
                {st.tone === "mine" && <circle className="gs-pulse" r="12" fill="none" stroke="#EEF0F3" strokeWidth="2" />}
                <circle className="ring" r={isSel ? 15 : 12} fill="#07090D" stroke={col} strokeWidth={isSel ? 2.5 : 1.5} />
                <circle r={isSel ? 5.5 : 4.5} fill={col} />
                {isSel && (
                  <g transform="translate(0 -30)">
                    <rect x={-room.name.length * 3.5 - 12} y="-13" width={room.name.length * 7 + 24} height="22" rx="11" fill="#EEF0F3" />
                    <text y="2" textAnchor="middle" fill="#07090D" fontSize="12" fontWeight="600" fontFamily="'Inter', sans-serif">{room.name}</text>
                  </g>
                )}
              </g>
            );
          })}
          {you && (
            <g transform={`translate(${you.x} ${you.y})`} style={{ pointerEvents: "none" }}>
              <circle className="gs-pulse" r="12" fill="none" stroke="#EEF0F3" strokeWidth="2" />
              <circle r="9" fill="#EEF0F3" stroke="#07090D" strokeWidth="3" />
              <g transform="translate(0 25)">
                <rect x="-19" y="-10" width="38" height="18" rx="9" fill="#07090D" stroke="rgba(255,255,255,0.3)" />
                <text y="3" textAnchor="middle" fill="#EEF0F3" fontSize="10" fontWeight="600" letterSpacing="1" fontFamily="'JetBrains Mono', monospace">YOU</text>
              </g>
            </g>
          )}
        </svg>
      </div>
      <p className="small faint" style={{ margin: "-4px 0 0" }}>Schematic layout, not to scale. Free or busy comes from the room timetables and bookings.</p>

      {selected && <SpaceDetail item={selected} booking={booking} onShowInFind={onShowInFind} onBook={onBook} you={you} geo={geo} />}

      <div className="gx-stack-sm">
        <div className="sec">All rooms · tap to select</div>
        <div className="rows">
          {shown.map(({ room, status }) => {
            const st = pinState(room, status, booking);
            const on = selected?.room.id === room.id;
            return (
              <div key={room.id} className="row">
                <button type="button" className="row-head" aria-pressed={on} onClick={() => setSelectedId(room.id)} style={on ? { background: "linear-gradient(90deg, rgba(255,255,255,0.05), transparent)" } : undefined}>
                  <span className="row-title">{room.name}</span>
                  <span className="row-sub"><span className={`status ${st.tone}`}><i className={`dot ${st.tone}`} aria-hidden="true" />{st.text}</span><span className="faint" aria-hidden="true">/</span>{room.block}{you && room.pos ? ` · ${walkLabel(walkMinutes(you, room.pos))}` : ""}</span>
                  <span className="row-side"><ChevronRight size={16} aria-hidden="true" /></span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function SpaceDetail({ item, booking, onShowInFind, onBook, you, geo }) {
  const { room, status } = item;
  const st = pinState(room, status, booking);
  const canBook = room.bookable && status.free && !booking;
  const mins = you && room.pos ? walkMinutes(you, room.pos) : null;
  const gmaps = geo && geo.toGeo && room.pos ? directionsUrl(geo.toGeo(room.pos.x, room.pos.y)) : null;
  return (
    <section className="best" style={{ paddingTop: 20 }} aria-label={`${room.name} details`}>
      <div className="best-top"><span className={`kick${st.tone === "free" ? " amber" : ""}`}>Selected</span>{mins != null && <span className="score"><b>~{walkLabel(mins)}</b> from you</span>}</div>
      <h3 style={{ fontSize: 28 }}>{room.name}</h3>
      <span className={`status ${st.tone}`}><i className={`dot ${st.tone}`} aria-hidden="true" />{st.text}</span>
      <div className="facts" style={{ marginTop: 14 }}>
        <span><MapPin size={12} />{room.block}</span>
        {room.hours && <span><Clock size={12} />{room.hours[0]}–{room.hours[1]}</span>}
        <span><Users size={12} />{room.capacity} seats</span>
      </div>
      {room.description && <p className="small muted" style={{ margin: "12px 0 0", lineHeight: 1.6 }}>{room.description}</p>}
      <p className="small faint" style={{ margin: "10px 0 0", display: "flex", alignItems: "center", gap: 6 }}><CalendarClock size={13} /> Status from the room timetable + bookings</p>
      <div className="best-actions" style={{ gridTemplateColumns: "1fr", marginTop: 16 }}>
        {room.bookable && onBook && (
          <button type="button" onClick={() => canBook && onBook(room, status)} disabled={!canBook} className={`btn btn-block ${canBook ? "btn-amber btn-lg" : "btn-ghost"}`}>
            {booking ? (booking.roomId === room.id ? "Booked by you" : "End your current booking first") : status.free ? <>Book this room <ArrowRight size={15} className="arrow" /></> : "Not free right now"}
          </button>
        )}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {gmaps && <a href={gmaps} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm"><Navigation size={13} /> Walking directions</a>}
          {onShowInFind && <button type="button" onClick={() => onShowInFind(room)} className="btn btn-ghost btn-sm"><Search size={13} /> Other free rooms in this block</button>}
        </div>
      </div>
    </section>
  );
}
