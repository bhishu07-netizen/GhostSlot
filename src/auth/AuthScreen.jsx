import React, { useEffect, useMemo, useState } from "react";
import {
  User as UserIcon, Contact2, Lock, Eye, EyeOff, ShieldCheck, CalendarDays, ServerCog,
  EyeOff as NoEye, Scale, CheckCircle2, Check, ArrowLeft, ArrowRight, LockKeyhole, Loader2, Building2, Copy, Send,
} from "lucide-react";
import { ROLE_META, ROLE_ORDER } from "./roles";
import { api } from "../api";
import { GhostMark } from "../brand/BrandMark";
import PrivacyNotice from "./PrivacyNotice";

// Same rules the server enforces (server/security.js) — checked here only
// to give instant feedback; the server is the authority.
const ROLL_RE = /^[A-Za-z0-9]{6,15}$/;
const NAME_RE = /^[\p{L}][\p{L} .'-]{1,59}$/u;
const COMMON = ["password", "password1", "password123", "12345678", "123456789", "qwerty123", "iloveyou", "11111111", "abcd1234", "admin123", "test1234", "ghostslot", "chandigarh"];

function pwChecks(pw, roll, name) {
  const lower = pw.toLowerCase();
  const first = (name || "").trim().toLowerCase().split(" ")[0];
  return [
    { ok: pw.length >= 8, label: "8+ characters" },
    { ok: pw.length > 0 && !COMMON.includes(lower), label: "Not a common password" },
    { ok: pw.length > 0 && !(roll && lower.includes(roll.toLowerCase())) && !(first.length >= 3 && lower.includes(first)), label: "No name or ID inside" },
    { ok: /[a-z]/i.test(pw) && /[^a-z]/i.test(pw), label: "Mix letters with numbers or symbols" },
  ];
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function Field({ icon: Icon, children }) {
  return (
    <div className="field">
      <Icon size={16} aria-hidden="true" />
      {children}
    </div>
  );
}

function ErrorBox({ children }) {
  if (!children) return null;
  return <div role="alert" className="note note-err">{children}</div>;
}

function Stepper({ step }) {
  const steps = ["You", "Age check", "Secure"];
  return (
    <div className="steps" aria-label={`Step ${step} of 3`}>
      {steps.map((s, i) => {
        const n = i + 1;
        return <div key={s} className={`step${n < step ? " done" : n === step ? " on" : ""}`}>{String(n).padStart(2, "0")} {s}</div>;
      })}
    </div>
  );
}

function RolePicker({ role, setRole }) {
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div role="radiogroup" aria-label="Account type" className="seg">
        {ROLE_ORDER.map((id) => {
          const m = ROLE_META[id]; const Icon = m.icon; const on = role === id;
          return (
            <button key={id} type="button" role="radio" aria-checked={on} onClick={() => setRole(id)}>
              <Icon size={15} aria-hidden="true" />{m.label}
            </button>
          );
        })}
      </div>
      <div className="small faint" style={{ textAlign: "center" }}>{ROLE_META[role].can}</div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// The age gate. Neutral: it never says what the cut-off is before you
// answer, and nothing is pre-selected. The server decides.
// ─────────────────────────────────────────────────────────────────────────────
function AgeGate({ role, onVerified, onBlocked, onBack }) {
  const [d, setD] = useState("");
  const [m, setM] = useState("");
  const [y, setY] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [verified, setVerified] = useState(false);
  const [minor, setMinor] = useState(false);
  const thisYear = new Date().getFullYear();
  const years = useMemo(() => Array.from({ length: 101 }, (_, i) => thisYear - i), [thisYear]);

  async function verify() {
    if (busy) return;
    setError("");
    if (!d || !m || !y) { setError("Pick your day, month and year of birth."); return; }
    const dob = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    setBusy(true);
    try {
      const res = await api("/auth/age-check", { method: "POST", body: { dob, role } });
      setVerified(true);
      setMinor(!!res.minor);
      setTimeout(() => onVerified(res.ageToken, !!res.minor), res.minor ? 1600 : 650);
    } catch (e) {
      if (e.code === "under_age" || e.code === "age_gate_locked") onBlocked(e.data?.until);
      else setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const promises = [
    { icon: ServerCog, t: "Checked on our server", s: "not just in your browser" },
    { icon: NoEye, t: "Birth date never saved", s: "used once, then discarded" },
    { icon: Scale, t: "DPDP Act 2023", s: "India's data-protection law" },
  ];

  return (
    <div className="gx-stack-sm" style={{ gap: 16 }}>
      <div className="verify-head">
        <div className={`verify-ic${verified ? " ok" : ""}`}>{verified ? <CheckCircle2 size={22} /> : <ShieldCheck size={22} />}</div>
        <div>
          <b>{verified ? (minor ? "Parent or guardian approval needed" : "Age verified") : "Quick age check"}</b>
          <span>{verified ? (minor ? "You're under 18, so a parent or guardian has to approve your account. You'll get a link to send them." : "You're good to go. Your birth date has already been discarded.") : "Your date of birth confirms you can make an account."}</span>
        </div>
      </div>

      {!verified && (
        <div style={{ display: "grid", gap: 8 }}>
          <div className="kick" style={{ display: "flex", alignItems: "center", gap: 6 }}><CalendarDays size={12} /> Date of birth</div>
          <div className="dob">
            <select className="select" aria-label="Day of birth" value={d} onChange={(e) => setD(e.target.value)}>
              <option value="">Day</option>
              {Array.from({ length: 31 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
            <select className="select" aria-label="Month of birth" value={m} onChange={(e) => setM(e.target.value)}>
              <option value="">Month</option>
              {MONTHS.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
            </select>
            <select className="select" aria-label="Year of birth" value={y} onChange={(e) => setY(e.target.value)}>
              <option value="">Year</option>
              {years.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
        </div>
      )}

      <div className="promises">
        {promises.map(({ icon: Icon, t, s }) => (
          <div key={t}><Icon size={14} aria-hidden="true" /><b>{t}</b><span>{s}</span></div>
        ))}
      </div>

      <ErrorBox>{error}</ErrorBox>

      {!verified && (
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" onClick={onBack} className="btn btn-ghost btn-icon" aria-label="Back"><ArrowLeft size={16} /></button>
          <button type="button" onClick={verify} disabled={busy} className="btn btn-light" style={{ flex: 1 }}>
            {busy ? <Loader2 size={15} className="gs-spin" /> : <ShieldCheck size={15} />} Verify age
          </button>
        </div>
      )}
    </div>
  );
}

// After an under-18 student signs up: the link to send a parent/guardian.
function GuardianPending({ pending, onDone }) {
  const [copied, setCopied] = useState(false);
  const until = new Date(pending.expiresAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const msg = `Hi! I'm signing up for GhostSlot, the CU campus app. I'm under 18, so it needs your approval. Please open this link: ${pending.link}`;
  async function copy() {
    try { await navigator.clipboard.writeText(pending.link); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* clipboard blocked */ }
  }
  async function share() {
    if (navigator.share) { try { await navigator.share({ title: "GhostSlot parent approval", text: msg }); } catch { /* cancelled */ } }
    else copy();
  }
  return (
    <div className="gx-stack-sm" style={{ gap: 14 }}>
      <div>
        <div className="kick">Almost there</div>
        <h3 className="auth-title" style={{ fontSize: 24 }}>Ask a parent <span>or guardian.</span></h3>
        <p className="auth-lede">Send them this link. They'll see what GhostSlot stores, confirm they're your parent or guardian, and approve. Then log in with your roll number and password.</p>
      </div>
      <div className="linkbox">{pending.link}</div>
      <div style={{ display: "flex", gap: 8 }}>
        <button type="button" onClick={share} className="btn btn-amber" style={{ flex: 1 }}><Send size={14} /> Send to parent</button>
        <button type="button" onClick={copy} className="btn btn-ghost" style={{ flex: 1 }}>{copied ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy link</>}</button>
      </div>
      <p className="small faint" style={{ margin: 0 }}>The link works until {until} IST. If nobody approves by then, your sign-up is deleted. Keep this link private: it's only for your parent or guardian.</p>
      <button type="button" onClick={onDone} className="btn btn-ghost"><ArrowLeft size={15} /> Back to login</button>
    </div>
  );
}

function AgeBlocked({ until, onDone }) {
  const when = until ? new Date(until).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" }) : null;
  return (
    <div className="gx-stack-sm" style={{ gap: 14 }}>
      <div className="verify-head">
        <div className="verify-ic"><LockKeyhole size={22} /></div>
        <div><b>We can't create an account for you yet</b></div>
      </div>
      <p className="auth-lede" style={{ margin: 0 }}>
        Faculty accounts are for people aged <b style={{ color: "var(--ink)" }}>18 and over</b>. If you're an under-18 <b style={{ color: "var(--ink)" }}>student</b>, sign up as a Student: a parent or guardian approves your account, as India's Digital Personal Data Protection Act, 2023 requires.
      </p>
      <span className="badge" style={{ alignSelf: "flex-start" }}><CheckCircle2 size={12} /> Nothing you entered was saved</span>
      {when && <p className="small faint" style={{ margin: 0 }}>Sign-up is paused on this device until {when}.</p>}
      <button type="button" onClick={onDone} className="btn btn-ghost"><ArrowLeft size={15} /> Back to login</button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Public description of GhostSlot under the login box. It is the same text
// as the loading screen in index.html, so search engines and people see the
// same thing before and after the app starts.
const ABOUT_STEPS = [
  ["Say what you need", "Type it the way you'd say it, like \"quiet place near CSE for 90 minutes with charging\", or tap the filters."],
  ["See the closest free match", "Free spaces are ranked by fit and by walking time from where you are. Set your spot by GPS, by picking a block, or by tapping the map."],
  ["Lock it in", "Book the room in one tap. A timer runs at the top, and the room frees itself when your time is up."],
];
const ABOUT_ROLES = [
  ["Students", "find an empty classroom, lab or library pod between classes, and book it"],
  ["Faculty", "see their classes and find an empty room for an extra lecture"],
];
function AboutGhostSlot() {
  return (
    <section aria-labelledby="about-gs" className="about">
      <div>
        <h2 id="about-gs">What is GhostSlot?</h2>
        <p>GhostSlot is a free campus app that shows which classrooms, labs and library pods are empty right now, going by the timetable, and books one for you. It runs in any phone or laptop browser.</p>
      </div>
      <div>
        <h2>How it works</h2>
        <ol>
          {ABOUT_STEPS.map(([t, d]) => <li key={t}><b>{t}.</b> {d}</li>)}
        </ol>
      </div>
      <div>
        <h2>Who it's for</h2>
        <ul>
          {ABOUT_ROLES.map(([t, d]) => <li key={t}><b>{t}</b> {d}.</li>)}
        </ul>
      </div>
      <div>
        <h2>Where the data comes from</h2>
        <p>Only the room timetables and GhostSlot bookings. A room is shown as empty when no class is timetabled in it and nobody has booked it. No cameras, no sensors, no tracking.</p>
      </div>
      <p className="small faint">Made by Bhishu, Team COGNIX, at Chandigarh University.</p>
    </section>
  );
}

export default function AuthScreen({ onAuthed, embedded = false }) {
  const [mode, setMode] = useState("login");
  const [role, setRoleState] = useState("student");
  const [department, setDepartment] = useState("");
  const meta = ROLE_META[role];
  const setRole = (r) => { setRoleState(r); setDepartment(""); setError(""); if (mode === "signup") setStep(1); };
  const [step, setStep] = useState(1);
  const [showPass, setShowPass] = useState(false);
  const [roll, setRoll] = useState("");
  const [name, setName] = useState("");
  const [pass, setPass] = useState("");
  const [pass2, setPass2] = useState("");
  const [consent, setConsent] = useState(false);
  const [ageToken, setAgeToken] = useState(null);
  const [isMinor, setIsMinor] = useState(false);
  const [pending, setPending] = useState(null); // { link, expiresAt } after an under-18 sign-up
  const [blockedUntil, setBlockedUntil] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [config, setConfig] = useState(null);
  const [showPrivacy, setShowPrivacy] = useState(false);

  useEffect(() => {
    api("/auth/config").then((c) => {
      setConfig(c);
      if (c?.ageGate?.locked) setBlockedUntil(c.ageGate.until);
    }).catch((e) => setError(e.message));
  }, []);

  function switchMode(next) {
    setMode(next); setError(""); setStep(1); setPass(""); setPass2("");
  }

  async function login() {
    if (busy) return;
    setError("");
    if (!roll.trim() || !pass) { setError(`Enter your ${meta.idLabel} and password.`); return; }
    setBusy(true);
    try {
      const { user } = await api("/auth/login", { method: "POST", body: { role, roll: roll.trim(), password: pass } });
      onAuthed(user, "login");
    } catch (e) {
      setError(e.message);
    } finally { setBusy(false); }
  }

  // One-tap student demo for first-time visitors and judges.
  async function tryDemo() {
    const d = config?.demos?.student || config?.demo;
    if (busy || !d) return;
    setError(""); setBusy(true);
    try {
      const { user } = await api("/auth/login", { method: "POST", body: { role: "student", roll: d.roll, password: d.password } });
      onAuthed(user, "login");
    } catch (e) {
      setError(e.message);
    } finally { setBusy(false); }
  }

  function nextFromDetails() {
    setError("");
    if (!NAME_RE.test(name.trim())) { setError("You do have a name, right? Letters only, 2–60 characters."); return; }
    if (!ROLL_RE.test(roll.trim())) { setError(`That ${meta.idLabel} looks made up. 6–15 letters/numbers, like ${meta.idExample}.`); return; }
    if (meta.departments && !meta.departments.includes(department)) { setError(`Pick your ${meta.deptLabel.toLowerCase()}.`); return; }
    setStep(2);
  }

  const checks = pwChecks(pass, roll.trim(), name);
  const strong = checks.every((c) => c.ok);

  async function createAccount() {
    if (busy) return;
    setError("");
    if (!strong) { setError("Your password needs every tick below."); return; }
    if (pass !== pass2) { setError("Passwords don't match. Focus."); return; }
    if (!consent) { setError("Please read and accept the privacy notice and terms."); return; }
    setBusy(true);
    try {
      const res = await api("/auth/signup", { method: "POST", body: { role, department: meta.departments ? department : undefined, name: name.trim(), roll: roll.trim(), password: pass, consent: true, ageToken } });
      if (res.pending) { setPending({ link: window.location.origin + res.guardianPath, expiresAt: res.expiresAt }); return; }
      onAuthed(res.user, "signup");
    } catch (e) {
      if (e.code === "age_check_required") { setAgeToken(null); setStep(2); }
      if (e.code === "age_gate_locked") { setBlockedUntil(Date.now()); }
      if (["roll_taken", "invalid_roll", "invalid_name", "invalid_department", "invalid_role"].includes(e.code)) setStep(1);
      setError(e.message);
    } finally { setBusy(false); }
  }

  const blocked = mode === "signup" && blockedUntil;

  const demoCred = config?.demos?.[role] || (role === "student" && config?.demo) ? (config.demos?.[role] || config.demo) : null;

  const body = (
    <div className="auth">
      <div>
        {!embedded && <div style={{ display: "flex", alignItems: "center", gap: 10, font: "600 18px/1 var(--display)", letterSpacing: "-0.035em", marginBottom: 18 }}><GhostMark size={26} />GhostSlot</div>}
        <div className="kick">{mode === "signup" ? "Create your account" : "Sign in"}</div>
        <h2 className="auth-title">Find a free room <span>in seconds.</span></h2>
        <p className="auth-lede">For CU students and faculty. Random uncles still need not apply.</p>
      </div>

      {config?.demo && (
        <div className="demo-cta">
          <button type="button" onClick={tryDemo} disabled={busy} className="btn btn-amber btn-lg btn-block" style={{ cursor: busy ? "wait" : "pointer" }}>
            {busy ? <Loader2 size={16} className="gs-spin" /> : null} Try the demo, no signup <ArrowRight size={16} className="arrow" />
          </button>
          <div className="cap">Opens the student demo. Nothing to fill in.</div>
        </div>
      )}

      <div className="or">{config?.demo ? "or use your account" : "your account"}</div>

      <div role="tablist" aria-label="Login or sign up" className="seg">
        {[["login", "Login"], ["signup", "Sign up"]].map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={mode === id} onClick={() => switchMode(id)}>{label}</button>
        ))}
      </div>

      {!(mode === "signup" && (blocked || pending)) && !(mode === "signup" && step > 1) && <RolePicker role={role} setRole={setRole} />}

      {mode === "login" && (
        <div className="gx-stack-sm" style={{ gap: 10 }}>
          <Field icon={Contact2}><input className="input" aria-label={meta.idLabel} autoComplete="username" value={roll} onChange={(e) => setRoll(e.target.value)} placeholder={`${meta.idLabel[0].toUpperCase()}${meta.idLabel.slice(1)} (e.g. ${meta.idExample})`} maxLength={15} /></Field>
          <Field icon={Lock}>
            <input className="input has-btn" aria-label="Password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} onKeyDown={(e) => e.key === "Enter" && login()} type={showPass ? "text" : "password"} placeholder="Password" maxLength={128} />
            <button type="button" className="field-btn" onClick={() => setShowPass((v) => !v)} aria-label={showPass ? "Hide password" : "Show password"}>{showPass ? <EyeOff size={16} /> : <Eye size={16} />}</button>
          </Field>
          <ErrorBox>{error}</ErrorBox>
          <button type="button" onClick={login} disabled={busy} className="btn btn-light btn-block" style={{ marginTop: 2 }}>{busy ? <Loader2 size={15} className="gs-spin" /> : null} Log in</button>
          {demoCred && (
            <div className="cred">
              <span>{meta.label.toLowerCase()} demo <span aria-hidden="true">→</span> <b>{demoCred.roll}</b> · <b>{demoCred.password}</b></span>
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => { setRoll(demoCred.roll); setPass(demoCred.password); }}>Fill {meta.label.toLowerCase()} demo</button>
            </div>
          )}
        </div>
      )}

      {mode === "signup" && blocked && <AgeBlocked until={blockedUntil} onDone={() => switchMode("login")} />}

      {mode === "signup" && !blocked && pending && <GuardianPending pending={pending} onDone={() => { setPending(null); switchMode("login"); }} />}

      {mode === "signup" && !blocked && !pending && (
        <div className="gx-stack-sm" style={{ gap: 16 }}>
          <Stepper step={step} />
          {step === 1 && (
            <div className="gx-stack-sm" style={{ gap: 10 }}>
              <Field icon={UserIcon}><input className="input" aria-label="Full name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" maxLength={60} /></Field>
              <Field icon={Contact2}><input className="input" aria-label={meta.idLabel} autoComplete="username" value={roll} onChange={(e) => setRoll(e.target.value)} onKeyDown={(e) => e.key === "Enter" && nextFromDetails()} placeholder={`${meta.idLabel[0].toUpperCase()}${meta.idLabel.slice(1)} (e.g. ${meta.idExample})`} maxLength={15} /></Field>
              {meta.departments && (
                <Field icon={Building2}>
                  <select className="select" aria-label={meta.deptLabel} value={department} onChange={(e) => setDepartment(e.target.value)}>
                    <option value="">{meta.deptLabel}</option>
                    {meta.departments.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </Field>
              )}
              <ErrorBox>{error}</ErrorBox>
              <button type="button" onClick={nextFromDetails} className="btn btn-light btn-block" style={{ marginTop: 2 }}>Continue <ArrowRight size={15} className="arrow" /></button>
            </div>
          )}
          {step === 2 && (
            <AgeGate
              role={role}
              onVerified={(tok, minor) => { setAgeToken(tok); setIsMinor(minor); setError(""); setStep(3); }}
              onBlocked={(until) => setBlockedUntil(until || Date.now() + 24 * 3600 * 1000)}
              onBack={() => setStep(1)}
            />
          )}
          {step === 2 && error && <ErrorBox>{error}</ErrorBox>}
          {step === 3 && (
            <div className="gx-stack-sm" style={{ gap: 10 }}>
              {isMinor ? (
                <div className="note"><ShieldCheck size={14} /><span><b>Under 18:</b> set your password now. Your account starts working once a parent or guardian approves it (you'll get the link next). Birth date discarded.</span></div>
              ) : (
                <span className="badge" style={{ alignSelf: "flex-start" }}><ShieldCheck size={12} /> Age verified · birth date discarded</span>
              )}
              <Field icon={Lock}>
                <input className="input has-btn" aria-label="Create a password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} type={showPass ? "text" : "password"} placeholder="Create a password" maxLength={128} />
                <button type="button" className="field-btn" onClick={() => setShowPass((v) => !v)} aria-label={showPass ? "Hide password" : "Show password"}>{showPass ? <EyeOff size={16} /> : <Eye size={16} />}</button>
              </Field>
              <Field icon={Lock}><input className="input" aria-label="Confirm password" autoComplete="new-password" value={pass2} onChange={(e) => setPass2(e.target.value)} type={showPass ? "text" : "password"} placeholder="Confirm password" maxLength={128} /></Field>
              <div className="pwcheck">
                {checks.map((c) => (
                  <div key={c.label} className={c.ok ? "ok" : ""}><CheckCircle2 size={13} style={{ opacity: c.ok ? 1 : 0.5 }} /> {c.label}</div>
                ))}
              </div>
              <label className="check" style={{ marginTop: 4 }}>
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                <span>I've read the <button type="button" className="linklike" onClick={() => setShowPrivacy(true)}>privacy notice</button>, agree to the <a className="linklike" href="/terms" target="_blank" rel="noopener">terms</a>, and agree to GhostSlot using my name, {meta.idLabel}{meta.departments ? ` and ${meta.deptLabel.toLowerCase()}` : ""} to run my account.</span>
              </label>
              <ErrorBox>{error}</ErrorBox>
              <button type="button" onClick={createAccount} disabled={busy} className="btn btn-light btn-block" style={{ marginTop: 2 }}>{busy ? <Loader2 size={15} className="gs-spin" /> : null} {isMinor ? "Continue to parent approval" : "Create account"}</button>
            </div>
          )}
        </div>
      )}

      <button type="button" onClick={() => setShowPrivacy(true)} className="btn btn-quiet btn-sm" style={{ alignSelf: "center" }}>
        <ShieldCheck size={13} /> Privacy notice · no trackers · no ads
      </button>
      <p className="small faint" style={{ margin: "-12px 0 0", textAlign: "center" }}><a className="linklike" href="/terms">Terms</a> · <a className="linklike" href="/privacy">Privacy page</a></p>

      <AboutGhostSlot />
      {showPrivacy && <PrivacyNotice onClose={() => setShowPrivacy(false)} />}
    </div>
  );

  if (embedded) return body;
  return (
    <div style={{ minHeight: "100vh", background: "var(--bg)", color: "var(--ink)", display: "flex", justifyContent: "center", padding: "32px 22px" }}>
      <div style={{ width: "100%", maxWidth: 460 }}>{body}</div>
    </div>
  );
}
