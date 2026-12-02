import { createHash } from "node:crypto";
import { z } from "zod";

const dimensions = 1536;
const vector = z.array(z.number().finite()).length(dimensions).refine(v => v.some(n => n !== 0), "Zero vector");
const responseSchema = z.object({ data: z.array(z.object({ index: z.number().int().nonnegative(), embedding: vector })) });

export function fingerprint(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

export function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length || !a.length) throw new Error("Vector dimension mismatch");
  let dot = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i]!, y = b[i]!;
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error("Invalid vector");
    dot += x * y; aa += x * x; bb += y * y;
  }
  return aa && bb ? Math.max(-1, Math.min(1, dot / Math.sqrt(aa * bb))) : 0;
}

export async function embed(texts: string[], key: string, model: string, request: typeof fetch = fetch): Promise<number[][]> {
  if (!texts.length || texts.length > 65 || texts.some(t => !t.trim() || t.length > 3000)) throw new Error("Invalid embedding batch");
  const res = await request("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(12000),
    body: JSON.stringify({ model, input: texts, dimensions, encoding_format: "float" })
  });
  if (!res.ok) throw new Error("Embedding provider unavailable");
  const data = responseSchema.parse(await res.json()).data.sort((a,b) => a.index-b.index);
  if (data.length !== texts.length || data.some((x,i) => x.index !== i)) throw new Error("Invalid embedding indices");
  return data.map(x => x.embedding);
}

// Bounded in-process cache: public offer text only, invalidated by model and content.
const cache = new Map<string, number[]>();
const maxCache = 512;

export async function rankOffers<T extends { id: string }>(
  query: string, candidates: T[], describe: (offer: T) => string,
  key: string, model: string, request: typeof fetch = fetch
): Promise<T[]> {
  if (!candidates.length) return [];
  if (candidates.length > 64) throw new Error("Candidate limit exceeded");
  const docs = candidates.map(offer => {
    const text = describe(offer).slice(0, 3000);
    return { offer, text, hash: fingerprint(model + "\n" + text) };
  });
  const missing = [...new Map(docs.filter(d => !cache.has(d.hash)).map(d => [d.hash,d])).values()];
  const embeddings = await embed([query, ...missing.map(d => d.text)], key, model, request);
  // Snapshot hits before any evictions and use local vectors for the entire request.
  const vectors = new Map<string, number[]>();
  for (const d of docs) {
    const hit = cache.get(d.hash);
    if (hit) vectors.set(d.hash, hit);
  }
  for (let i = 0; i < missing.length; i++) {
    const hash = missing[i]!.hash, v = embeddings[i+1]!;
    vectors.set(hash,v); cache.set(hash,v);
  }
  while (cache.size > maxCache) {
    const first = cache.keys().next().value;
    if (first === undefined) break;
    cache.delete(first);
  }
  // Other concurrent calls may have evicted hits while the provider was running.
  if (docs.some(d => !vectors.has(d.hash))) throw new Error("Embedding cache changed; retry");
  return docs.map(d => ({ offer:d.offer, score:cosine(embeddings[0]!, vectors.get(d.hash)!) }))
    .sort((a,b) => b.score-a.score || a.offer.id.localeCompare(b.offer.id))
    .slice(0,10).map(d=>d.offer);
}
