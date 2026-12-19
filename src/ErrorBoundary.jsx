import React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

// If one screen crashes, show a calm card with a way back instead of a blank
// page. The rest of the app (nav, booking bar) keeps working.
export default class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) { console.error("[GhostSlot] screen crashed:", error, info?.componentStack); }
  componentDidUpdate(prev) {
    // Switching tabs clears the error so the next screen gets a fresh try.
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="note note-err" style={{ flexDirection: "column", alignItems: "stretch", gap: 10 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 600, color: "var(--ink)" }}><AlertTriangle size={16} /> This screen hit a snag</div>
        <div className="muted">Nothing you saved is lost. Try again, or switch tabs.</div>
        <button type="button" className="btn btn-light btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => this.setState({ error: null })}>
          <RefreshCw size={13} /> Try again
        </button>
      </div>
    );
  }
}
