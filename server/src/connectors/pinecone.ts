import { call, ConnectorError, isDirect } from "./gateway.ts";

const INDEX = "postie-letters";
const MODEL = "multilingual-e5-large";
const DIMENSION = 1024;
const headers = { "content-type": "application/json", "x-pinecone-api-version": "2025-10" };

const post = async <T>(path: string, body: unknown) =>
  (await (await call("pinecone", path, { method: "POST", headers, body: JSON.stringify(body) })).json()) as T;

/** A new index refuses vectors until Pinecone has finished creating it. */
async function untilReady() {
  for (let tries = 0; tries < 30; tries++) {
    const index = (await (await call("pinecone", `/indexes/${INDEX}`)).json()) as { status?: { ready?: boolean } };
    if (index.status?.ready) return;
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
  ready = null;
  throw new Error("Pinecone is still creating the index. Try again in a minute.");
}

let ready: Promise<void> | null = null;

const ensureIndex = () =>
  (ready ??= post("/indexes", {
    name: INDEX,
    dimension: DIMENSION,
    metric: "cosine",
    spec: { serverless: { cloud: "aws", region: "us-east-1" } },
  }).then(
    untilReady,
    (error: unknown) => {
      if (error instanceof ConnectorError && error.status === 409) return; // already exists
      ready = null;
      throw error;
    },
  ));

let host: string | null = null;

/** Vector calls. The gateway takes them under the index name; Pinecone itself wants the index's own host. */
async function vectors<T>(path: string, body: unknown): Promise<T> {
  if (!(await isDirect("pinecone"))) return post<T>(`/indexes/${INDEX}${path}`, body);
  if (!host) {
    const index = (await (await call("pinecone", `/indexes/${INDEX}`)).json()) as { host: string };
    if (!/^[\w.-]+\.pinecone\.io$/.test(index.host)) throw new Error("Unexpected Pinecone host.");
    host = `https://${index.host}`;
  }
  return (await (await call("pinecone", path, { method: "POST", headers, body: JSON.stringify(body) }, 60_000, host)).json()) as T;
}

async function embed(texts: string[], inputType: "passage" | "query") {
  const result = await post<{ data: { values: number[] }[] }>("/embed", {
    model: MODEL,
    parameters: { input_type: inputType, truncate: "END" },
    inputs: texts.map((text) => ({ text })),
  });
  return result.data.map((d) => d.values);
}

export async function remember(mailbox: string, letterId: string, text: string) {
  await ensureIndex();
  const [values] = await embed([text], "passage");
  await vectors("/vectors/upsert", { namespace: mailbox, vectors: [{ id: letterId, values }] });
}

/** Several letters in one request each to embed and to store. */
export async function rememberAll(mailbox: string, letters: { id: string; text: string }[]) {
  await ensureIndex();
  const values = await embed(letters.map((l) => l.text), "passage");
  await vectors("/vectors/upsert", { namespace: mailbox, vectors: letters.map((l, i) => ({ id: l.id, values: values[i] })) });
}

/** Returns letter ids, closest first. The letters themselves stay in SQLite. */
export const recall = async (mailbox: string, question: string) => (await similar(mailbox, question)).map((m) => m.id);

export async function similar(mailbox: string, question: string, topK = 8): Promise<{ id: string; score: number }[]> {
  await ensureIndex();
  const [vector] = await embed([question], "query");
  const result = await vectors<{ matches?: { id: string; score?: number }[] }>("/query", { namespace: mailbox, vector, topK });
  return (result.matches ?? []).map((m) => ({ id: m.id, score: m.score ?? 0 }));
}
