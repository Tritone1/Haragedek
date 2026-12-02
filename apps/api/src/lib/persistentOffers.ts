import { prisma } from "../db.js";
import { embed, fingerprint } from "./semanticOffers.js";

export async function persistentRank<T extends { id: string }>(
  query: string, candidates: T[], describe: (offer:T)=>string, key:string, model:string
): Promise<T[]> {
  if (!candidates.length) return [];
  if (candidates.length > 64) throw new Error("Candidate limit exceeded");
  const docs = candidates.map(offer => {
    const text = describe(offer).slice(0,3000);
    return {id:offer.id,text,hash:fingerprint(text)};
  });
  const ids = docs.map(d=>d.id);
  const existing = await prisma.$queryRaw<{deal_id:string;content_hash:string}[]>`
    SELECT deal_id, content_hash FROM concierge_offer_embeddings
    WHERE model = ${model} AND deal_id = ANY(${ids}::text[])
  `;
  const hashes = new Map(existing.map(x=>[x.deal_id,x.content_hash]));
  const missing = docs.filter(d=>hashes.get(d.id)!==d.hash);
  const vectors = await embed([query,...missing.map(d=>d.text)],key,model);
  const queryVector = JSON.stringify(vectors[0]!);
  // Only public document embeddings are persisted; never store user query vectors.
  const rows = await prisma.$transaction(async tx => {
    // Execute writes through the transaction client, not the outer client.
    for (let i=0;i<missing.length;i++) {
      const d=missing[i]!;
      await tx.$executeRaw`
        INSERT INTO concierge_offer_embeddings (deal_id, model, content_hash, embedding)
        VALUES (${d.id}, ${model}, ${d.hash}, ${JSON.stringify(vectors[i+1]!)}::vector)
        ON CONFLICT (deal_id,model) DO UPDATE SET content_hash=EXCLUDED.content_hash,
          embedding=EXCLUDED.embedding, updated_at=now()
      `;
    }
    return tx.$queryRaw<{deal_id:string}[]>`
      SELECT e.deal_id FROM concierge_offer_embeddings e
      JOIN jsonb_to_recordset(${JSON.stringify(docs.map(d=>({id:d.id,hash:d.hash})))}::jsonb)
        AS expected(id text, hash text) ON e.deal_id=expected.id AND e.content_hash=expected.hash
      WHERE e.model=${model}
      ORDER BY e.embedding <=> ${queryVector}::vector, e.deal_id
      LIMIT 10
    `;
  }, {timeout:15000});
  const byId = new Map(candidates.map(d=>[d.id,d]));
  return rows.flatMap(r=>{const offer=byId.get(r.deal_id);return offer?[offer]:[];});
}
