import React, { useState, useEffect, useMemo, useRef, lazy, Suspense } from "react";
import Papa from "papaparse";
import {
  MapPin, Users, Plug, Volume1, VolumeX, Search, Snowflake, X, CalendarClock, Plus, Trash2,
  LogOut, Upload, Download, FileWarning, Info, AlertTriangle, ArrowRight, RefreshCw, Wifi,
  ShieldCheck, MonitorSmartphone, Map as MapIcon, BookOpen, UserRound, Navigation, WifiOff,
  ChevronDown, SlidersHorizontal, Sparkles, CircleDot, Footprints, Maximize2, School, Monitor, Presentation, Armchair,
} from "lucide-react";
import AuthScreen from "./auth/AuthScreen";
import PrivacyNotice from "./auth/PrivacyNotice";
import { ROLE_META } from "./auth/roles";
import { GhostMark } from "./brand/BrandMark";
import { api } from "./api";
import { ROOM_POSITIONS } from "./campus";
import WhereAmI from "./WhereAmI";
import ErrorBoundary from "./ErrorBoundary";
import CampusScene from "./campus3d/CampusScene";
import Sheet from "./ui/Sheet";
import { BestSkeleton, ScreenSkeleton } from "./ui/Skeleton";
import { placeList, findPlace, walkMinutes, walkLabel, loadLocation, saveLocation } from "./location";
import { loadState, saveState, clearState, cleanSlots, cleanRoomSlots } from "./persist";

// Heavier screens load only when opened, so the first screen appears faster.
const CampusAI = lazy(() => import("./CampusAI"));
const CampusMap = lazy(() => import("./CampusMap"));
const FacultyHome = lazy(() => import("./roles/FacultyHome"));
function ScreenLoading() {
  return <ScreenSkeleton />;
}

// =========================================================================
// CONSTANTS
// =========================================================================
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const PICKER_DAYS = [...DAYS, "Sun"];
// The demo story (seed timetables) is tuned for this moment.
const DEMO_DAY = "Mon";
const DEMO_TIME = "11:15";

// Current day + time on India's clock, whatever the viewer's device timezone.
function nowIST() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date());
  const get = (t) => parts.find((p) => p.type === t)?.value;
  return { day: get("weekday"), time: `${get("hour")}:${get("minute")}` };
}
const CAMPUS_START = "09:00";
const CAMPUS_END = "17:00";

const STUDY_ROOMS = [
  { id: "A2-104", name: "A2 · 104", block: "A2 Block", floor: "1st floor", capacity: 60, walk: "3 min walk", tags: ["plug", "ac"], vibe: "quiet", util7d: 22, type: "classroom",
    description: "Spacious A2 Block classroom with natural lighting and quiet surroundings. Great for solo study, revision, or focused individual work between classes." },
  { id: "D-Block-LT3", name: "D Block · LT-3", block: "D Block", floor: "Ground floor", capacity: 120, walk: "7 min walk", tags: ["plug"], vibe: "loud", util7d: 61, type: "lecture_hall",
    description: "Large lecture theatre with stadium seating for 120 and a projector setup. High demand during lunch hours — book it early or you're on the canteen floor." },
  { id: "CSE-Lab-9", name: "CSE Block · Lab 9", block: "CSE Block", floor: "2nd floor", capacity: 40, walk: "1 min walk", tags: ["plug", "ac", "wifi+"], vibe: "quiet", util7d: 12, type: "lab",
    description: "High-spec computer lab with 40 workstations, Wi-Fi+, and AC. Perfect for coding sessions, project work, or anything that needs a power socket and stable internet." },
  { id: "A1-212", name: "A1 · 212", block: "A1 Block", floor: "2nd floor", capacity: 70, walk: "5 min walk", tags: ["ac"], vibe: "medium", util7d: 44, type: "classroom",
    description: "Standard A1 Block classroom with good natural light and decent acoustics. Works well for group study sessions or quiet solo work when CSE is packed." },
  { id: "Library-Pod-4", name: "Library · Pod 4", block: "Central Library", floor: "3rd floor", capacity: 8, walk: "6 min walk", tags: ["plug", "wifi+", "ac"], vibe: "silent", util7d: 8, type: "pod",
    description: "Tucked-away study pod on the library's 3rd floor. Smallest spot on campus (8 seats) but the most peaceful — power outlets, Wi-Fi+, and AC all included." },
  { id: "D-Block-210", name: "D Block · 210", block: "D Block", floor: "2nd floor", capacity: 55, walk: "8 min walk", tags: ["plug"], vibe: "medium", util7d: 33, type: "classroom",
    description: "Mid-sized D Block classroom that most students walk past without noticing. Solid fallback option when everything closer is occupied — and it usually is free." },
];

// Every room's free/busy status comes only from its timetable (plus bookings).
const ROOM_META = STUDY_ROOMS.map((r) => ({ bookable: true, hours: [CAMPUS_START, CAMPUS_END], pos: ROOM_POSITIONS[r.id], ...r }));
const TIMETABLE_ROOMS = ROOM_META;

// seed data tuned so the default demo (Mon, 11:15) tells a clean story:
// student is free 11:00-13:00 -> CSE Lab 9 is wide open (best), A2-104 only
// has 45 real minutes left (worse), Library Pod 4 is open but far + small.
// Demo timetables repeat every weekday so the app tells the same story in
// live mode on any day, not just on Mondays.
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const everyWeekday = (slots) => slots.flatMap((s) => WEEKDAYS.map((d) => ({ ...s, id: d === "Mon" ? s.id : `${s.id}-${d}`, day: d })));

const SEED_ROOM_SLOTS_MON = {
  "A2-104": [{ id: "s1", day: "Mon", start: "09:00", end: "10:30", subject: "DBMS" }, { id: "s2", day: "Mon", start: "12:00", end: "13:00", subject: "OS Lab" }],
  "D-Block-LT3": [{ id: "s3", day: "Mon", start: "10:30", end: "13:00", subject: "Mechanics" }],
  "CSE-Lab-9": [{ id: "s4", day: "Mon", start: "15:00", end: "16:00", subject: "AI Lab" }],
  "A1-212": [{ id: "s5", day: "Mon", start: "09:00", end: "11:00", subject: "Maths III" }, { id: "s6", day: "Mon", start: "15:00", end: "17:00", subject: "EVS" }],
  "Library-Pod-4": [],
  "D-Block-210": [{ id: "s7", day: "Mon", start: "13:00", end: "14:30", subject: "COA" }],
};
const SEED_ROOM_SLOTS = Object.fromEntries(Object.entries(SEED_ROOM_SLOTS_MON).map(([k, v]) => [k, everyWeekday(v)]));

const SEED_MY_SLOTS_MON = [
  { id: "m1", day: "Mon", start: "09:00", end: "10:00", subject: "DSA" },
  { id: "m2", day: "Mon", start: "10:00", end: "11:00", subject: "DBMS" },
  { id: "m3", day: "Mon", start: "13:00", end: "14:00", subject: "OOPs" },
];
const SEED_MY_SLOTS = everyWeekday(SEED_MY_SLOTS_MON);
// Demo faculty's teaching timetable: the same classes the room timetables
// above already show, so "my classes" and room status agree.
const SEED_TEACHING_SLOTS = everyWeekday([
  { id: "t1", day: "Mon", start: "09:00", end: "10:30", subject: "DBMS · A2 · 104" },
  { id: "t2", day: "Mon", start: "12:00", end: "13:00", subject: "OS Lab · A2 · 104" },
  { id: "t3", day: "Mon", start: "15:00", end: "16:00", subject: "AI Lab · CSE Lab 9" },
]);
// Bookings are only for rooms the timetable shows as empty, and only for work:
// students for group study, projects or prep; faculty for an extra class or other work.
const BOOKING_PURPOSES = {
  student: [
    { id: "group", label: "Group study", hint: "study with friends" },
    { id: "project", label: "Project work", hint: "build, discuss, rehearse" },
    { id: "prep", label: "Exam / placement prep", hint: "focused preparation" },
  ],
  faculty: [
    { id: "extra", label: "Extra class", hint: "make-up or extra lecture" },
    { id: "doubt", label: "Doubt / remedial session", hint: "small group of students" },
    { id: "work", label: "Other work", hint: "evaluation, meeting, prep" },
  ],
};

// Each role gets its own app: first tab is its home.
const ROLE_TABS = {
  student: [
    { id: "find", label: "Find", icon: Search },
    { id: "map", label: "Map", icon: MapIcon },
    { id: "timetable", label: "Timetable", icon: CalendarClock },
    { id: "profile", label: "You", icon: UserRound },
  ],
  faculty: [
    { id: "classes", label: "My classes", icon: BookOpen },
    { id: "find", label: "Free rooms", icon: Search },
    { id: "map", label: "Map", icon: MapIcon },
    { id: "timetable", label: "Timetable", icon: CalendarClock },
    { id: "profile", label: "Profile", icon: UserRound },
  ],
};

const vibeMeta = {
  silent: { icon: VolumeX, label: "silent zone" },
  quiet: { icon: VolumeX, label: "quiet-ish" },
  medium: { icon: Volume1, label: "background hum" },
  loud: { icon: Volume1, label: "chaos energy" },
};

const LOCATIONS = ["Anywhere", "CSE Block", "A1 Block", "A2 Block", "Central Library", "D Block"];
const DURATION_PRESETS = [30, 60, 90, 120];
const DEFAULT_PREFS = { duration: 60, location: "Anywhere", vibe: null, requirements: [], capacity: 0, freeText: "", sortBy: "bestMatch", roomType: null, walkTime: null, freeOnly: false };
const DEMO_QUERY = "I need a quiet place near CSE for 90 minutes with charging.";

// =========================================================================
// TIME HELPERS
// =========================================================================
function toMin(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}
function toHHMM(min) {
  const h = Math.floor(min / 60), m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
function fmtMin(m) {
  if (m >= 60) { const h = Math.floor(m / 60), rest = m % 60; return `${h}h${rest ? ` ${rest}m` : ""}`; }
  return `${m}m`;
}
// merge occupied slots for a given day, return sorted non-overlapping busy intervals (in minutes)
function busyIntervals(slots, day) {
  const todays = slots.filter((s) => s.day === day).map((s) => [toMin(s.start), toMin(s.end)]).sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const [s, e] of todays) {
    if (merged.length && s <= merged[merged.length - 1][1]) {
      merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], e);
    } else merged.push([s, e]);
  }
  return merged;
}
// invert busy intervals within campus window -> free windows
function freeWindows(slots, day) {
  const busy = busyIntervals(slots, day);
  const start = toMin(CAMPUS_START), end = toMin(CAMPUS_END);
  const free = [];
  let cursor = start;
  for (const [s, e] of busy) {
    if (s > cursor) free.push([cursor, Math.min(s, end)]);
    cursor = Math.max(cursor, e);
  }
  if (cursor < end) free.push([cursor, end]);
  return free.filter(([s, e]) => e > s);
}
// status of a room at a given minute on a given day
function roomStatus(slots, day, nowMin) {
  // Teaching blocks are shut on Sundays and outside campus hours.
  const open = toMin(CAMPUS_START), close = toMin(CAMPUS_END);
  if (day === "Sun" || nowMin >= close) {
    const nextDay = day === "Sat" || day === "Sun" ? "Mon" : "tomorrow";
    return { free: false, closed: true, busyUntil: `${CAMPUS_START} ${nextDay}`, freeFor: 0 };
  }
  if (nowMin < open) return { free: false, closed: true, busyUntil: CAMPUS_START, freeFor: 0 };
  const busy = busyIntervals(slots, day);
  const current = busy.find(([s, e]) => nowMin >= s && nowMin < e);
  if (current) return { free: false, busyUntil: toHHMM(current[1]) };
  const next = busy.find(([s]) => s > nowMin);
  const until = next ? next[0] : toMin(CAMPUS_END);
  return { free: true, freeUntilMin: until, freeFor: Math.max(0, until - nowMin) };
}
function spaceStatus(room, slots, day, nowMin) {
  return roomStatus(slots, day, nowMin);
}
function inAnyWindow(windows, min) {
  return windows.some(([s, e]) => min >= s && min < e);
}
// how many minutes remain in whatever free window contains `atMin` (0 if not in one)
function getAvailableDuration(windows, atMin) {
  const w = windows.find(([s, e]) => atMin >= s && atMin < e);
  return w ? w[1] - atMin : 0;
}
// first window (anywhere in the day) long enough to hold `duration` minutes
function findCompatibleFreeWindow(windows, duration) {
  return windows.find(([s, e]) => e - s >= duration) || null;
}

// =========================================================================
// NATURAL-LANGUAGE INTENT PARSER
// Local, rule-based — no external API/key needed. Deliberately structured
// so a real LLM call could be swapped in later behind the same signature.
// =========================================================================
function parseNaturalLanguageQuery(raw) {
  const q = (raw || "").toLowerCase().trim();
  const result = { duration: null, vibe: null, location: null, requirements: [], capacity: null };
  if (!q) return result;

  let m;
  if ((m = q.match(/(\d+)\s*(?:min|mins|minute|minutes)\b/))) result.duration = parseInt(m[1], 10);
  else if ((m = q.match(/(\d+(?:\.\d+)?)\s*(?:hr|hrs|hour|hours)\b/))) result.duration = Math.round(parseFloat(m[1]) * 60);
  else if (/half an? hour/.test(q)) result.duration = 30;
  else if (/\ban hour\b/.test(q)) result.duration = 60;
  else if (/couple (?:of )?hours/.test(q)) result.duration = 120;

  const vibeMap = { quiet: "quiet", silent: "silent", study: "quiet", focus: "quiet", peaceful: "quiet", social: "medium", group: "medium", loud: "loud", chaos: "loud", chill: "medium" };
  for (const key of Object.keys(vibeMap)) {
    if (new RegExp(`\\b${key}\\b`).test(q)) { result.vibe = vibeMap[key]; break; }
  }

  const locationMap = [
    [/\bcse\b/, "CSE Block"],
    [/\blibrary\b/, "Central Library"],
    [/\ba ?1\b|a1 block/, "A1 Block"],
    [/\ba ?2\b|a2 block/, "A2 Block"],
    [/\bd block\b|block d\b/, "D Block"],
  ];
  for (const [re, block] of locationMap) { if (re.test(q)) { result.location = block; break; } }

  if (/charg(e|ing)|\bplug\b|\bpower\b|\bsocket\b/.test(q)) result.requirements.push("plug");
  if (/wi[- ]?fi\+?|\binternet\b/.test(q)) result.requirements.push("wifi+");
  if (/\bac\b|air ?condition/.test(q)) result.requirements.push("ac");

  if ((m = q.match(/\bfor (\d{1,3})\b(?!\s*(?:min|mins|minute|minutes|hr|hrs|hour|hours))/))) result.capacity = parseInt(m[1], 10);
  else if ((m = q.match(/(\d{1,3})\s*(?:people|students|seats|persons)\b/))) result.capacity = parseInt(m[1], 10);

  if (!result.vibe && /\bgroup\b|group work/.test(q)) result.vibe = "medium";
  if (!result.vibe && /\bstudy\b|\bfocus\b/.test(q)) result.vibe = "quiet";

  return result;
}

// =========================================================================
// NATURAL-LANGUAGE INTENT PARSER — GEMINI-POWERED (via our server)
// Same output shape as parseNaturalLanguageQuery. The Gemini key lives only
// on the server (POST /api/ai/parse); the browser never sees it. Callers
// fall back to parseNaturalLanguageQuery on any failure.
// =========================================================================
async function parseQueryWithGemini(raw) {
  const p = await api("/ai/parse", { method: "POST", body: { query: String(raw).slice(0, 300) } });
  return {
    duration: typeof p.duration === "number" ? p.duration : null,
    vibe: p.vibe || null,
    location: p.location || null,
    requirements: Array.isArray(p.requirements) ? p.requirements.filter((r) => ["plug", "wifi+", "ac"].includes(r)) : [],
    capacity: typeof p.capacity === "number" ? p.capacity : null,
  };
}

// CSV safety limits (uploads are parsed in the browser only).
const CSV_MAX_BYTES = 256 * 1024;
const CSV_MAX_ROWS = 500;
function cleanCell(v, max = 60) {
  return String(v ?? "").replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, max);
}

function summarizePrefs(prefs) {
  const parts = [];
  if (prefs.duration) parts.push(`${prefs.duration} min`);
  if (prefs.vibe) parts.push(prefs.vibe);
  if (prefs.location && prefs.location !== "Anywhere") parts.push(prefs.location.replace(" Block", "").replace("Central ", ""));
  if (prefs.requirements?.length) parts.push(prefs.requirements.map((r) => (r === "plug" ? "charging" : r === "wifi+" ? "Wi-Fi" : "AC")).join(" + "));
  if (prefs.capacity) parts.push(`${prefs.capacity}+ seats`);
  return parts;
}

const VIBE_EQUIVALENTS = { quiet: ["quiet", "silent"], silent: ["silent"], medium: ["medium"], loud: ["loud", "medium"] };

// =========================================================================
// RECOMMENDATION / SCORING ENGINE
// =========================================================================
function calculateRoomScore(room, status, prefs) {
  const requestedDuration = prefs.duration || 30;

  let durationScore;
  if (!status.free) durationScore = 0;
  else if (status.freeFor >= requestedDuration) durationScore = 1;
  else durationScore = 0.35 * (status.freeFor / requestedDuration);

  const reqs = prefs.requirements || [];
  const requirementsScore = reqs.length ? reqs.filter((r) => room.tags.includes(r)).length / reqs.length : 1;

  const walkMin = parseInt((room.walk.match(/\d+/) || [5])[0], 10) || 5;
  // With a real "you are here", distance spans up to ~15 min and counts more.
  const baseDistance = room.walkFromYou ? Math.max(0, 1 - (walkMin - 1) / 14) : Math.max(0, 1 - (walkMin - 1) / 9);
  let distanceScore = baseDistance;
  if (prefs.location && prefs.location !== "Anywhere") distanceScore = room.block === prefs.location ? 1 : 0.15;

  let vibeScore = 1;
  if (prefs.vibe) vibeScore = (VIBE_EQUIVALENTS[prefs.vibe] || [prefs.vibe]).includes(room.vibe) ? 1 : 0.25;

  const utilScore = Math.max(0, 1 - room.util7d / 100);

  let capacityScore = 0.8;
  if (prefs.capacity) capacityScore = room.capacity >= prefs.capacity ? 1 : 0.15;

  const weights = room.walkFromYou
    ? { duration: 0.32, requirements: 0.22, distance: 0.24, vibe: 0.09, util: 0.08, capacity: 0.05 }
    : { duration: 0.35, requirements: 0.25, distance: 0.15, vibe: 0.10, util: 0.10, capacity: 0.05 };
  const raw =
    weights.duration * durationScore +
    weights.requirements * requirementsScore +
    weights.distance * distanceScore +
    weights.vibe * vibeScore +
    weights.util * utilScore +
    weights.capacity * capacityScore;

  return { score: Math.round(raw * 100), durationScore, requirementsScore, distanceScore, vibeScore, utilScore, capacityScore };
}

function getRecommendationExplanation(room, status, prefs) {
  const requestedDuration = prefs.duration || 30;
  const lines = [];
  if (status.closed) { lines.push(`Closed now · opens ${status.busyUntil}`); lines.push(room.walk); return lines; }
  if (status.free && status.freeFor >= requestedDuration) lines.push(`Free for ${fmtMin(status.freeFor)} — covers your ${requestedDuration} min ask`);
  else if (status.free) lines.push(`Free for ${fmtMin(status.freeFor)} — a bit short of your ${requestedDuration} min ask`);
  else lines.push(`Class on till ${status.busyUntil}`);
  if (prefs.vibe && (VIBE_EQUIVALENTS[prefs.vibe] || [prefs.vibe]).includes(room.vibe)) lines.push(`${vibeMeta[room.vibe].label} — matches your vibe`);
  (prefs.requirements || []).forEach((r) => {
    if (room.tags.includes(r)) lines.push(r === "plug" ? "Charging available" : r === "wifi+" ? "Wi-Fi+ available" : "AC available");
  });
  if (prefs.location && prefs.location !== "Anywhere" && room.block === prefs.location) lines.push(`Right in ${prefs.location}`);
  lines.push(room.walk);
  return lines;
}

// =========================================================================
// SMALL UI ATOMS (styles live in shell.css)
// =========================================================================

// room status label used consistently across the app
function statusMeta(room, status, prefs, booking) {
  if (booking && booking.roomId === room.id) return { tone: "mine", label: `yours · ${fmtMin(Math.ceil(booking.secondsLeft / 60))} left` };
  if (status.closed) return { tone: "closed", label: `closed · opens ${status.busyUntil}` };
  if (!status.free) return { tone: "busy", label: `class on · free at ${status.busyUntil}` };
  const requestedDuration = prefs?.duration || 30;
  if (status.freeFor < requestedDuration) return { tone: "short", label: `only ${fmtMin(status.freeFor)} free` };
  return { tone: "free", label: `free for ${fmtMin(status.freeFor)}` };
}
function Status({ meta }) {
  return <span className={`status ${meta.tone}`}><i className={`dot ${meta.tone}`} aria-hidden="true" />{meta.label}</span>;
}
// How long a booking from the Book button lasts (same rule as handleBook).
function bookMinutes(prefs, status, wanted) {
  return Math.max(15, Math.min(wanted || prefs.duration || 30, status.freeFor || 0));
}

// One room as a quiet list row; tap to open its details and book it.
function RoomRow({ room, status, prefs, booking, onBook, hasActiveBooking, score, onShowMap }) {
  const [open, setOpen] = useState(false);
  const vm = vibeMeta[room.vibe];
  const VibeIcon = vm.icon;
  const meta = statusMeta(room, status, prefs, booking);
  const isMine = booking && booking.roomId === room.id;
  const canBook = room.bookable !== false && status.free && !hasActiveBooking;
  return (
    <div className={`row${open ? " open" : ""}`}>
      <button type="button" className="row-head" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="row-title">{room.name}</span>
        <span className="row-sub"><Status meta={meta} /><span className="faint" aria-hidden="true">/</span>{room.walk}</span>
        <span className="row-side">
          {typeof score === "number" && <span className="score"><b>{score}</b>%</span>}
          <ChevronDown size={16} aria-hidden="true" />
        </span>
      </button>
      {open && (
        <div className="row-detail">
          {room.description && <p>{room.description}</p>}
          <div className="facts">
            <span><MapPin size={12} />{room.block} · {room.floor}</span>
            <span><Users size={12} />{room.capacity} seats</span>
            <span><VibeIcon size={12} />{vm.label}</span>
            {room.tags.includes("plug") && <span><Plug size={12} />plugs</span>}
            {room.tags.includes("wifi+") && <span><Wifi size={12} />wi-fi+</span>}
            {room.tags.includes("ac") && <span><Snowflake size={12} />ac</span>}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {room.bookable === false ? (
              <span className="badge">{status.closed ? `Closed · opens ${status.busyUntil}` : "Walk in · no booking needed"}</span>
            ) : isMine ? (
              <span className="badge"><i className="dot mine" />Reserved by you</span>
            ) : (
              <button type="button" className={`btn btn-sm ${canBook ? "btn-amber" : "btn-ghost"}`} onClick={() => canBook && onBook(room, status)} disabled={!canBook}>
                {status.closed ? "Closed right now" : !status.free ? "Class going on" : hasActiveBooking ? "End your booking first" : <>Book {bookMinutes(prefs, status)} min <ArrowRight size={14} className="arrow" /></>}
              </button>
            )}
            {onShowMap && <button type="button" className="btn btn-sm btn-ghost" onClick={() => onShowMap(room)}><Navigation size={13} /> On the map</button>}
          </div>
        </div>
      )}
    </div>
  );
}

function TimeDayPicker({ day, setDay, time, setTime, live, onLive, onDemo }) {
  return (
    <div className="clock">
      <CalendarClock size={13} aria-hidden="true" />
      <select aria-label="Day" value={day} onChange={(e) => setDay(e.target.value)}>
        {PICKER_DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
      </select>
      <span className="sep" aria-hidden="true">·</span>
      <input aria-label="Time" type="time" value={time} onChange={(e) => e.target.value && setTime(e.target.value)} />
      {live
        ? <span className="live" title="Following the real time in India"><i aria-hidden="true" />LIVE</span>
        : <button type="button" onClick={onLive} title="Go back to the real time in India">Now</button>}
      {!(day === DEMO_DAY && time === DEMO_TIME && !live) && (
        <button type="button" onClick={onDemo} title="Jump to the time the demo data is set up for">Demo</button>
      )}
    </div>
  );
}

function CsvImport({ label, hint, onFile, onTemplate, summary }) {
  return (
    <div className="drop">
      <div className="drop-head">
        <div className="drop-title">{label}</div>
        <button type="button" className="btn btn-quiet btn-xs" onClick={onTemplate}><Download size={12} /> Template</button>
      </div>
      <label className="btn btn-light btn-sm upload">
        <Upload size={14} /> Upload CSV
        <input type="file" accept=".csv" onChange={onFile} aria-label={label} />
      </label>
      <div className="small faint" style={{ display: "flex", gap: 6 }}><FileWarning size={12} style={{ flex: "none", marginTop: 3 }} /><span>{hint}</span></div>
      {summary && (
        <div className="tally">
          <span>Imported <b>{summary.added}</b></span>
          {summary.skipped > 0 && <span>Skipped <b>{summary.skipped}</b></span>}
          {summary.conflicts > 0 && <span className="err">Conflicts {summary.conflicts}</span>}
        </div>
      )}
    </div>
  );
}

function hasOverlap(existingSlots, day, start, end) {
  return existingSlots.some((s) => s.day === day && toMin(start) < toMin(s.end) && toMin(end) > toMin(s.start));
}

function SlotForm({ day, onAdd, roomOptions, existingSlotsFor }) {
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("10:00");
  const [subject, setSubject] = useState("");
  const [roomId, setRoomId] = useState(roomOptions ? roomOptions[0].id : null);
  const [error, setError] = useState("");

  function submit() {
    setError("");
    if (toMin(end) <= toMin(start)) { setError("End time has to be after the start time."); return; }
    if (toMin(start) < toMin(CAMPUS_START) || toMin(end) > toMin(CAMPUS_END)) { setError(`Keep it within campus hours (${CAMPUS_START}–${CAMPUS_END}).`); return; }
    const existing = existingSlotsFor ? existingSlotsFor(roomId) : [];
    if (hasOverlap(existing, day, start, end)) { setError("That overlaps an existing booking on this day."); return; }
    onAdd({ id: `x${Date.now()}`, day, start, end, subject: subject || "class" }, roomId);
    setSubject("");
  }

  return (
    <div className="slotform">
      {roomOptions && (
        <select className="select input-sm" aria-label="Room" value={roomId} onChange={(e) => setRoomId(e.target.value)}>
          {roomOptions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
      )}
      <div className="slotform-row">
        <input className="input input-sm" aria-label="Start time" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
        <input className="input input-sm" aria-label="End time" type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
      </div>
      <input className="input input-sm" aria-label="Subject or class code" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject or class code" maxLength={60} />
      {error && <div className="err-text" role="alert">{error}</div>}
      <button type="button" className="btn btn-ghost btn-sm btn-block" onClick={submit}><Plus size={14} /> Add to {day}'s timetable</button>
    </div>
  );
}

function GhostSlotInfo() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" className="btn btn-quiet btn-sm" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Info size={14} /> What's a Ghost Slot? <ChevronDown size={14} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .3s var(--ease)" }} />
      </button>
      {open && (
        <p className="small muted" style={{ margin: "6px 0 0", animation: "gx-rise .4s var(--ease) both" }}>
          A <b style={{ color: "var(--ink)" }}>Ghost Slot</b> is a campus space that's technically assigned or timetabled, but sitting empty right now. GhostSlot finds these hidden pockets of capacity and matches them to students who actually need space.
        </p>
      )}
    </div>
  );
}

const SORT_OPTIONS = [
  { id: "bestMatch", label: "Best match", icon: Sparkles },
  { id: "freeFirst", label: "Free first", icon: CircleDot },
  { id: "nearest", label: "Nearest", icon: Footprints },
  { id: "largest", label: "Largest", icon: Maximize2 },
];
const ROOM_TYPE_OPTIONS = [
  { id: "classroom", label: "Classroom", icon: School },
  { id: "lab", label: "Lab", icon: Monitor },
  { id: "lecture_hall", label: "Lecture hall", icon: Presentation },
  { id: "pod", label: "Study pod", icon: Armchair },
];
const WALK_OPTIONS = [
  { id: null, label: "Any" },
  { id: 3, label: "≤ 3 min" },
  { id: 5, label: "≤ 5 min" },
  { id: 8, label: "≤ 8 min" },
];
const CAP_OPTIONS = [
  { id: 0, label: "Any" },
  { id: 1, label: "Cozy (≤ 20)" },
  { id: 21, label: "Medium (21–60)" },
  { id: 61, label: "Large (61+)" },
];
const VIBE_OPTIONS = [{ v: null, l: "Any" }, { v: "silent", l: "Silent" }, { v: "quiet", l: "Quiet-ish" }, { v: "medium", l: "Background hum" }, { v: "loud", l: "Chaos energy" }];
const MUST_HAVES = [["plug", "Charging", Plug], ["wifi+", "Wi-Fi+", Wifi], ["ac", "AC", Snowflake]];

function FiltersPanel({ prefs, setPrefs, onClose, activeCount }) {
  function setSort(id) { setPrefs(p => ({ ...p, sortBy: id })); }
  function toggle(key, val) { setPrefs(p => ({ ...p, [key]: p[key] === val ? null : val })); }
  function setWalk(val) { setPrefs(p => ({ ...p, walkTime: val })); }
  function setCap(val) { setPrefs(p => ({ ...p, capacity: val })); }
  function toggleReq(tag) { setPrefs(p => ({ ...p, requirements: p.requirements.includes(tag) ? p.requirements.filter(r => r !== tag) : [...p.requirements, tag] })); }
  function clearAll() { setPrefs(DEFAULT_PREFS); }

  return (
    <Sheet
      kicker={activeCount > 0 ? `${activeCount} active` : "Refine"}
      title="Sort & filter"
      onClose={onClose}
      footer={(
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <button type="button" className="btn btn-quiet" onClick={clearAll}>Clear all</button>
          <button type="button" className="btn btn-light btn-lg" style={{ flex: 1 }} onClick={onClose}>See results</button>
        </div>
      )}
    >
      <div className="filter-group">
        <div className="sec">Sort by</div>
        <div className="sort-grid">
          {SORT_OPTIONS.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" aria-pressed={prefs.sortBy === id} className={`chip${prefs.sortBy === id ? " on" : ""}`} onClick={() => setSort(id)}><Icon size={16} />{label}</button>
          ))}
        </div>
      </div>
      <div className="filter-group">
        <div className="sec">Room type</div>
        <div className="wrap">
          {ROOM_TYPE_OPTIONS.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" aria-pressed={prefs.roomType === id} className={`chip${prefs.roomType === id ? " on" : ""}`} onClick={() => toggle("roomType", id)}><Icon size={14} />{label}</button>
          ))}
        </div>
      </div>
      <div className="filter-group">
        <div className="sec">Walk time</div>
        <div className="wrap">
          {WALK_OPTIONS.map((opt) => (
            <button key={String(opt.id)} type="button" aria-pressed={prefs.walkTime === opt.id} className={`chip${prefs.walkTime === opt.id ? " on" : ""}`} onClick={() => setWalk(opt.id)}>{opt.label}</button>
          ))}
        </div>
      </div>
      <div className="filter-group">
        <div className="sec">Capacity</div>
        <div className="wrap">
          {CAP_OPTIONS.map((opt) => (
            <button key={opt.id} type="button" aria-pressed={prefs.capacity === opt.id} className={`chip${prefs.capacity === opt.id ? " on" : ""}`} onClick={() => setCap(opt.id)}>{opt.label}</button>
          ))}
        </div>
      </div>
      <div className="filter-group">
        <div className="sec">Vibe</div>
        <div className="wrap">
          {VIBE_OPTIONS.map(({ v, l }) => (
            <button key={String(v)} type="button" aria-pressed={prefs.vibe === v} className={`chip${prefs.vibe === v ? " on" : ""}`} onClick={() => setPrefs(p => ({ ...p, vibe: p.vibe === v ? null : v }))}>{l}</button>
          ))}
        </div>
      </div>
      <div className="filter-group">
        <div className="sec">Must have</div>
        <div className="wrap">
          {MUST_HAVES.map(([tag, label, Icon]) => (
            <button key={tag} type="button" aria-pressed={prefs.requirements.includes(tag)} className={`chip${prefs.requirements.includes(tag) ? " on" : ""}`} onClick={() => toggleReq(tag)}><Icon size={14} />{label}</button>
          ))}
        </div>
      </div>
      <div className="filter-group">
        <div className="toggle-row">
          <div><b>Free rooms only</b><small>Hide rooms with a class on</small></div>
          <button type="button" role="switch" aria-checked={!!prefs.freeOnly} aria-label="Free rooms only" className="switch" onClick={() => setPrefs(p => ({ ...p, freeOnly: !p.freeOnly }))} />
        </div>
      </div>
    </Sheet>
  );
}


// What the 3D campus shows before sign-in: the real rooms at the demo time
// (Mon 11:15) with the seed timetable, run through the same status logic.
const DEMO_SCENE = (() => {
  const nowMin = toMin(DEMO_TIME);
  const list = ROOM_META.map((r) => ({ room: r, status: roomStatus(SEED_ROOM_SLOTS[r.id] || [], DEMO_DAY, nowMin) }));
  const best = list.filter((x) => x.status.free).map((x) => ({ ...x, ...calculateRoomScore(x.room, x.status, DEFAULT_PREFS) })).sort((a, b) => b.score - a.score)[0];
  const rooms = list.map(({ room, status }) => ({
    id: room.id, block: room.block, floor: room.floor, pos: room.pos, capacity: room.capacity,
    free: !!status.free, closed: !!status.closed, best: !!best && best.room.id === room.id,
    label: room.name, note: status.free ? `free ${fmtMin(status.freeFor)}` : null,
  }));
  return { rooms, free: rooms.filter((r) => r.free).length, bestName: best ? best.room.name : "None free" };
})();

// =========================================================================
// MAIN APP
// =========================================================================
export default function GhostSlot() {
  const [tab, setTab] = useState("find");
  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  const [query, setQuery] = useState("");
  const [understood, setUnderstood] = useState([]);
  const [aiStatus, setAiStatus] = useState("idle"); // idle | loading | gemini | local | error
  const [aiError, setAiError] = useState(null);
  const [matchMyFreeTime, setMatchMyFreeTime] = useState(false);
  // An active booking stores its real end time, so the countdown stays right
  // across reloads, sleeping phones and background tabs.
  const [bookingRaw, setBooking] = useState(null); // { roomId, slotId, roomName, endsAt, purpose }
  const [bookAsk, setBookAsk] = useState(null);      // { room, status, wanted } while picking what the booking is for
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    if (!bookingRaw) return;
    setNowTick(Date.now());
    const t = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, [bookingRaw]);
  const booking = useMemo(() => (bookingRaw ? { ...bookingRaw, secondsLeft: Math.max(0, Math.round((bookingRaw.endsAt - nowTick) / 1000)) } : null), [bookingRaw, nowTick]);
  const bookingRef = useRef(null);
  useEffect(() => { bookingRef.current = bookingRaw; }, [bookingRaw]);
  // Ignore a second tap on the same action within a short window.
  const lastTap = useRef({});
  const once = (k, ms = 800) => { const n = Date.now(); if (n - (lastTap.current[k] || 0) < ms) return false; lastTap.current[k] = n; return true; };
  const queryLock = useRef(false);
  // Where you are on campus (GPS, picked, map tap or a map link).
  const [you, setYouRaw] = useState(null);
  const [mapFocusId, setMapFocusId] = useState(null);
  const [anchorsVersion, setAnchorsVersion] = useState(0);
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine !== false));
  const restoredFor = useRef(null);
  const [extraBooked, setExtraBooked] = useState(0);
  const [showFilters, setShowFilters] = useState(false);
  const [toast, setToast] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [aiConfigured, setAiConfigured] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePw, setDeletePw] = useState("");
  const [deleteErr, setDeleteErr] = useState("");
  const role = ROLE_TABS[currentUser?.role] ? currentUser.role : "student";
  const isStudent = role === "student";
  // When someone signs in (or a session is restored), open their role's home
  // and load the matching demo timetable (classes taken vs classes taught).
  useEffect(() => {
    if (!currentUser) return;
    setTab(ROLE_TABS[role][0].id);
    setTtSubTab("mine");
    // Restore this person's saved timetable and booking (this browser).
    const saved = loadState(currentUser.id);
    const savedSlots = saved && cleanSlots(saved.mySlots);
    const savedRooms = saved && cleanRoomSlots(saved.roomSlots);
    // Only the shared demo accounts get the sample timetable; a new sign-up starts empty.
    const demo = !!currentUser.isDemo;
    setMySlots(savedSlots || (demo ? (role === "faculty" ? SEED_TEACHING_SLOTS : SEED_MY_SLOTS) : []));
    let b = saved && saved.booking;
    const bookingOk = b && typeof b.endsAt === "number" && b.endsAt > Date.now() && typeof b.roomId === "string";
    const rooms = savedRooms || SEED_ROOM_SLOTS;
    // Drop leftover "Reserved (you)" slots except the live booking.
    const tidy = Object.fromEntries(Object.entries(rooms).map(([k, v]) => [k, v.filter((x) => !String(x.id).startsWith("book_") || (bookingOk && x.id === b.slotId))]));
    setRoomSlots(tidy);
    setBooking(bookingOk ? b : null);
    bookingRef.current = bookingOk ? b : null;
    setExtraBooked(0);
    // Where you are: a fresh map link (/?at=<room>) wins over the saved spot.
    let loc = loadLocation(currentUser.id);
    try {
      const at = sessionStorage.getItem("gs.pendingAt");
      if (at) {
        sessionStorage.removeItem("gs.pendingAt");
        const place = findPlace(placeList(ROOM_META), at);
        if (place) { loc = { x: place.x, y: place.y, label: place.label, placeId: place.id, source: "qr", at: Date.now() }; setToast(`You're at ${place.label}. Showing the closest free spots from here.`); }
      }
    } catch { /* ignore */ }
    setYouRaw(loc);
    restoredFor.current = currentUser.id;
  }, [currentUser?.id, role]);

  const setYou = (loc) => { setYouRaw(loc); if (currentUser) saveLocation(currentUser.id, loc); if (loc) setToast(`Got it. Walking times now start from ${loc.label.replace(/^near /, "")}.`); };

  // Restore an existing session (httpOnly cookie) and check if AI is on.
  useEffect(() => {
    api("/auth/session").then(({ user }) => setCurrentUser(user || null)).catch(() => setCurrentUser(null)).finally(() => setAuthChecked(true));
    api("/ai/status").then((r) => setAiConfigured(!!r.configured)).catch(() => setAiConfigured(false));
  }, []);

  // Day/time follow the real IST clock until the user picks one by hand.
  const [clock, setClock] = useState(() => ({ live: true, ...nowIST() }));
  useEffect(() => {
    if (!clock.live) return;
    const tick = () => setClock((c) => {
      if (!c.live) return c;
      const n = nowIST();
      return n.day === c.day && n.time === c.time ? c : { live: true, ...n };
    });
    tick();
    const t = setInterval(tick, 15 * 1000);
    return () => clearInterval(t);
  }, [clock.live]);
  const day = clock.day;
  const time = clock.time;
  const setDay = (d) => setClock((c) => ({ ...c, live: false, day: d }));
  const setTime = (t) => setClock((c) => ({ ...c, live: false, time: t }));
  const goLive = () => setClock({ live: true, ...nowIST() });
  const goDemo = () => setClock({ live: false, day: DEMO_DAY, time: DEMO_TIME });
  const pickerProps = { day, setDay, time, setTime, live: clock.live, onLive: goLive, onDemo: goDemo };
  const [mySlots, setMySlots] = useState([]);
  const [roomSlots, setRoomSlots] = useState(SEED_ROOM_SLOTS);
  // Save on every change (only after this user's state has been restored).
  useEffect(() => {
    if (!currentUser || restoredFor.current !== currentUser.id) return;
    saveState(currentUser.id, { mySlots, roomSlots, booking: bookingRaw });
  }, [currentUser?.id, mySlots, roomSlots, bookingRaw]);
  const [ttSubTab, setTtSubTab] = useState("mine");
  const [myCsvSummary, setMyCsvSummary] = useState(null);
  const [roomCsvSummary, setRoomCsvSummary] = useState(null);

  // Release the room when the booking's time is up (checked every tick, so a
  // phone that slept through the end time releases it as soon as it wakes).
  useEffect(() => {
    if (!bookingRaw || nowTick < bookingRaw.endsAt) return;
    const b = bookingRaw;
    setRoomSlots((rs) => ({ ...rs, [b.roomId]: (rs[b.roomId] || []).filter((s) => s.id !== b.slotId) }));
    setBooking(null);
    bookingRef.current = null;
    setToast("Time's up. Room released automatically. Vacate before the next class catches you red-handed.");
  }, [bookingRaw, nowTick]);

  // Online / offline banner.
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);

  // A link like /?at=<room id> sets "you are here". Remember it (it may have to
  // wait for login), then tidy the address bar.
  useEffect(() => {
    try {
      const at = new URLSearchParams(window.location.search).get("at");
      if (at && /^[A-Za-z0-9:_-]{1,60}$/.test(at)) sessionStorage.setItem("gs.pendingAt", at);
      if (at) window.history.replaceState(null, "", window.location.pathname + window.location.hash);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  const nowMin = toMin(time);
  const myFreeWindows = useMemo(() => freeWindows(mySlots, day), [mySlots, day]);
  const myAvailableNow = useMemo(() => getAvailableDuration(myFreeWindows, nowMin), [myFreeWindows, nowMin]);

  const roomsWithStatus = useMemo(() => {
    return ROOM_META.map((r) => {
      const mins = you && r.pos ? walkMinutes(you, r.pos) : null;
      const room = mins != null ? { ...r, walk: walkLabel(mins), walkFromYou: true } : r;
      return { room, status: spaceStatus(r, roomSlots[r.id] || [], day, nowMin) };
    });
  }, [roomSlots, day, nowMin, you]);
  const places = useMemo(() => placeList(ROOM_META), []);

  // hard filters: capacity, location, roomType, walkTime, freeOnly, "only my free time"
  const hardFiltered = useMemo(() => {
    return roomsWithStatus.filter(({ room, status }) => {
      if (prefs.capacity === 1 && room.capacity > 20) return false;
      if (prefs.capacity === 21 && (room.capacity < 21 || room.capacity > 60)) return false;
      if (prefs.capacity === 61 && room.capacity < 61) return false;
      if (prefs.location && prefs.location !== "Anywhere" && room.block !== prefs.location) return false;
      if (prefs.roomType && room.type !== prefs.roomType) return false;
      if (prefs.walkTime) {
        const walkMin = parseInt((room.walk.match(/\d+/) || [99])[0], 10);
        if (walkMin > prefs.walkTime) return false;
      }
      if (prefs.freeOnly && !status.free) return false;
      if (matchMyFreeTime && myAvailableNow < (prefs.duration || 30)) return false;
      return true;
    });
  }, [roomsWithStatus, prefs, matchMyFreeTime, myAvailableNow]);

  const scoredRooms = useMemo(() => {
    const getWalkMin = r => parseInt((r.walk.match(/\d+/) || [5])[0], 10);
    const scored = hardFiltered.map(({ room, status }) => ({ room, status, ...calculateRoomScore(room, status, prefs) }));
    const sortFns = {
      bestMatch: (a, b) => b.score - a.score,
      freeFirst: (a, b) => (b.status.free ? 1 : 0) - (a.status.free ? 1 : 0) || b.score - a.score,
      nearest: (a, b) => getWalkMin(a.room) - getWalkMin(b.room),
      leastUsed: (a, b) => a.room.util7d - b.room.util7d,
      largest: (a, b) => b.room.capacity - a.room.capacity,
    };
    return scored.sort(sortFns[prefs.sortBy] || sortFns.bestMatch);
  }, [hardFiltered, prefs]);

  const bestMatch = scoredRooms[0] || null;
  const alternatives = scoredRooms.slice(1, 4);
  const restOfList = scoredRooms.slice(1);

  const activeFilterCount = useMemo(() => {
    let n = 0;
    if (prefs.sortBy && prefs.sortBy !== "bestMatch") n++;
    if (prefs.roomType) n++;
    if (prefs.walkTime) n++;
    if (prefs.capacity > 0) n++;
    if (prefs.vibe) n++;
    if (prefs.requirements.length) n += prefs.requirements.length;
    if (prefs.freeOnly) n++;
    if (prefs.location && prefs.location !== "Anywhere") n++;
    return n;
  }, [prefs]);

  // closest options for the "no match" fallback — score ALL rooms, ignore hard filters
  const closestOptions = useMemo(() => {
    return roomsWithStatus
      .map(({ room, status }) => ({ room, status, ...calculateRoomScore(room, status, prefs) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 2);
  }, [roomsWithStatus, prefs]);

  function applyParsedQuery(parsed) {
    setPrefs((p) => ({
      ...p,
      duration: parsed.duration ?? p.duration,
      location: parsed.location ?? p.location,
      vibe: parsed.vibe ?? p.vibe,
      requirements: parsed.requirements.length ? Array.from(new Set([...p.requirements, ...parsed.requirements])) : p.requirements,
      capacity: parsed.capacity ?? p.capacity,
    }));
    setUnderstood(summarizePrefs({
      duration: parsed.duration ?? prefs.duration,
      location: parsed.location ?? prefs.location,
      vibe: parsed.vibe ?? prefs.vibe,
      requirements: parsed.requirements.length ? parsed.requirements : prefs.requirements,
      capacity: parsed.capacity ?? prefs.capacity,
    }));
  }

  async function runQuery(raw) {
    if (!raw || !raw.trim() || queryLock.current) return;
    raw = raw.slice(0, 300);
    queryLock.current = true;
    try { await runQueryInner(raw); } finally { queryLock.current = false; }
  }
  async function runQueryInner(raw) {

    // No API key configured: go straight to the local parser — same
    // behavior the app had before the API key integration.
    if (!aiConfigured) {
      setAiStatus("local");
      setAiError(null);
      applyParsedQuery(parseNaturalLanguageQuery(raw));
      return;
    }

    setAiStatus("loading");
    setAiError(null);
    try {
      const parsed = await parseQueryWithGemini(raw);
      setAiStatus("gemini");
      applyParsedQuery(parsed);
    } catch (err) {
      // Gemini failed (bad key, network, rate limit, etc.) — fall back to
      // the original rule-based parser so search never just breaks.
      setAiStatus("error");
      setAiError(err.message || "AI request failed");
      applyParsedQuery(parseNaturalLanguageQuery(raw));
    }
  }
  function runDemoQuery() { setQuery(DEMO_QUERY); runQuery(DEMO_QUERY); }
  function toggleRequirement(tag) {
    setPrefs((p) => ({ ...p, requirements: p.requirements.includes(tag) ? p.requirements.filter((r) => r !== tag) : [...p.requirements, tag] }));
  }

  function handleBook(room, status, wanted, subject) {
    if (bookingRef.current) { setToast("You already have a room. End it from the bar at the top first."); return; }
    if (room.bookable === false) { setToast(`${room.name} can't be booked.`); return; }
    // Only rooms the timetable shows as empty can be booked. Re-check right now:
    // the card on screen might be a few seconds old.
    const fresh = spaceStatus(room, roomSlots[room.id] || [], day, nowMin);
    if (fresh.closed) { setToast(`${room.name} is closed right now.`); return; }
    if (!fresh.free) { setToast(`${room.name} has a class right now. Only empty rooms can be booked.`); return; }
    // First ask what it's for (group study, extra class…), then book.
    if (!subject) { setBookAsk({ room, status: fresh, wanted }); return; }
    if (!once("book", 1200)) return;   // double tap / double click
    status = fresh;
    const duration = Math.max(15, Math.min(wanted || prefs.duration || 30, status.freeFor));
    const endMin = nowMin + duration;
    const slotId = `book_${Date.now()}`;
    const purpose = String(subject).slice(0, 60);
    const label = `${purpose} (${role === "faculty" ? "you" : "booked"})`;
    setRoomSlots((rs) => ({ ...rs, [room.id]: [...(rs[room.id] || []), { id: slotId, day, start: time, end: toHHMM(endMin), subject: label }] }));
    const nb = { roomId: room.id, slotId, roomName: room.name, endsAt: Date.now() + duration * 60 * 1000, purpose };
    bookingRef.current = nb;
    setBooking(nb);
    if (role === "faculty") setExtraBooked((n) => n + 1);
    setToast(`${room.name} booked for ${purpose.toLowerCase()}, ${time}–${toHHMM(endMin)}.`);
  }
  function endEarly() {
    if (!booking || !once("end", 1000)) return;
    bookingRef.current = null;
    setRoomSlots((rs) => ({ ...rs, [booking.roomId]: (rs[booking.roomId] || []).filter((s) => s.id !== booking.slotId) }));
    setBooking(null);
    setToast("Room released early. It's back on the list for everyone.");
  }

  function addMySlot(slot) { setMySlots((s) => [...s, slot]); setToast("Added to your timetable. The AI now knows your business."); }
  function removeMySlot(id) { setMySlots((s) => s.filter((x) => x.id !== id)); }
  function addRoomSlot(slot, roomId) { setRoomSlots((rs) => ({ ...rs, [roomId]: [...(rs[roomId] || []), slot] })); setToast("Room timetable updated. One less mystery on campus."); }
  function removeRoomSlot(roomId, id) { setRoomSlots((rs) => ({ ...rs, [roomId]: rs[roomId].filter((x) => x.id !== id) })); }

  function normalizeDay(v) {
    if (!v) return null;
    const map = { mon: "Mon", monday: "Mon", tue: "Tue", tues: "Tue", tuesday: "Tue", wed: "Wed", weds: "Wed", wednesday: "Wed", thu: "Thu", thur: "Thu", thurs: "Thu", thursday: "Thu", fri: "Fri", friday: "Fri", sat: "Sat", saturday: "Sat" };
    const k = String(v).trim().toLowerCase();
    if (map[k]) return map[k];
    const cap = String(v).trim();
    return DAYS.includes(cap) ? cap : null;
  }
  function normalizeTime(v) {
    if (!v) return null;
    const m = String(v).trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    const h = String(Math.min(23, parseInt(m[1], 10))).padStart(2, "0");
    const mm = String(Math.min(59, parseInt(m[2], 10))).padStart(2, "0");
    return `${h}:${mm}`;
  }
  function matchRoom(key) {
    if (!key) return null;
    const k = String(key).trim().toLowerCase().replace(/\s|·/g, "");
    return TIMETABLE_ROOMS.find((r) => r.id.toLowerCase().replace(/\s|·/g, "") === k) || TIMETABLE_ROOMS.find((r) => r.name.toLowerCase().replace(/\s|·/g, "") === k) || null;
  }

  function importMyCSV(e) {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > CSV_MAX_BYTES) { setToast("That CSV is too big (max 256 KB). A timetable doesn't need that much."); e.target.value = ""; return; }
    Papa.parse(file, {
      preview: CSV_MAX_ROWS,
      header: true, skipEmptyLines: true,
      complete: (res) => {
        let added = 0, skipped = 0, conflicts = 0;
        const newSlots = [];
        const running = [...mySlots];
        res.data.forEach((row, i) => {
          const dayV = normalizeDay(row.day || row.Day);
          const start = normalizeTime(row.start || row.Start);
          const end = normalizeTime(row.end || row.End);
          const subject = cleanCell(row.subject || row.Subject || "class") || "class";
          if (!dayV || !start || !end || toMin(end) <= toMin(start)) { skipped++; return; }
          if (hasOverlap(running, dayV, start, end)) { conflicts++; return; }
          const slot = { id: `c${Date.now()}_${i}`, day: dayV, start, end, subject };
          newSlots.push(slot); running.push(slot); added++;
        });
        setMySlots((s) => [...s, ...newSlots]);
        setMyCsvSummary({ added, skipped, conflicts });
        setToast(`Imported ${added} classes${skipped || conflicts ? ` · skipped ${skipped} · conflicts ${conflicts}` : ""}. CSVs > manual typing, no cap.`);
      },
      error: () => setToast("Couldn't read that CSV. Check the format and try again."),
    });
    e.target.value = "";
  }

  function importRoomCSV(e) {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > CSV_MAX_BYTES) { setToast("That CSV is too big (max 256 KB). A timetable doesn't need that much."); e.target.value = ""; return; }
    Papa.parse(file, {
      preview: CSV_MAX_ROWS,
      header: true, skipEmptyLines: true,
      complete: (res) => {
        let added = 0, skipped = 0, conflicts = 0;
        const grouped = {};
        const runningByRoom = {};
        res.data.forEach((row, i) => {
          const room = matchRoom(row.room || row.Room);
          const dayV = normalizeDay(row.day || row.Day);
          const start = normalizeTime(row.start || row.Start);
          const end = normalizeTime(row.end || row.End);
          const subject = cleanCell(row.subject || row.Subject || "class") || "class";
          if (!room || !dayV || !start || !end || toMin(end) <= toMin(start)) { skipped++; return; }
          const running = runningByRoom[room.id] || [...(roomSlots[room.id] || [])];
          if (hasOverlap(running, dayV, start, end)) { conflicts++; return; }
          const slot = { id: `rc${Date.now()}_${i}`, day: dayV, start, end, subject };
          if (!grouped[room.id]) grouped[room.id] = [];
          grouped[room.id].push(slot);
          runningByRoom[room.id] = [...running, slot];
          added++;
        });
        setRoomSlots((rs) => {
          const copy = { ...rs };
          Object.keys(grouped).forEach((rid) => { copy[rid] = [...(copy[rid] || []), ...grouped[rid]]; });
          return copy;
        });
        setRoomCsvSummary({ added, skipped, conflicts });
        setToast(`Imported ${added} room bookings${skipped || conflicts ? ` · skipped ${skipped} · conflicts ${conflicts}` : ""}.`);
      },
      error: () => setToast("Couldn't read that CSV. Check the format and try again."),
    });
    e.target.value = "";
  }

  function downloadTemplate(kind) {
    const csv = kind === "mine"
      ? "day,start,end,subject\nMon,09:00,10:00,DSA\nMon,10:00,11:00,DBMS\n"
      : "room,day,start,end,subject\nA2-104,Mon,09:00,10:30,DBMS\nCSE-Lab-9,Mon,12:00,13:00,AI Lab\n";
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = kind === "mine" ? "my-timetable-template.csv" : "room-timetable-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleAuthed(u, how) {
    setCurrentUser(u);
    const r = u.role || "student";
    setToast(how === "signup"
      ? `Account made, ${u.name}. Welcome to GhostSlot.`
      : r === "faculty" ? `Welcome back, ${u.name}. Here's your teaching day.`
      : `Welcome back, ${u.name}. Here are the free rooms right now.`);
  }
  async function handleLogout(everywhere = false) {
    try { await api(everywhere ? "/auth/logout-all" : "/auth/logout", { method: "POST" }); } catch { /* session already gone */ }
    setCurrentUser(null); setBooking(null);
  }
  async function deleteAccount() {
    setDeleteErr("");
    try {
      await api("/auth/delete-account", { method: "POST", body: { password: deletePw } });
      clearState(currentUser?.id);
      setDeletePw(""); setDeleteOpen(false); setCurrentUser(null); setBooking(null);
    } catch (e) { setDeleteErr(e.message); }
  }

  // Snapshot of real, current app data for CampusAI — nothing here is
  // invented; it's the same rooms/status/timetable the Find and Timetable
  // tabs already compute, just packaged for the assistant.
  function buildCampusContext() {
    return {
      day,
      time,
      myFreeWindows: myFreeWindows.map(([s, e]) => `${toHHMM(s)}-${toHHMM(e)}`),
      rooms: roomsWithStatus.map(({ room, status }) => ({
        id: room.id,
        name: room.name,
        block: room.block,
        floor: room.floor,
        capacity: room.capacity,
        walk: room.walk,
        vibe: room.vibe,
        tags: room.tags,
        bookable: room.bookable !== false,
        closed: !!status.closed,
        free: status.free,
        freeForMin: status.free ? status.freeFor : null,
        busyUntil: status.free ? null : status.busyUntil,
      })),
    };
  }

  // CampusAI's "View Space" action reuses the existing Find tab + filters —
  // there's no free-text search box for room names, so this narrows the
  // location filter to that room's block instead of building a new view.
  function handleViewSpaceFromAI(roomId) {
    const match = ROOM_META.find((r) => r.id === roomId);
    if (!match) return;
    setTab("find");
    setShowFilters(false);
    setPrefs((p) => ({ ...DEFAULT_PREFS, location: match.block, sortBy: p.sortBy }));
  }

  // What the 3D campus shows: each room's window, lit from the same status
  // logic as the lists. Your room pulses white; the best pick gets a beacon.
  const bookedId = booking ? booking.roomId : null;
  const bestId = bestMatch && bestMatch.status.free ? bestMatch.room.id : null;
  const sceneRooms = useMemo(() => roomsWithStatus.map(({ room, status }) => ({
    id: room.id, block: room.block, floor: room.floor, pos: room.pos, capacity: room.capacity,
    free: !!status.free && !status.closed, closed: !!status.closed,
    mine: bookedId === room.id, best: bestId === room.id,
    label: room.name, note: status.free ? `free ${fmtMin(status.freeFor)}` : null,
  })), [roomsWithStatus, bookedId, bestId]);

  if (!authChecked) {
    return <div className="gx-boot" role="status" aria-label="Loading GhostSlot"><GhostMark size={44} /></div>;
  }
  if (!currentUser) {
    const demo = DEMO_SCENE;
    return (
      <div className="gx-root gx-auth">
        <div className="gx-scene"><CampusScene rooms={demo.rooms} label={`3D campus at the demo time: ${demo.free} of ${demo.rooms.length} rooms free, amber windows are the free rooms.`} /></div>
        <header className="gx-nav"><a className="gx-word" href="/" aria-label="GhostSlot home"><GhostMark size={26} />GhostSlot</a></header>
        <main className="gx-layout">
          <section className="gx-stage" aria-label="GhostSlot">
            <div className="gx-copy">
              <p className="gx-kicker"><i aria-hidden="true" />Chandigarh University · free rooms, from the timetable</p>
              <h1 className="gx-h1"><span>Find a free room</span><span className="l2">before the bell.</span></h1>
              <p className="gx-lede">Every amber window is an empty room right now. Ask in plain words, walk the shortest way, book it in one tap. It frees itself when you're done.</p>
            </div>
            <dl className="gx-readout">
              <div><dt>Free now</dt><dd className="amber"><i className="dot free" aria-hidden="true" />{demo.free} of {demo.rooms.length}</dd></div>
              <div><dt>Best pick</dt><dd>{demo.bestName}</dd></div>
              <div><dt>Your room</dt><dd className="mute">Sign in</dd></div>
              <div><dt>Demo time</dt><dd className="tnum">{DEMO_DAY} {DEMO_TIME}</dd></div>
            </dl>
          </section>
          <section className="gx-dock" aria-label="Sign in">
            <div className="gx-dock-body"><AuthScreen onAuthed={handleAuthed} embedded /></div>
          </section>
        </main>
      </div>
    );
  }

  const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const navItems = ROLE_TABS[role];
  // A tab from another role (e.g. left over from a previous login) falls back to home.
  const view = navItems.some((n) => n.id === tab) ? tab : navItems[0].id;
  const roleMeta = ROLE_META[role];

  const freeNow = roomsWithStatus.filter(({ status }) => status.free && !status.closed).length;
  const pick = bestMatch && bestMatch.status.free ? bestMatch.room.name : "None free";
  const currentLabel = navItems.find((n) => n.id === view)?.label;
  const showOnMap = (room) => { setMapFocusId(room.id); setTab("map"); };
  const moreRooms = scoredRooms.slice(1 + alternatives.length);
  const initial = (currentUser.name || "?").trim().charAt(0).toUpperCase();

  return (
    <div className="gx-root">
      <div className="gx-scene">
        <CampusScene rooms={sceneRooms} label={`3D campus: ${freeNow} of ${roomsWithStatus.length} rooms free now${bestId ? `, best pick ${pick}` : ""}${booking ? `, your room ${booking.roomName}` : ""}.`} />
      </div>
      <header className="gx-nav">
        <a className="gx-word" href="/" aria-label="GhostSlot home"><GhostMark size={26} />GhostSlot</a>
        <nav className="gx-pill" aria-label="Sections">
          {navItems.map((n) => { const Icon = n.icon; return (
            <button key={n.id} type="button" className={view === n.id ? "on" : ""} aria-current={view === n.id ? "page" : undefined} onClick={() => setTab(n.id)}>
              <Icon size={15} aria-hidden="true" />{n.label}
            </button>
          ); })}
        </nav>
        <div className="gx-right">
          <span className="gx-user">
            <span className="gx-avatar" aria-hidden="true">{initial}</span>
            <b>{currentUser.name}</b>
            <button type="button" className="gx-iconbtn" onClick={() => handleLogout()} aria-label="Log out" title="Log out"><LogOut size={14} /></button>
          </span>
        </div>
      </header>

      <main className="gx-layout">
        <section className="gx-stage" aria-label="Campus right now">
          <div className="gx-copy">
            <p className="gx-kicker"><i aria-hidden="true" />{roleMeta.tagline}</p>
            {role === "faculty"
              ? <h1 className="gx-h1"><span>Your classes,</span><span className="l2">and the rooms between.</span></h1>
              : <h1 className="gx-h1"><span>Find a free room</span><span className="l2">before the bell.</span></h1>}
            <p className="gx-lede">Amber windows are rooms free right now, straight from the timetable. Drag the campus to look around.</p>
          </div>
          <dl className="gx-readout" aria-live="polite">
            <div><dt>Free now</dt><dd className="amber"><i className="dot free" aria-hidden="true" />{freeNow} of {roomsWithStatus.length}</dd></div>
            <div><dt>Best pick</dt><dd className={bestId ? "" : "mute"}>{pick}</dd></div>
            <div><dt>Your room</dt><dd className={booking ? "moon" : "mute"}>{booking ? <><i className="dot mine" aria-hidden="true" />{fmt(booking.secondsLeft)}</> : "None"}</dd></div>
            <div><dt>{clock.live ? "Live clock" : "Set to"}</dt><dd className="tnum">{day} {time}</dd></div>
          </dl>
        </section>

        <section className="gx-dock" aria-label={currentLabel}>
          <div className="gx-dock-head">
            <h2>{currentLabel}</h2>
            <TimeDayPicker {...pickerProps} />
          </div>
          <div className="gx-dock-body">
      {bookAsk && (
        <Sheet kicker="Book an empty room" title={bookAsk.room.name} sub={`Empty till ${toHHMM(bookAsk.status.freeUntilMin)} by the timetable. What's it for?`} onClose={() => setBookAsk(null)} label="What is this booking for?">
          <div>
            {(BOOKING_PURPOSES[role] || BOOKING_PURPOSES.student).map((p) => (
              <button key={p.id} type="button" className="opt-row" onClick={() => { const a = bookAsk; setBookAsk(null); handleBook(a.room, a.status, a.wanted, p.label); }}>
                <span><b>{p.label}</b><small>{p.hint}</small></span>
                <ArrowRight size={16} />
              </button>
            ))}
          </div>
          <p className="small faint" style={{ margin: "14px 0 0" }}>Only rooms with no class on the timetable can be booked. It frees itself when your time is up.</p>
        </Sheet>
      )}

      {booking && (
        <div className="bookbar">
          <div style={{ minWidth: 0 }}>
            <div className="kick ink2" style={{ display: "flex", alignItems: "center", gap: 8 }}><i className="dot mine" aria-hidden="true" />Your room</div>
            <div className="bookbar-name">{booking.roomName}</div>
            {booking.purpose && <div className="bookbar-purpose">{booking.purpose}</div>}
          </div>
          <div>
            <div className="bookbar-time" aria-label={`${Math.ceil(booking.secondsLeft / 60)} minutes left`}>{fmt(booking.secondsLeft)}</div>
            <div className="bookbar-actions">
              <button type="button" className="btn btn-xs btn-ghost" onClick={() => { setMapFocusId(booking.roomId); setTab("map"); }} aria-label="Directions to my room"><Navigation size={12} /> Go</button>
              <button type="button" className="btn btn-xs btn-light" onClick={endEarly}>I'm out</button>
            </div>
          </div>
        </div>
      )}

      {!online && (
        <div role="status" className="note" style={{ marginBottom: 18 }}>
          <WifiOff size={14} /> <span>You're offline. Rooms shown from the last update; booking and AI search come back when you reconnect.</span>
        </div>
      )}

      <ErrorBoundary resetKey={view}>
      <Suspense fallback={<ScreenLoading />}>
      <div key={view}>
      {view === "find" && (
        <div className="gx-stack gx-rise">
          <div>
            <div className="search">
              <Search size={18} aria-hidden="true" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") runQuery(query); }}
                placeholder="Ask for a room… quiet, near CSE, 90 min"
                aria-label="Describe the room you need"
                disabled={aiStatus === "loading"}
                maxLength={300}
              />
              <button type="button" onClick={() => runQuery(query)} disabled={aiStatus === "loading"} aria-label="Search">
                {aiStatus === "loading" ? <RefreshCw size={16} className="gs-spin" /> : <ArrowRight size={17} />}
              </button>
            </div>
            <div className="search-meta">
              <button type="button" className="search-try" onClick={runDemoQuery}>Try “{DEMO_QUERY}”</button>
              <span className="kick" title={aiConfigured ? "Your words are read by Gemini through the GhostSlot server" : "Read on this device by a built-in parser"}>
                {aiConfigured ? (aiStatus === "loading" ? "Thinking…" : aiStatus === "error" ? "Local parser (fallback)" : "Gemini") : "Local parser"}
              </span>
            </div>
            {understood.length > 0 && <div className="understood">Understood <b>{understood.join(" · ")}</b></div>}
            {aiStatus === "error" && aiError && (
              <div className="note note-err" style={{ marginTop: 10 }}><AlertTriangle size={14} /><span>Gemini request failed ({aiError}). Used the built-in parser instead.</span></div>
            )}
          </div>

          <div className="chips" role="group" aria-label="Quick filters">
            <label className={`chip-select${prefs.duration !== DEFAULT_PREFS.duration ? " on" : ""}`}>
              <span className="sr-only">How long</span>
              <select value={DURATION_PRESETS.includes(prefs.duration) ? prefs.duration : ""} onChange={(e) => setPrefs((p) => ({ ...p, duration: Number(e.target.value) }))}>
                {!DURATION_PRESETS.includes(prefs.duration) && <option value="">{prefs.duration} min</option>}
                {DURATION_PRESETS.map((d) => <option key={d} value={d}>{d} min</option>)}
              </select>
              <ChevronDown size={13} aria-hidden="true" />
            </label>
            <label className={`chip-select${prefs.location !== "Anywhere" ? " on" : ""}`}>
              <span className="sr-only">Where</span>
              <select value={prefs.location} onChange={(e) => setPrefs((p) => ({ ...p, location: e.target.value }))}>
                {LOCATIONS.map((loc) => <option key={loc} value={loc}>{loc === "Anywhere" ? "Anywhere" : `Near ${loc.replace(" Block", "").replace("Central ", "")}`}</option>)}
              </select>
              <ChevronDown size={13} aria-hidden="true" />
            </label>
            <button type="button" aria-pressed={matchMyFreeTime} className={`chip${matchMyFreeTime ? " on" : ""}`} onClick={() => setMatchMyFreeTime((q) => !q)}><CalendarClock size={13} />My free time</button>
            <button type="button" aria-pressed={prefs.vibe === "quiet"} className={`chip${prefs.vibe === "quiet" ? " on" : ""}`} onClick={() => setPrefs((p) => ({ ...p, vibe: p.vibe === "quiet" ? null : "quiet" }))}><VolumeX size={13} />Quiet</button>
            {[["plug", "Charging", Plug], ["wifi+", "Wi-Fi", Wifi]].map(([tag, label, Icon]) => (
              <button key={tag} type="button" aria-pressed={prefs.requirements.includes(tag)} className={`chip${prefs.requirements.includes(tag) ? " on" : ""}`} onClick={() => toggleRequirement(tag)}><Icon size={13} />{label}</button>
            ))}
            <button type="button" className="chip" onClick={() => setShowFilters(true)}><SlidersHorizontal size={13} />Sort &amp; filter{activeFilterCount > 0 && <span className="count">{activeFilterCount}</span>}</button>
          </div>

          {showFilters && (
            <FiltersPanel prefs={prefs} setPrefs={setPrefs} onClose={() => setShowFilters(false)} activeCount={activeFilterCount} />
          )}

          {matchMyFreeTime && myAvailableNow < (prefs.duration || 30) && (
            <div className="note"><CalendarClock size={14} /><span>You only have <b>{fmtMin(myAvailableNow)}</b> free right now on your timetable, short of your {prefs.duration || 30} min ask.</span></div>
          )}

          {aiStatus === "loading" ? <BestSkeleton /> : bestMatch ? (() => {
            const { room, status, score } = bestMatch;
            const mine = booking && booking.roomId === room.id;
            const canBookBest = room.bookable !== false && status.free && !mine;
            const lines = getRecommendationExplanation(room, status, prefs).slice(1);
            return (
              <section className="best" aria-label="Best match">
                <div className="best-top"><span className="kick amber">Best match</span><span className="score"><b>{score}</b>% match</span></div>
                <h3>{room.name}</h3>
                <Status meta={statusMeta(room, status, prefs, booking)} />
                {lines.length > 0 && <ul>{lines.map((line, i) => <li key={i}>{line}</li>)}</ul>}
                <div className="best-actions">
                  {canBookBest && (
                    <button type="button" className="btn btn-amber btn-lg btn-block" onClick={() => handleBook(room, status)} disabled={!!booking}>
                      {booking ? "End your current booking first" : <>Book {bookMinutes(prefs, status)} min <ArrowRight size={16} className="arrow" /></>}
                    </button>
                  )}
                  <button type="button" className={`btn btn-block ${canBookBest ? "btn-ghost" : "btn-amber btn-lg"}`} onClick={() => showOnMap(room)}>
                    <Navigation size={15} /> {you ? `Take me there · ${room.walk.replace(" walk", "")} from you` : "Show me the way"}
                  </button>
                </div>
              </section>
            );
          })() : (
            <section className="best" aria-label="No exact match">
              <div className="best-top"><span className="kick">No exact match</span></div>
              <h3 style={{ fontSize: 26 }}>Nothing fits everything right now.</h3>
              <p className="small muted" style={{ margin: "10px 0 0" }}>Closest options:</p>
              <div className="rows" style={{ marginTop: 8 }}>
                {closestOptions.map(({ room, status, score }) => (
                  <div key={room.id} className="row-static">
                    <div style={{ minWidth: 0 }}>
                      <div className="row-title">{room.name}</div>
                      <div className="row-sub"><Status meta={statusMeta(room, status, prefs, booking)} /><span className="faint">/</span>{room.walk}</div>
                    </div>
                    <span className="score"><b>{score}</b>%</span>
                  </div>
                ))}
              </div>
              <div className="wrap" style={{ marginTop: 14 }}>
                {prefs.location !== "Anywhere" && <button type="button" className="chip" onClick={() => setPrefs((p) => ({ ...p, location: "Anywhere" }))}>Expand location</button>}
                {prefs.vibe && <button type="button" className="chip" onClick={() => setPrefs((p) => ({ ...p, vibe: null }))}>Remove vibe filter</button>}
                {prefs.duration > 30 && <button type="button" className="chip" onClick={() => setPrefs((p) => ({ ...p, duration: Math.max(30, p.duration - 30) }))}><RefreshCw size={12} />Allow {Math.max(30, prefs.duration - 30)} min</button>}
                {matchMyFreeTime && <button type="button" className="chip" onClick={() => setMatchMyFreeTime(false)}>Ignore my free time</button>}
              </div>
            </section>
          )}

          <div className="gx-stack-sm">
            <div className="sec">Walking from</div>
            <WhereAmI places={places} location={you} onSet={setYou} onClear={() => setYou(null)} />
          </div>

          {alternatives.length > 0 && (
            <div className="gx-stack-sm">
              <div className="sec">Next best</div>
              <div className="rows">
                {alternatives.map(({ room, status, score }) => (
                  <RoomRow key={room.id} room={room} status={status} prefs={prefs} booking={booking} onBook={handleBook} hasActiveBooking={!!booking} score={score} onShowMap={showOnMap} />
                ))}
              </div>
            </div>
          )}

          {moreRooms.length > 0 && (
            <div className="gx-stack-sm">
              <div className="sec">More rooms</div>
              <div className="rows">
                {moreRooms.map(({ room, status, score }) => (
                  <RoomRow key={room.id} room={room} status={status} prefs={prefs} booking={booking} onBook={handleBook} hasActiveBooking={!!booking} score={score} onShowMap={showOnMap} />
                ))}
              </div>
            </div>
          )}

          <GhostSlotInfo />
        </div>
      )}

      {view === "map" && (
        <div className="gx-stack gx-rise">
          <WhereAmI compact places={places} location={you} onSet={setYou} onClear={() => setYou(null)} />
          <CampusMap
            rooms={roomsWithStatus}
            booking={booking}
            onBook={handleBook}
            onShowInFind={(room) => { setTab("find"); setPrefs((p) => ({ ...DEFAULT_PREFS, location: room.block, sortBy: p.sortBy })); }}
            you={you}
            onSetYou={setYou}
            places={places}
            focusId={mapFocusId}
            anchorsVersion={anchorsVersion}
          />
        </div>
      )}

      {view === "timetable" && (
        <div className="gx-stack gx-rise">
          <div className="seg" role="tablist" aria-label="Timetables">
            <button type="button" role="tab" aria-selected={ttSubTab === "mine"} onClick={() => setTtSubTab("mine")}>{role === "faculty" ? "My teaching" : "My timetable"}</button>
            <button type="button" role="tab" aria-selected={ttSubTab === "rooms"} onClick={() => setTtSubTab("rooms")}>Room timetables</button>
          </div>

          {ttSubTab === "mine" && (
            <>
              <p className="small muted" style={{ margin: 0 }}>{role === "faculty" ? "The classes you teach. GhostSlot warns you when an extra class would clash." : "Feed it your classes so it stops guessing when you're actually free."}</p>
              <CsvImport
                label={role === "faculty" ? "Bulk import your teaching timetable" : "Bulk import your timetable"}
                hint="CSV columns: day, start, end, subject. Times as HH:MM, 24-hour."
                onFile={importMyCSV}
                onTemplate={() => downloadTemplate("mine")}
                summary={myCsvSummary}
              />
              <div className="or">or add one by hand</div>
              <SlotForm day={day} onAdd={addMySlot} roomOptions={null} existingSlotsFor={() => mySlots} />
              <div className="gx-stack-sm">
                <div className="sec"><b>{day}</b> classes</div>
                <div className="rows">
                  {mySlots.filter((s) => s.day === day).sort((a, b) => toMin(a.start) - toMin(b.start)).map((s) => (
                    <div key={s.id} className="row-static">
                      <div style={{ minWidth: 0 }}><div className="row-title">{s.subject}</div><div className="mono">{s.start}–{s.end}</div></div>
                      <button type="button" className="icon-btn" onClick={() => removeMySlot(s.id)} aria-label={`Remove ${s.subject} ${s.start}`}><Trash2 size={15} /></button>
                    </div>
                  ))}
                </div>
                {mySlots.filter((s) => s.day === day).length === 0 && <p className="small faint" style={{ margin: 0 }}>No classes logged for {day}. Free bird.</p>}
              </div>
              <div className="gx-stack-sm">
                <div className="sec">Your free windows</div>
                <div className="windows">
                  {myFreeWindows.length ? myFreeWindows.map(([s, e], i) => <span key={i} className="window-pill">{toHHMM(s)}–{toHHMM(e)}</span>) : <span className="small faint">Booked solid. Rough day.</span>}
                </div>
              </div>
            </>
          )}

          {ttSubTab === "rooms" && (
            <>
              <p className="small muted" style={{ margin: 0 }}>Log what a room's booked for and GhostSlot figures out the rest.</p>
              <CsvImport
                label="Bulk import room timetables"
                hint="CSV columns: room, day, start, end, subject. Room = exact room ID or name, e.g. A2-104."
                onFile={importRoomCSV}
                onTemplate={() => downloadTemplate("rooms")}
                summary={roomCsvSummary}
              />
              <div className="or">or add one by hand</div>
              <SlotForm day={day} onAdd={addRoomSlot} roomOptions={TIMETABLE_ROOMS} existingSlotsFor={(roomId) => roomSlots[roomId] || []} />
              {TIMETABLE_ROOMS.map((r) => {
                const list = (roomSlots[r.id] || []).filter((s) => s.day === day).sort((a, b) => toMin(a.start) - toMin(b.start));
                return (
                  <div key={r.id} className="gx-stack-sm">
                    <div className="sec"><b>{r.name}</b> {day}</div>
                    {list.length > 0 ? (
                      <div className="rows">
                        {list.map((s) => (
                          <div key={s.id} className="row-static">
                            <div style={{ minWidth: 0 }}><div className="row-title" style={{ fontSize: 14 }}>{s.subject}</div><div className="mono">{s.start}–{s.end}</div></div>
                            <button type="button" className="icon-btn" onClick={() => removeRoomSlot(r.id, s.id)} aria-label={`Remove ${s.subject} ${s.start} from ${r.name}`}><Trash2 size={14} /></button>
                          </div>
                        ))}
                      </div>
                    ) : <p className="small faint" style={{ margin: 0 }}>Nothing booked. Open all {day}.</p>}
                  </div>
                );
              })}
            </>
          )}
        </div>
      )}

      {view === "classes" && (
        <FacultyHome user={currentUser} day={day} time={time} mySlots={mySlots} rooms={roomsWithStatus} booking={booking}
          onBook={(room, duration, subject) => { const st = roomsWithStatus.find((x) => x.room.id === room.id)?.status; if (st?.free) handleBook(room, st, duration, subject); }}
          onOpenTimetable={() => { setTab("timetable"); setTtSubTab("mine"); }} />
      )}

      {view === "profile" && (
        <div className="gx-stack gx-rise">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
            <div style={{ minWidth: 0 }}>
              <div className="kick">{ROLE_META[currentUser.role]?.label || "Student"}{currentUser.isDemo ? " · demo account" : ""}</div>
              <h3 className="big-name" style={{ marginTop: 8 }}>{currentUser.name}</h3>
              <div className="mono small muted" style={{ marginTop: 8 }}>{currentUser.roll}{currentUser.department ? ` · ${currentUser.department}` : ""}</div>
              <p className="small faint" style={{ margin: "6px 0 0" }}>{ROLE_META[currentUser.role]?.can}</p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleLogout()}><LogOut size={13} /> Log out</button>
          </div>
          {role === "faculty" && (
            <div className="stats">
              {[[currentUser.department || "—", "department"], [mySlots.length, "classes a week on your timetable"], [extraBooked, "extra classes booked this session"]].map(([v, l]) => (
                <div key={l}><b>{v}</b><span>{l}</span></div>
              ))}
            </div>
          )}
          {isStudent && (
            <div className="stats">
              <div><b>{mySlots.length}</b><span>classes a week on your timetable</span></div>
              <div><b>{myFreeWindows.length}</b><span>free windows on {day}</span></div>
            </div>
          )}

          {/* Security & privacy: what we hold about you, and the controls */}
          <div className="gx-stack-sm">
            <div className="sec">Security &amp; privacy</div>
            <div className="rows">
              <div className="row-static" style={{ alignItems: "flex-start" }}>
                <div style={{ minWidth: 0 }}>
                  <div className="row-title" style={{ display: "flex", alignItems: "center", gap: 8 }}><ShieldCheck size={15} /> {currentUser.isMinor ? "Guardian approved" : "18+ verified"}</div>
                  {currentUser.isMinor && currentUser.guardian && <div className="small muted" style={{ marginTop: 4 }}>by {currentUser.guardian.relation.toLowerCase()} {currentUser.guardian.name}{currentUser.guardian.consentAt ? ` · ${new Date(currentUser.guardian.consentAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" })}` : ""}. They can withdraw it from their link.</div>}
                  {!currentUser.isMinor && <div className="small muted" style={{ marginTop: 4 }}>at signup{currentUser.ageCheckedAt ? ` · ${new Date(currentUser.ageCheckedAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" })}` : ""}. Birth date not stored.</div>}
                </div>
              </div>
              <div className="row-static" style={{ alignItems: "flex-start" }}>
                <div style={{ minWidth: 0 }}>
                  <div className="row-title" style={{ display: "flex", alignItems: "center", gap: 8 }}><MonitorSmartphone size={15} /> {currentUser.activeSessions || 1} active session{(currentUser.activeSessions || 1) === 1 ? "" : "s"}</div>
                  <div className="small muted" style={{ marginTop: 4 }}>Secure httpOnly cookie, ends after 7 days.</div>
                </div>
              </div>
            </div>
            <div className="wrap" style={{ gap: 8, marginTop: 4 }}>
              {!currentUser.isDemo && <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleLogout(true)}><LogOut size={13} /> Sign out everywhere</button>}
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowPrivacy(true)}><Info size={13} /> Privacy notice</button>
              <a className="btn btn-ghost btn-sm" href="/terms" target="_blank" rel="noopener"><Info size={13} /> Terms</a>
              {!currentUser.isDemo && <button type="button" className="btn btn-danger-ghost btn-sm" aria-expanded={deleteOpen} onClick={() => { setDeleteOpen((o) => !o); setDeleteErr(""); }}><Trash2 size={13} /> Delete my account</button>}
            </div>
            {currentUser.isDemo && <p className="small muted" style={{ margin: 0 }}>This is a shared judges' demo account, so <i>Sign out everywhere</i> and <i>Delete my account</i> are switched off. Sign up to try them.</p>}
            {deleteOpen && !currentUser.isDemo && (
              <div className="note note-err" style={{ flexDirection: "column", alignItems: "stretch", gap: 10 }}>
                <span>This permanently deletes your account and signs you out on every device. Enter your password to confirm.</span>
                <input className="input input-sm" type="password" autoComplete="current-password" value={deletePw} onChange={(e) => setDeletePw(e.target.value)} placeholder="Password" aria-label="Password" maxLength={128} />
                {deleteErr && <div role="alert" className="err-text">{deleteErr}</div>}
                <button type="button" className="btn btn-danger btn-sm" onClick={deleteAccount} disabled={!deletePw}>Delete permanently</button>
              </div>
            )}
          </div>
        </div>
      )}

      </div>
      </Suspense>
      </ErrorBoundary>

          </div>
        </section>
      </main>

      {toast && (
        <div className="gx-toast" role="status">
          <i aria-hidden="true" />
          <span>{toast}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Dismiss"><X size={14} /></button>
        </div>
      )}

      <Suspense fallback={null}><CampusAI buildContext={buildCampusContext} onViewSpace={handleViewSpaceFromAI} /></Suspense>
      {showPrivacy && <PrivacyNotice onClose={() => setShowPrivacy(false)} />}
    </div>
  );
}
