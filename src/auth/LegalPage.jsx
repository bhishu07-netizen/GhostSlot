// /terms and /privacy: the same plain words as the in-app notices, as pages
// that can be opened, linked and read without signing in.
import React, { useEffect } from "react";
import { GhostMark } from "../brand/BrandMark";
import { PRIVACY_SECTIONS, GRIEVANCE_CONTACT } from "./PrivacyNotice";

const TERMS_SECTIONS = [
  ["What GhostSlot is", [
    "A free student project by Bhishu, Team COGNIX, at Chandigarh University. It is not an official university service.",
    "By making an account or using the demo you agree to these terms and the privacy notice.",
  ]],
  ["Rooms and bookings", [
    "A room is shown as free when no class is timetabled in it. Timetables change, so a free room can still be locked or in use.",
    "A booking is a plan saved in your own browser. It does not reserve the room with the university, and other people do not see it.",
    "If a teacher, a class or campus staff need the room, they come first. Follow the university's rules for every space.",
    "Walking times and the campus map are estimates.",
  ]],
  ["Your account", [
    "Student accounts are for people 18 or older, or under-18 students whose parent or legal guardian has approved. Faculty accounts are 18+ only.",
    "Use your own name and ID, keep your password to yourself, and don't use anyone else's account.",
    "The demo account is shared by everyone who tries GhostSlot, so don't type anything private in it.",
  ]],
  ["CampusAI and AI search", [
    "Answers are written by Google's Gemini and can be wrong. Check the room list before you walk.",
    "Don't type passwords, health details or other people's private information.",
  ]],
  ["Fair use", [
    "Don't try to break, overload or get around GhostSlot, read other people's data or run bots on it. We may remove an account that does.",
  ]],
  ["No guarantee", [
    "GhostSlot is free and comes as it is. It can be slow to wake up, make mistakes or go offline.",
    "As far as the law allows, we aren't responsible for a loss that comes from using it, like a missed class. Nothing here takes away rights the law gives you.",
  ]],
  ["Leaving, changes and contact", [
    "Delete your account any time from You, under Security & privacy. It is gone immediately.",
    "If these terms change, the date on this page changes too.",
    `Contact: ${GRIEVANCE_CONTACT}.`,
  ]],
];

const PAGES = {
  terms: { kick: "Terms of use", h: ["The rules,", "in plain words."], lede: "Short version: be fair, and remember that a free room on screen is a good guess from the timetable.", updated: "Updated 24 December 2026", sections: TERMS_SECTIONS, other: ["/privacy", "Privacy notice"], title: "Terms of use · GhostSlot" },
  privacy: { kick: "Privacy notice", h: ["We keep", "the bare minimum."], lede: "Short version: you can delete it any time.", updated: "Updated 24 December 2026", sections: PRIVACY_SECTIONS, other: ["/terms", "Terms of use"], title: "Privacy notice · GhostSlot" },
};

export default function LegalPage({ page }) {
  const p = PAGES[page];
  useEffect(() => { document.title = p.title; }, [p.title]);
  return (
    <div className="guardian">
      <main>
        <a href="/" className="gx-word" style={{ alignSelf: "flex-start" }} aria-label="GhostSlot home"><GhostMark size={26} />GhostSlot</a>
        <div>
          <div className="kick">{p.kick}</div>
          <h1>{p.h[0]} <span>{p.h[1]}</span></h1>
          <p className="auth-lede">{p.lede}</p>
        </div>
        <div>
          {p.sections.map(([title, items]) => (
            <section key={title} className="pn-section">
              <h2 className="sec">{title}</h2>
              <ul>{items.map((t) => <li key={t}>{t}</li>)}</ul>
            </section>
          ))}
        </div>
        <p className="small faint" style={{ margin: 0 }}>{p.updated}</p>
        <div className="wrap" style={{ gap: 8 }}>
          <a href="/" className="btn btn-light btn-sm">Back to GhostSlot</a>
          <a href={p.other[0]} className="btn btn-ghost btn-sm">{p.other[1]}</a>
        </div>
      </main>
    </div>
  );
}
