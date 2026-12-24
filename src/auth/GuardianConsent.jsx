// Parent / guardian consent page for under-18 students (DPDP Act 2023 s.9,
// DPDP Rules 2025 r.10). Opened from the link the student sends:
//   /guardian#<code>
// The code sits after "#", so it never reaches server logs or other sites.
import React, { useEffect, useMemo, useState } from "react";
import { ShieldCheck, CheckCircle2, Loader2, AlertTriangle, Trash2 } from "lucide-react";
import { api } from "../api";
import { GhostMark } from "../brand/BrandMark";
import { LinesSkeleton } from "../ui/Skeleton";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const fmt = (ts) => new Date(ts).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

const STORED = [
  "Your child's name and student roll number",
  "Their password, stored only as a scrambled hash (nobody can read it)",
  "Your name, whether you're a parent or legal guardian, and when you approved",
  "Not stored: anyone's date of birth, location, contacts or photos",
];
const USED_FOR = [
  "Finding free classrooms and study spaces, and booking them",
  "Viewing the campus energy and water dashboards",
  "AI search and CampusAI chat: their questions go to Google's Gemini API for an answer and aren't saved",
  "No ads, no tracking or behavioural scores for under-18s, no selling or sharing of data",
];

export default function GuardianConsent() {
  const code = useMemo(() => decodeURIComponent(window.location.hash.replace(/^#/, "")), []);
  const [info, setInfo] = useState(null);
  const [loadErr, setLoadErr] = useState("");
  const [gName, setGName] = useState("");
  const [relation, setRelation] = useState("");
  const [d, setD] = useState(""); const [m, setM] = useState(""); const [y, setY] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(null); // "approved" | "withdrawn"
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const thisYear = new Date().getFullYear();
  const years = useMemo(() => Array.from({ length: 93 }, (_, i) => thisYear - 18 - i), [thisYear]);

  useEffect(() => {
    if (!code) { setLoadErr("This consent link is incomplete. Ask your child to send it again."); return; }
    api("/auth/guardian/lookup", { method: "POST", body: { code } }).then(setInfo).catch((e) => setLoadErr(e.message));
  }, [code]);

  async function approve() {
    if (busy) return;
    setErr("");
    if (!gName.trim() || !relation || !d || !m || !y) { setErr("Fill in your name, relation and date of birth."); return; }
    if (!consent) { setErr("Tick the consent box to approve."); return; }
    setBusy(true);
    try {
      const dob = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      await api("/auth/guardian/approve", { method: "POST", body: { code, guardianName: gName.trim(), relation, dob, consent: true } });
      setDone("approved");
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  }
  async function withdraw() {
    if (busy) return;
    setErr(""); setBusy(true);
    try { await api("/auth/guardian/withdraw", { method: "POST", body: { code, confirm: true } }); setDone("withdrawn"); }
    catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  }

  const child = info?.child;
  return (
    <div className="guardian">
      <main>
        <a href="/" className="gx-word" style={{ alignSelf: "flex-start" }} aria-label="GhostSlot home"><GhostMark size={26} />GhostSlot</a>
        <div>
          <div className="kick">DPDP Act 2023 · section 9</div>
          <h1>Parent or guardian <span>consent.</span></h1>
        </div>

        {loadErr && <Box tone="red"><AlertTriangle size={15} /> <span>{loadErr}</span></Box>}
        {!loadErr && !info && <Card><LinesSkeleton label="Loading" widths={["92%", "100%", "64%", "78%", "46%"]} /></Card>}

        {done === "approved" && (
          <Box tone="ok"><CheckCircle2 size={16} /> <span>Approved. <b>{child?.name}</b> can now log in. Keep this link: you can come back to it any time to withdraw consent and delete their account.</span></Box>
        )}
        {done === "withdrawn" && <Box tone="ok"><CheckCircle2 size={16} /> <span>Done. The account and everything stored with it has been deleted.</span></Box>}

        {info && !done && (
          <>
            <Card>
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: "var(--ink-2)" }}>
                <b style={{ color: "var(--ink)" }}>{child.name}</b> (roll number <span className="mono" style={{ color: "var(--ink)" }}>{child.roll}</span>) wants to use
                <b style={{ color: "var(--ink)" }}> GhostSlot</b>, a student-built campus app at Chandigarh University. Because they're under 18, India's Digital Personal Data Protection Act, 2023 needs your consent first.
              </p>
              {info.status === "pending" && <p className="small faint" style={{ margin: "10px 0 0" }}>This request expires on {fmt(info.expiresAt)} IST.</p>}
              {info.status === "approved" && <p className="small" style={{ margin: "10px 0 0", color: "var(--ink)" }}>You approved this on {fmt(info.consentAt)} IST.</p>}
            </Card>

            <Card>
              <List title="What GhostSlot stores" items={STORED} />
              <div style={{ height: 18 }} />
              <List title="What it's used for" items={USED_FOR} />
              <p className="small muted" style={{ margin: "16px 0 0" }}>
                You can withdraw consent at any time from this page. That deletes the account immediately. Your child can also delete it themselves. Read the full <a className="linklike" href="/privacy" target="_blank" rel="noopener">privacy notice</a> and <a className="linklike" href="/terms" target="_blank" rel="noopener">terms</a>.
              </p>
            </Card>

            {info.status === "pending" && (
              <Card>
                <div className="sec" style={{ marginBottom: 14 }}><b>Approve</b></div>
                <div className="gx-stack-sm" style={{ gap: 10 }}>
                  <input className="input" aria-label="Your full name" value={gName} onChange={(e) => setGName(e.target.value)} placeholder="Your full name" maxLength={60} />
                  <select className="select" aria-label="Relation" value={relation} onChange={(e) => setRelation(e.target.value)}>
                    <option value="">I am their…</option>
                    <option value="Parent">Parent</option>
                    <option value="Legal guardian">Legal guardian</option>
                  </select>
                  <div style={{ display: "grid", gap: 8 }}>
                    <div className="small muted">Your date of birth (to confirm you're an adult; checked once, not saved)</div>
                    <div className="dob">
                      <select className="select" aria-label="Day" value={d} onChange={(e) => setD(e.target.value)}><option value="">Day</option>{Array.from({ length: 31 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}</select>
                      <select className="select" aria-label="Month" value={m} onChange={(e) => setM(e.target.value)}><option value="">Month</option>{MONTHS.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}</select>
                      <select className="select" aria-label="Year" value={y} onChange={(e) => setY(e.target.value)}><option value="">Year</option>{years.map((n) => <option key={n} value={n}>{n}</option>)}</select>
                    </div>
                  </div>
                  <label className="check">
                    <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                    <span>I'm {child.name}'s parent or legal guardian, and I consent to GhostSlot processing their data as described above.</span>
                  </label>
                  {err && <Box tone="red">{err}</Box>}
                  <button type="button" onClick={approve} disabled={busy} className="btn btn-light btn-block">{busy ? <Loader2 size={15} className="gs-spin" /> : <ShieldCheck size={15} />} Approve account</button>
                  <button type="button" onClick={withdraw} disabled={busy} className="btn btn-ghost btn-block">Decline and delete this request</button>
                </div>
              </Card>
            )}

            {info.status === "approved" && (
              <Card>
                <div className="sec" style={{ marginBottom: 12 }}><b>Withdraw consent</b></div>
                <p className="small muted" style={{ margin: "0 0 12px" }}>This deletes {child.name}'s GhostSlot account and signs them out everywhere. It can't be undone.</p>
                {err && <div style={{ marginBottom: 10 }}><Box tone="red">{err}</Box></div>}
                {!confirmWithdraw
                  ? <button type="button" onClick={() => setConfirmWithdraw(true)} className="btn btn-danger-ghost"><Trash2 size={14} /> Withdraw consent</button>
                  : <button type="button" onClick={withdraw} disabled={busy} className="btn btn-danger">{busy ? <Loader2 size={14} className="gs-spin" /> : <Trash2 size={14} />} Yes, delete the account</button>}
              </Card>
            )}
          </>
        )}
        <div className="g-foot">No trackers · no ads · fonts served by GhostSlot</div>
      </main>
    </div>
  );
}

function Card({ children }) {
  return <section className="g-card">{children}</section>;
}
function List({ title, items }) {
  return (
    <div>
      <div className="sec">{title}</div>
      <ul className="g-list">{items.map((t) => <li key={t}>{t}</li>)}</ul>
    </div>
  );
}
function Box({ tone, children }) {
  return <div role={tone === "red" ? "alert" : "status"} className={`note${tone === "red" ? " note-err" : ""}`} style={tone === "red" ? undefined : { color: "var(--ink)" }}>{children}</div>;
}
