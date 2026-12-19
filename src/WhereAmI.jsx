// "Where are you?" bar: GPS, pick your block, or tap the map.
// Every button is guarded, so mashing "Use my location" fires one GPS
// request, not five, and every failure ends in a clear next step.
import React, { useMemo, useRef, useState } from "react";
import { LocateFixed, MapPin, X, Loader2, ChevronDown } from "lucide-react";
import { readGps, fitGeo, loadAnchors, onCampus, nearestPlace } from "./location";

function ago(at) {
  const m = Math.round((Date.now() - at) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
}
const SOURCE = { gps: "GPS", pick: "you picked", qr: "room link", map: "map tap" };

export default function WhereAmI({ places, location, onSet, onClear, compact = false }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [picking, setPicking] = useState(false);
  const lock = useRef(false);
  const groups = useMemo(() => {
    const g = {};
    for (const p of places) (g[p.group] ||= []).push(p);
    return Object.entries(g);
  }, [places]);

  async function useGps() {
    if (lock.current) return;
    lock.current = true; setBusy(true); setMsg(null);
    try {
      const geo = fitGeo(loadAnchors());
      if (!geo) {
        setMsg({ tone: "warn", text: "GPS isn't calibrated for this campus map yet. Pick where you are below (one tap)." });
        setPicking(true);
        return;
      }
      const fix = await readGps();
      const pt = geo.toMap(fix.lat, fix.lng);
      if (!onCampus(pt)) {
        setMsg({ tone: "warn", text: "Your GPS says you're off campus. Pick where you'll start from instead." });
        setPicking(true);
        return;
      }
      const near = nearestPlace(places, pt.x, pt.y);
      onSet({ x: pt.x, y: pt.y, label: near ? `near ${near.label}` : "on campus", source: "gps", accuracyM: fix.accuracyM, at: Date.now() });
      if (fix.accuracyM > 80) setMsg({ tone: "warn", text: `GPS is rough here (±${fix.accuracyM} m, normal indoors). If it looks off, pick your block.` });
    } catch (e) {
      setMsg({ tone: "warn", text: e.message || "Couldn't get your location. Pick where you are instead." });
      setPicking(true);
    } finally {
      lock.current = false; setBusy(false);
    }
  }

  function pick(id) {
    const p = places.find((x) => x.id === id);
    if (!p) return;
    onSet({ x: p.x, y: p.y, label: p.label, placeId: p.id, source: "pick", at: Date.now() });
    setPicking(false); setMsg(null);
  }

  return (
    <div className={`where${location ? " set" : ""}`}>
      {location ? (
        <div className="where-row">
          <span className="where-ic" aria-hidden="true"><MapPin size={15} /></span>
          <div className="where-text">
            <div className="where-title">You're {location.label.startsWith("near") ? location.label : `at ${location.label}`}</div>
            <div className="where-sub">{SOURCE[location.source] || "set"} · {ago(location.at)} · walking times start here</div>
          </div>
          <div className="where-actions">
            <button type="button" className="btn btn-ghost btn-xs" aria-expanded={picking} onClick={() => setPicking((p) => !p)}>Change</button>
            <button type="button" className="btn btn-ghost btn-xs" onClick={() => { onClear(); setMsg(null); }} aria-label="Clear my location" style={{ padding: 6 }}><X size={13} /></button>
          </div>
        </div>
      ) : (
        <div className="where-row">
          <span className="where-ic" aria-hidden="true"><LocateFixed size={15} /></span>
          <div className="where-text">
            <div className="where-title">Where are you?</div>
            <div className="where-sub">{compact ? "For walking times and routes." : "Get the closest room by real walking time."}</div>
          </div>
          <div className="where-actions">
            <button type="button" className="btn btn-light btn-xs" onClick={useGps} disabled={busy}>
              {busy ? <Loader2 size={12} className="gs-spin" /> : <LocateFixed size={12} />} {busy ? "Locating…" : "Use GPS"}
            </button>
            <button type="button" className="btn btn-ghost btn-xs" aria-expanded={picking} onClick={() => setPicking((p) => !p)}>Pick <ChevronDown size={12} /></button>
          </div>
        </div>
      )}

      {picking && (
        <select className="select" autoFocus defaultValue="" onChange={(e) => pick(e.target.value)} aria-label="Pick where you are">
          <option value="" disabled>I'm at…</option>
          {groups.map(([g, ps]) => (
            <optgroup key={g} label={g}>
              {ps.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </optgroup>
          ))}
        </select>
      )}

      {msg && <div role="status" className="where-msg">{msg.text}</div>}
    </div>
  );
}
