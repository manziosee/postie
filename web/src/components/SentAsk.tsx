import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** Calls back once when the reader returns from another tab or app. */
export function useReturn(waiting: boolean, back: () => void) {
  const latest = useRef(back);
  latest.current = back;
  useEffect(() => {
    if (!waiting) return;
    const since = Date.now(); let told = false;
    const look = () => { if (!told && !document.hidden && Date.now() - since > 1200) { told = true; latest.current(); } };
    document.addEventListener("visibilitychange", look); addEventListener("focus", look);
    return () => { document.removeEventListener("visibilitychange", look); removeEventListener("focus", look); };
  }, [waiting]);
}

/** "Did you send it?", in the middle of the screen, so that nobody forgets to tell Postie. */
export function SentAsk({ watches, busy, onYes, onNo }: { watches: boolean; busy: boolean; onYes: () => void; onNo: () => void }) {
  const box = useRef<HTMLDialogElement>(null), [said, setSaid] = useState(false);
  useEffect(() => { if (!box.current?.open) box.current?.showModal(); }, []);
  return (
    <dialog ref={box} onClose={() => { if (!said) onNo(); }} aria-labelledby="sent-ask" className="m-auto w-[min(27rem,calc(100vw-1.5rem))] rounded-3xl bg-white text-ink backdrop:bg-deep/75">
      <div className="airmail h-2" /><div className="grid gap-3 p-6 text-center sm:p-8"><img src="/postie.svg" alt="" className="mx-auto size-16 rounded-2xl" />
        <h2 id="sent-ask" className="text-[1.36rem]">Did you send it?</h2><p className="text-soft">{watches ? "If you did, Postie starts waiting for their answer. If none comes, it writes a reminder for you." : "If you did, Postie writes it down in this case."}</p>
        <button type="button" autoFocus className="btn btn-main mt-2 !min-h-14 w-full !text-lg" disabled={busy} onClick={() => { setSaid(true); onYes(); }}><Check size={21} />Yes, it's sent</button>
        <button type="button" className="btn btn-line w-full" onClick={() => box.current?.close()}>Not yet</button></div>
    </dialog>
  );
}
