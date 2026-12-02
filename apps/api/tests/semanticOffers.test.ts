import { test } from "node:test";
import assert from "node:assert/strict";
import { cosine, embed, rankOffers } from "../src/lib/semanticOffers.js";

const v = (i: number) => Array.from({length:1536}, (_,j)=>j===i?1:0);
test("cosine ranks aligned vectors above orthogonal vectors", () => {
  assert.equal(cosine([1,0],[1,0]),1);
  assert.equal(cosine([1,0],[0,1]),0);
  assert.throws(()=>cosine([1],[1,0]));
});
test("semantic ranking uses provider indices rather than response order", async () => {
  const mock: typeof fetch = async () => new Response(JSON.stringify({data:[
    {index:2,embedding:v(0)},{index:0,embedding:v(0)},{index:1,embedding:v(1)}
  ]}));
  const result = await rankOffers("test query", [{id:"a"},{id:"b"}], x=>"test document "+x.id, "fake", "test-model", mock);
  assert.deepEqual(result.map(x=>x.id),["b","a"]);
});
test("reject duplicate indices", async () => {
  const mock: typeof fetch = async () => new Response(JSON.stringify({data:[
    {index:0,embedding:v(0)},{index:0,embedding:v(1)}
  ]}));
  await assert.rejects(embed(["one","two"],"fake","test-model",mock));
});
test("reject malformed dimensions and provider failures", async () => {
  await assert.rejects(embed(["one"],"fake","test-model",async()=>new Response(JSON.stringify({data:[{index:0,embedding:[1]}]}))));
  await assert.rejects(embed(["one"],"fake","test-model",async()=>new Response("",{status:429})));
});
