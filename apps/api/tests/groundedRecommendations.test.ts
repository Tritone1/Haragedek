import {test} from "node:test";
import assert from "node:assert/strict";
import {selectGrounded,recommendGrounded} from "../src/lib/groundedRecommendations.js";
const offers=[{id:"a",title:"Actual offer"},{id:"b",title:"Another offer"}];
test("selects only database records in requested order",()=>{
  assert.deepEqual(selectGrounded({offerIds:["b","a","b"]},offers),[offers[1],offers[0]]);
});
test("rejects fabricated IDs and extra fields",()=>{
  assert.throws(()=>selectGrounded({offerIds:["invented"]},offers));
  assert.throws(()=>selectGrounded({offerIds:["a"],price:1},offers));
});
test("supports abstaining",()=>assert.deepEqual(selectGrounded({offerIds:[]},offers),[]));
test("provider failure rejects",async()=>{
  await assert.rejects(recommendGrounded("query",offers,"fake","fake",async()=>new Response("",{status:503})));
});
test("mocked provider returns original offer data",async()=>{
  const mock:typeof fetch=async()=>new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({offerIds:["a"]})}}]}));
  assert.deepEqual(await recommendGrounded("query",offers,"fake","fake",mock),[offers[0]]);
});
