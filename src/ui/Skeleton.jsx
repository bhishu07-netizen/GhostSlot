// Skeletons: the shape of what is loading, in the same night greys as the app.
import React from "react";

export function RowsSkeleton({ rows = 4 }) {
  return (
    <div className="rows" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="row-static">
          <div className="sk-col"><i className="sk" style={{ width: i % 2 ? "42%" : "56%", height: 13 }} /><i className="sk" style={{ width: i % 2 ? "64%" : "48%" }} /></div>
          <i className="sk" style={{ width: 34 }} />
        </div>
      ))}
    </div>
  );
}

export function BestSkeleton() {
  return (
    <div role="status" aria-label="Finding rooms">
      <div className="best" aria-hidden="true">
        <div className="best-top"><i className="sk" style={{ width: 84 }} /><i className="sk" style={{ width: 62 }} /></div>
        <div className="sk-col" style={{ marginTop: 14 }}>
          <i className="sk" style={{ width: "62%", height: 28 }} />
          <i className="sk" style={{ width: "38%" }} />
          <i className="sk" style={{ width: "80%" }} />
          <i className="sk" style={{ width: "66%" }} />
        </div>
        <i className="sk" style={{ height: 48, borderRadius: 14, marginTop: 22 }} />
      </div>
    </div>
  );
}

export function ScreenSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="gx-stack">
      <div className="sk-col"><i className="sk" style={{ width: "36%" }} /><i className="sk" style={{ height: 120, borderRadius: 18 }} /></div>
      <RowsSkeleton />
    </div>
  );
}

export function LinesSkeleton({ label, widths = ["100%", "86%", "54%"], className = "" }) {
  return (
    <div role="status" aria-label={label} className={`sk-col ${className}`}>
      {widths.map((w, i) => <i key={i} className="sk" style={{ width: w }} />)}
    </div>
  );
}
