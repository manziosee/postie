import { config } from "../config.ts";
import { call, ConnectorError } from "./gateway.ts";

interface BoxItem {
  type: string;
  id: string;
  name: string;
}

const json = { "content-type": "application/json" };

export async function listFolder(folderId: string): Promise<BoxItem[]> {
  const items: BoxItem[] = [];
  for (let offset = 0; ; ) {
    const response = await call("box", `/2.0/folders/${folderId}/items?fields=id,type,name&limit=500&offset=${offset}`);
    const page = (await response.json()) as { entries: BoxItem[]; total_count: number };
    items.push(...page.entries);
    offset += page.entries.length;
    if (!page.entries.length || offset >= page.total_count) return items;
  }
}

export async function ensureFolder(name: string, parentId: string): Promise<string> {
  const existing = (await listFolder(parentId)).find((i) => i.type === "folder" && i.name === name);
  if (existing) return existing.id;
  const response = await call("box", "/2.0/folders", {
    method: "POST",
    headers: json,
    body: JSON.stringify({ name, parent: { id: parentId } }),
  });
  return ((await response.json()) as BoxItem).id;
}

export const inboxFolder = () => ensureFolder("Postie inbox", config.boxFolderId);

export async function download(fileId: string): Promise<Buffer> {
  return Buffer.from(await (await call("box", `/2.0/files/${fileId}/content`)).arrayBuffer());
}

/**
 * Files a letter under "Postie archive / <case>". Box normally serves uploads from another host, so the
 * gateway path is configurable: compare it with the usage example printed by `npm run connectors`.
 */
export async function archive(caseFolder: string, fileName: string, bytes: Buffer, mime: string): Promise<void> {
  const root = await ensureFolder("Postie archive", config.boxFolderId);
  const parent = await ensureFolder(safeName(caseFolder), root);
  const form = new FormData();
  form.append("attributes", JSON.stringify({ name: safeName(fileName), parent: { id: parent } }));
  form.append("file", new Blob([new Uint8Array(bytes)], { type: mime }), safeName(fileName));
  try {
    await call("box", process.env.BOX_UPLOAD_PATH ?? "/api/2.0/files/content", { method: "POST", body: form });
  } catch (error) {
    // 409 means this letter is already in the archive.
    if (!(error instanceof ConnectorError && error.status === 409)) throw error;
  }
}

const safeName = (name: string) => name.replace(/[\\/\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) || "letter";
