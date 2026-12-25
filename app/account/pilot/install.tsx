"use client";

import { useId, useRef, useState } from "react";

export function InstallPrompt({ name, prompt }: { name: string; prompt: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const preview = useRef<HTMLTextAreaElement>(null);
  const title = useId();
  const [feedback, setFeedback] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setFeedback("Prompt copied.");
    } catch {
      if (!dialog.current?.open) dialog.current?.showModal();
      preview.current?.select();
      setFeedback("Select and copy the prompt from the text box.");
    }
  }

  return (
    <div>
      <p>Paste this prompt into it. It works out the right setup.</p>
      <div className="actions">
        <button type="button" className="button quiet" onClick={copy}>Copy prompt</button>
        <button type="button" className="text-button" onClick={() => {
          setFeedback("");
          dialog.current?.showModal();
        }}>View prompt</button>
      </div>
      <p className="copy-status" role="status">{feedback}</p>
      <dialog ref={dialog} aria-labelledby={title} className="prompt-dialog" onClose={() => setFeedback("")}>
        <h3 id={title}>{name} install prompt</h3>
        <textarea ref={preview} aria-label={`${name} install prompt text`} readOnly value={prompt} />
        <div className="actions">
          <button type="button" className="button" onClick={copy}>Copy prompt</button>
          <button type="button" className="text-button" onClick={() => dialog.current?.close()}>Close</button>
        </div>
        <p className="copy-status" role="status">{feedback}</p>
      </dialog>
    </div>
  );
}
