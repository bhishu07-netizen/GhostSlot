// A modal sheet rendered on <body> (a portal), so no panel's blur, transform
// or stacking can trap or clip it. Bottom sheet on phones, centred dialog on
// wider screens (see .sheet-wrap in shell.css). Esc and the backdrop close it.
import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

export default function Sheet({ kicker, title, sub, onClose, children, footer, label, wide = false }) {
  const closeRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const prev = document.activeElement;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e) => { if (e.key === "Escape") onCloseRef.current?.(); };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (prev && typeof prev.focus === "function") prev.focus({ preventScroll: true });
    };
  }, []);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="sheet-wrap" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={label || (typeof title === "string" ? title : undefined)} className="sheet" style={wide ? { width: "min(100%, 560px)" } : undefined} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <div style={{ minWidth: 0 }}>
            {kicker && <div className="kick">{kicker}</div>}
            {title && <h2>{title}</h2>}
            {sub && <p className="small muted" style={{ margin: "6px 0 0" }}>{sub}</p>}
          </div>
          <button ref={closeRef} type="button" className="sheet-close" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
