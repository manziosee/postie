import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { send, type Overview } from "../api.ts";
import { useWords } from "../words.ts";
import { Avatar, AVATARS, avatarName } from "./Avatar.tsx";
import { Problem } from "./ui.tsx";

/** Choose a picture. A tap saves it at once, for every device. */
export function AvatarPicker({ data, refresh, onClose }: { data: Overview; refresh: () => Promise<void>; onClose: () => void }) {
  const t = useWords(), box = useRef<HTMLDialogElement>(null), name = data.account?.name ?? "Postie";
  const [chosen, setChosen] = useState<string | null>(data.avatar), [error, setError] = useState<string | null>(null), order = useRef(0);
  useEffect(() => { box.current?.showModal(); }, []);
  const choose = async (avatar: string | null) => {
    const mine = ++order.current; setChosen(avatar); setError(null);
    try { await send("/api/avatar", { avatar }, "PUT"); if (mine === order.current) await refresh(); }
    catch (e) { if (mine === order.current) { setChosen(data.avatar); setError((e as Error).message); } }
  };
  return (
    <dialog ref={box} aria-labelledby="avatar-title" onClose={onClose} onClick={(e) => { if (e.target === box.current) box.current?.close(); }} className="drop m-auto max-h-[90dvh] w-[min(28rem,calc(100vw-1.5rem))] rounded-2xl bg-white p-0 text-ink backdrop:bg-deep/60">
      <div className="p-5 sm:p-6">
        <div className="flex items-center gap-3.5"><Avatar key={chosen} id={chosen} name={name} className="avatar-pop size-14 !text-[1.3rem]" /><div className="min-w-0 flex-1"><h2 id="avatar-title" className="!text-[1.1rem]">{t("Change picture")}</h2><p className="text-[0.875rem] text-soft" role="status">{chosen ? avatarName(chosen) : "Your first letter"}</p></div>
          <button type="button" aria-label="Close" className="-mr-1 grid size-11 shrink-0 place-items-center self-start rounded-lg hover:bg-ink/5" onClick={() => box.current?.close()}><X size={20} /></button></div>
        {error && <div className="mt-3"><Problem>{error}</Problem></div>}
        <fieldset className="mt-5"><legend className="sr-only">Pictures</legend><div className="grid grid-cols-5 gap-2.5 sm:gap-3.5">{[null, ...AVATARS].map((id) => (
          <label key={id ?? "letter"} title={id ? avatarName(id)! : "Your first letter"} className="avatar-choice relative cursor-pointer rounded-full"><input type="radio" name="avatar" className="sr-only" autoFocus={chosen === id} checked={chosen === id} onChange={() => void choose(id)} /><span className="sr-only">{id ? avatarName(id) : "Your first letter"}</span><Avatar id={id} name={name} className="aspect-square h-auto w-full !text-[1.3rem]" /></label>))}</div></fieldset>
      </div>
    </dialog>
  );
}
