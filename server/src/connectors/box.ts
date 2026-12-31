import { config } from "../config.ts";
import { call, ConnectorError } from "./gateway.ts";

interface BoxItem {
  type: string;
  id: string;
  name: string;
  size?: number;
  created_at?: string;
}

const json = { "content-type": "application/json" };

export async function listFolder(folderId: string): Promise<BoxItem[]> {
  const items: BoxItem[] = [];
  for (let offset = 0; ; ) {
    const response = await call("box", `/2.0/folders/${folderId}/items?fields=id,type,name,size,created_at&limit=500&offset=${offset}`);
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
 * Files a letter under "Postie archive / <case>". The gateway sends /upload to Box's upload host.
 * Box needs the attributes before the file.
 */
export async function archive(caseFolder: string, fileName: string, bytes: Buffer, mime: string): Promise<void> {
  const root = await ensureFolder("Postie archive", config.boxFolderId);
  await put(await ensureFolder(safeName(caseFolder), root), fileName, bytes, mime);
}

async function put(parent: string, fileName: string, bytes: Buffer, mime: string): Promise<void> {
  const form = new FormData();
  form.append("attributes", JSON.stringify({ name: safeName(fileName), parent: { id: parent } }));
  form.append("file", new Blob([new Uint8Array(bytes)], { type: mime }), safeName(fileName));
  try {
    await call("box", "/upload/files/content", { method: "POST", body: form });
  } catch (error) {
    // 409 means this letter is already in the archive.
    if (!(error instanceof ConnectorError && error.status === 409)) throw error;
  }
}

/** One folder for each case under `root`. Files that are missing are added; then Box's own list is returned. */
export async function fileAll(root: string, cases: { name: string; files: { name: string; text: string }[] }[]) {
  const top = await ensureFolder(root, config.boxFolderId), made = [];
  for (const { name, files } of cases) {
    const folder = await ensureFolder(safeName(name), top);
    let there = await listFolder(folder);
    const missing = files.filter((f) => !there.some((i) => i.type === "file" && i.name === safeName(f.name)));
    for (const f of missing) await put(folder, f.name, Buffer.from(f.text), "text/plain");
    if (missing.length) there = await listFolder(folder);
    const wanted = new Set(files.map((f) => safeName(f.name)));
    made.push({ name: safeName(name), files: there.filter((i) => i.type === "file" && wanted.has(i.name)).map((i) => ({ id: i.id, name: i.name, size: i.size ?? 0, added: i.created_at ?? "" })) });
  }
  return made;
}

const safeName = (name: string) => name.replace(/[\\/\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) || "letter";
