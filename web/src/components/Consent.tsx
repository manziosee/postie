import { Clock, EyeOff, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Mode, Status } from "../api.ts";
import { Problem } from "./ui.tsx";

const KEY = "postie-consent";
export const hasAgreed = (mode: Mode) => { try { return sessionStorage.getItem(KEY) === mode; } catch { return false; } };

const READERS = {
  groq: "Groq, an AI service in the United States, reads it. By default it keeps no copy and doesn't train on it, but it may log requests for up to 30 days to fix faults or look into abuse.",
  claude: "Claude, an AI service from Anthropic, reads it.",
  gemini: "Google's Gemini reads it.",
};

/** Says where a visitor's letter goes, before they choose one. */
export function Consent({ mode, reader, message = false, onClose, onAgree }: { message?: boolean; mode: Mode; reader: Status["brain"]; onClose: () => void; onAgree: (practice?: File) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const agree = (practice?: File) => { try { sessionStorage.setItem(KEY, mode); } catch { /* asks again next time */ } onAgree(practice); };
  const practise = async () => {
    try {
      const response = await fetch("/practice-letter.jpg");
      if (!response.ok) throw new Error();
      agree(new File([await response.blob()], "practice-letter.jpg", { type: "image/jpeg" }));
    } catch { setProblem("The practice letter couldn't be fetched. Please try again."); }
  };
  const facts = [
    [Send, "Who reads it", READERS[reader ?? "groq"]],
    [Clock, "How long it stays", message ? "Postie doesn't keep it. Your answer disappears when you leave the page." : mode === "demo" ? "Postie keeps it for about a day, and only this browser can open it. You can delete it at any time." : "Postie keeps it until you delete your account. Only you can open it, unless you share a case."],
    [EyeOff, "What to hide", `${mode === "demo" ? "This is a public demo" : "This is a hackathon project"}. Cover account and card numbers, leave out health records, and only add ${message ? "a message" : "a letter"} you're allowed to share.`],
  ] as const;
  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="consent-title" className="m-auto w-[min(40rem,calc(100vw-1.5rem))] max-w-none bg-transparent backdrop:bg-deep/85">
      <div className="paper max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl"><div className="airmail h-3" /><div className="p-5 sm:p-8">
        <h2 id="consent-title" className="text-[1.224rem]">{message ? "Before the AI reads it" : "Before you add a letter"}</h2>
        <ul className="mt-5 grid gap-4">{facts.map(([Icon, title, text]) => (
          <li key={title} className="flex gap-4"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-ice"><Icon size={21} aria-hidden="true" /></span><div><h3 className="text-lg">{title}</h3><p className="mt-0.5 text-soft">{text}</p></div></li>))}</ul>
        <div className="mt-7 flex flex-wrap gap-3">
          <button type="button" autoFocus className="btn btn-main" onClick={() => agree()}>I understand, continue</button>
          {!message && <button type="button" className="btn btn-line" onClick={() => void practise()}>Try a practice letter</button>}
          <button type="button" className="btn text-soft hover:underline" onClick={() => dialog.current?.close()}>Cancel</button>
        </div>
        <Problem>{problem}</Problem>
      </div></div>
    </dialog>
  );
}
