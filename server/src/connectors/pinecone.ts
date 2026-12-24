import { call, ConnectorError } from "./gateway.ts";

const INDEX = "postie-letters";
const MODEL = "multilingual-e5-large";
const DIMENSION = 1024;
const headers = { "content-type": "application/json" };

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
  await post(`/indexes/${INDEX}/vectors/upsert`, { namespace: mailbox, vectors: [{ id: letterId, values }] });
}

/** Returns letter ids, closest first. The letters themselves stay in SQLite. */
export async function recall(mailbox: string, question: string, topK = 8): Promise<string[]> {
  await ensureIndex();
  const [vector] = await embed([question], "query");
  const result = await post<{ matches?: { id: string }[] }>(`/indexes/${INDEX}/query`, { namespace: mailbox, vector, topK });
  return (result.matches ?? []).map((m) => m.id);
}
