import { useState, useSyncExternalStore } from "react";

/** The user's name and address, kept in this browser. The address is only ever printed. */
export interface Sender { name: string; address: string }
const KEY = "postie-sender", NOBODY: Sender = { name: "", address: "" };
let sender: Sender = (() => { try { return { ...NOBODY, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Sender>) }; } catch { return NOBODY; } })();
export const useSender = () => useSyncExternalStore((tell) => { addEventListener("sender", tell); return () => removeEventListener("sender", tell); }, () => sender);
const save = (next: Sender) => { sender = next; try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private window */ } dispatchEvent(new Event("sender")); };

export const signed = (letter: string, name: string) => (name.trim() ? letter.replaceAll("[Your name]", name.trim()) : letter);

export function SenderForm({ onSave }: { onSave: (s: Sender) => void }) {
  const now = useSender();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(now.name), [address, setAddress] = useState(now.address);
  if (!open) return <button type="button" className="mt-3 min-h-11 text-dusk underline" onClick={() => setOpen(true)}>{now.name ? `Signed as ${now.name}. Change` : "Add your name and address"}</button>;
  return (
    <form className="mt-4 rounded-xl bg-white p-4" onSubmit={(e) => { e.preventDefault(); const next = { name: name.trim(), address: address.trim() }; save(next); onSave(next); setOpen(false); }}>
      <label className="font-semibold" htmlFor="sender-name">Your name</label>
      <input id="sender-name" autoFocus autoComplete="name" maxLength={80} className="field mt-1" value={name} onChange={(e) => setName(e.target.value)} />
      <label className="mt-3 block font-semibold" htmlFor="sender-address">Your address</label>
      <textarea id="sender-address" autoComplete="street-address" maxLength={200} rows={3} className="field mt-1 block resize-y" value={address} onChange={(e) => setAddress(e.target.value)} />
      <p className="mt-2 text-[0.875rem] text-soft">Remembered in this browser. Your name goes into the letter. Your address is added only when you print.</p>
      <div className="mt-3 flex flex-wrap gap-3"><button className="btn btn-dark">Save</button><button type="button" className="btn btn-line" onClick={() => setOpen(false)}>Cancel</button></div>
    </form>
  );
}
