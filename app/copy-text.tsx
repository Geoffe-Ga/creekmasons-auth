"use client";

import { useState } from "react";

/** A value people paste elsewhere, with a button that copies it. The text can also be selected by hand. */
export function CopyText({ label, value }: { label: string; value: string }) {
  const [feedback, setFeedback] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback("Copied.");
    } catch {
      setFeedback("Select the text and copy it.");
    }
  }

  return (
    <div className="copy-text">
      <span className="copy-label">{label}</span>
      <code>{value}</code>
      <button type="button" className="button quiet" aria-label={`Copy ${label.toLowerCase()}`} onClick={copy}>Copy</button>
      <span className="copy-status" role="status">{feedback}</span>
    </div>
  );
}
