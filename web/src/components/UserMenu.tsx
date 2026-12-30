import { ChevronDown, LogOut, Settings, SmilePlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Overview } from "../api.ts";
import { useWords } from "../words.ts";
import { Avatar } from "./Avatar.tsx";
import { AvatarPicker } from "./AvatarPicker.tsx";

const ROW = "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-[0.9rem] font-medium hover:bg-ice";

/** Who is logged in, at the end of the top bar: picture, settings and the way out. */
export function UserMenu({ data, refresh, onLogout }: { data: Overview; refresh: () => Promise<void>; onLogout: () => void }) {
  const t = useWords(), [open, setOpen] = useState(false), [picking, setPicking] = useState(false), box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  const name = data.account?.name ?? "Private Postie";
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }, key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    addEventListener("pointerdown", away); addEventListener("keydown", key);
    return () => { removeEventListener("pointerdown", away); removeEventListener("keydown", key); };
  }, [open]);
  return (
    <div ref={box} className="relative shrink-0" onBlur={(e) => { if (e.relatedTarget && !box.current?.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <button ref={button} id="user-menu" type="button" aria-expanded={open} aria-label={`${t("Your account")}, ${name}`} onClick={() => setOpen(!open)} className="group flex min-h-11 items-center gap-1 rounded-full pr-1 hover:bg-ink/5"><Avatar id={data.avatar} name={name} className="size-10 transition-transform group-hover:-rotate-6 motion-reduce:transition-none" /><ChevronDown size={15} aria-hidden="true" className={`text-soft transition-transform motion-reduce:transition-none max-sm:hidden ${open ? "rotate-180" : ""}`} /></button>
      {open && <section aria-label={t("Your account")} className="drop absolute right-0 top-13 z-40 w-64 max-w-[calc(100vw-1.5rem)] rounded-2xl bg-white p-1.5 text-ink shadow-[0_0_0_1px_rgb(23_32_31/0.1),0_24px_40px_-18px_rgb(23_32_31/0.45)]">
        <div className="mb-1.5 flex items-center gap-3 border-b border-line px-3 pb-3 pt-2"><Avatar id={data.avatar} name={name} className="size-11" /><p className="min-w-0 leading-tight"><strong className="block truncate font-semibold">{name}</strong><span className="block truncate text-[0.8125rem] text-soft">{data.account?.email ?? "Only you can open this"}</span></p></div>
        <button type="button" className={ROW} onClick={() => { setOpen(false); setPicking(true); }}><SmilePlus size={18} className="text-soft" aria-hidden="true" />{t("Change picture")}</button>
        <a href="#/settings" className={ROW} onClick={() => setOpen(false)}><Settings size={18} className="text-soft" aria-hidden="true" />{t("Settings")}</a>
        {data.mode === "account" ? <button type="button" className={`${ROW} mt-1.5 text-post`} onClick={() => { setOpen(false); onLogout(); }}><LogOut size={18} aria-hidden="true" />{t("Log out")}</button>
          : <p className="mt-1.5 border-t border-line px-3 py-2.5 text-[0.8125rem] text-soft">Fly.io signs you in here, so there is no Postie password to log out of.</p>}
      </section>}
      {picking && <AvatarPicker data={data} refresh={refresh} onClose={() => { setPicking(false); button.current?.focus(); }} />}
    </div>
  );
}
