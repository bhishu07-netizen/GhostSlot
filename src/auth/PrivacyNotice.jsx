import React from "react";
import Sheet from "../ui/Sheet";

// Plain-language privacy notice (DPDP Act 2023, s.5 "notice" requirement).
// Shown at signup and from the You tab.
export const GRIEVANCE_CONTACT = "Team COGNIX (GhostSlot), Dept. of CSE, Chandigarh University";

export const PRIVACY_SECTIONS = [
  ["What we collect", [
    "Your name, your ID (student roll number or employee ID) and whether you're a student or a faculty member. Faculty also give their department.",
    "Your password, stored only as a salted scrypt hash. Nobody can read it back, including us.",
    "The fact that you passed the age check (18+, or under 18 with a guardian's approval), and when.",
    "A login session cookie (httpOnly, expires after 7 days).",
  ]],
  ["What we don't collect", [
    "Your date of birth. It's checked once on our server and thrown away.",
    "Contacts, photos or ad IDs. If you allow GPS, your position is used only on your device to sort rooms by walking time and is never sent to us.",
    "No trackers, analytics, session recording or third-party scripts. Fonts are served by GhostSlot itself, not Google.",
    "Your timetable and bookings are saved only in this browser on this device. They're never uploaded, and deleting your account wipes them from this device too.",
  ]],
  ["AI features", [
    "When you use CampusAI or AI search, your message and a snapshot of room availability are sent to Google's Gemini API to get an answer. GhostSlot doesn't store these messages.",
    "Voice input uses your browser's speech recognition, which your browser provider may process.",
  ]],
  ["Under-18 students", [
    "Under-18 students can join only after a parent or legal guardian approves through a consent link (DPDP Act 2023, s.9). Until then nothing becomes an account, and an unapproved sign-up is deleted after 48 hours.",
    "We keep the guardian's name, relation and when they approved. Their date of birth is checked once to confirm they're an adult and isn't saved.",
    "No tracking, behavioural scores or ads for under-18s. The guardian can withdraw consent from the same link at any time, which deletes the account.",
    "Faculty accounts are for adults only.",
  ]],
  ["Why, and for how long", [
    "Only to run your account and find you empty rooms.",
    "We keep your account until you delete it. Delete it any time from You → Security & privacy, and it's gone immediately.",
  ]],
  ["Your rights", [
    "You can access, correct and erase your data, and withdraw consent, under India's Digital Personal Data Protection Act, 2023.",
    `Grievances: ${GRIEVANCE_CONTACT}.`,
  ]],
];

export default function PrivacyNotice({ onClose }) {
  return (
    <Sheet
      kicker="Privacy notice"
      title="We keep the bare minimum."
      sub="Short version: you can delete it any time."
      onClose={onClose}
      label="Privacy notice"
      wide
      footer={<button type="button" className="btn btn-light btn-block" onClick={onClose}>Got it</button>}
    >
      {PRIVACY_SECTIONS.map(([title, items]) => (
        <section key={title} className="pn-section">
          <div className="sec">{title}</div>
          <ul>{items.map((t) => <li key={t}>{t}</li>)}</ul>
        </section>
      ))}
    </Sheet>
  );
}
