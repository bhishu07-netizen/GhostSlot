// Faculty home: today's teaching, and a quick way to find and book a room
// for an extra or make-up class that fits the section size. Uses the same
// timetable-based room status as the rest of the app.
import React, { useMemo, useState } from "react";
import { CalendarClock, Users, Clock, MapPin, AlertTriangle, ArrowRight } from "lucide-react";

const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const toHHMM = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const DURATIONS = [45, 60, 90, 120];

export default function FacultyHome({ user, day, time, mySlots, rooms, booking, onBook, onOpenTimetable }) {
  const nowMin = toMin(time);
  const [size, setSize] = useState("60");
  const [duration, setDuration] = useState(60);
  const [subject, setSubject] = useState("");

  const today = useMemo(() => mySlots.filter((s) => s.day === day).sort((a, b) => toMin(a.start) - toMin(b.start)), [mySlots, day]);
  const next = today.find((s) => toMin(s.end) > nowMin);
  const title = user.name.startsWith("Dr.") || user.name.startsWith("Prof.") ? user.name.split(" ").slice(0, 2).join(" ") : user.name.split(" ")[0];

  const needed = Math.max(1, Number(size) || 1);
  const endMin = nowMin + duration;
  const clash = today.find((s) => toMin(s.start) < endMin && toMin(s.end) > nowMin);
  const anyClosed = rooms.some(({ room, status }) => (room.category ?? "study") === "study" && status.closed);
  const fits = rooms
    .filter(({ room, status }) => (room.category ?? "study") === "study" && room.bookable !== false && status.free && room.capacity >= needed && status.freeFor >= duration)
    .sort((a, b) => a.room.capacity - b.room.capacity);

  return (
    <div className="gx-stack gx-rise">
      <div>
        <div className="kick">{user.department ? `${user.department} · ` : ""}{day} {time} IST · {today.length} class{today.length === 1 ? "" : "es"} today</div>
        <h3 className="big-name" style={{ marginTop: 8, fontSize: 28 }}>Good to see you, {title}</h3>
      </div>

      <div className="gx-stack-sm">
        <div className="sec">Today's classes</div>
        <p className="small muted" style={{ margin: 0 }}>{next ? (toMin(next.start) <= nowMin ? `Teaching now: ${next.subject}` : `Next: ${next.subject} at ${next.start}`) : today.length ? "Done for the day." : "No classes on your timetable today."}</p>
        {today.length > 0 && (
          <div className="rows">
            {today.map((s) => {
              const st = toMin(s.end) <= nowMin ? "done" : toMin(s.start) <= nowMin ? "now" : "later";
              return (
                <div key={s.id} className="row-static" style={{ opacity: st === "done" ? 0.5 : 1 }}>
                  <div style={{ minWidth: 0, display: "flex", alignItems: "center", gap: 10 }}>
                    <i className={`dot ${st === "now" ? "mine" : st === "later" ? "busy" : "closed"}`} aria-hidden="true" />
                    <span className="row-title" style={{ fontSize: 14 }}>{s.subject}</span>
                  </div>
                  <span className="mono">{s.start}–{s.end}{st === "now" ? " · now" : ""}</span>
                </div>
              );
            })}
          </div>
        )}
        <button type="button" onClick={onOpenTimetable} className="btn btn-ghost btn-sm" style={{ alignSelf: "flex-start" }}><CalendarClock size={13} /> Edit my teaching timetable</button>
      </div>

      <div className="gx-stack-sm" style={{ gap: 14 }}>
        <div className="sec">Book a room for an extra class</div>
        <p className="small muted" style={{ margin: 0 }}>Rooms free from {time} for the whole class, smallest that fits first so big halls stay open.</p>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(90px, 1fr) 2fr", gap: 8 }}>
          <label className="label">Students
            <input className="input input-sm" type="number" min="1" max="300" inputMode="numeric" value={size} onChange={(e) => setSize(e.target.value)} />
          </label>
          <label className="label">Class / topic (optional)
            <input className="input input-sm" value={subject} maxLength={40} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. DBMS make-up class" />
          </label>
        </div>
        <div className="wrap" role="group" aria-label="Class length">
          {DURATIONS.map((d) => <button key={d} type="button" onClick={() => setDuration(d)} aria-pressed={duration === d} className={`chip${duration === d ? " on" : ""}`}><Clock size={12} />{d} min</button>)}
        </div>

        {clash && (
          <div role="note" className="note"><AlertTriangle size={14} /><span>This overlaps your <b>{clash.subject}</b> ({clash.start}–{clash.end}).</span></div>
        )}
        {anyClosed && fits.length === 0 && <p className="small muted" style={{ margin: 0 }}>Teaching rooms are closed at this time (open 09:00–17:00, Mon–Sat). Pick another day or time at the top.</p>}
        {!anyClosed && fits.length === 0 && <p className="small muted" style={{ margin: 0 }}>No room is free for {duration} min with {needed} seats from {time}. Try a shorter class or a smaller group.</p>}

        {fits.length > 0 && (
          <div className="rows">
            {fits.map(({ room, status }) => {
              const mine = booking?.roomId === room.id;
              return (
                <div key={room.id} className="row-static">
                  <div style={{ minWidth: 0 }}>
                    <div className="row-title">{room.name}</div>
                    <div className="row-sub" style={{ marginTop: 4 }}>
                      <span className="status free"><i className="dot free" aria-hidden="true" />free till {toHHMM(status.freeUntilMin)}</span>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Users size={12} /> {room.capacity}</span>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><MapPin size={12} /> {room.block}</span>
                    </div>
                  </div>
                  {mine ? (
                    <span className="status mine"><i className="dot mine" aria-hidden="true" />booked</span>
                  ) : (
                    <button type="button" disabled={!!booking} onClick={() => onBook(room, duration, subject.trim() || "Extra class")} className="btn btn-amber btn-sm">
                      Book {toHHMM(nowMin)}–{toHHMM(endMin)} <ArrowRight size={13} className="arrow" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {booking && <p className="small faint" style={{ margin: 0 }}>You have one active booking. End it from the bar at the top to book another.</p>}
      </div>
    </div>
  );
}
