import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";

type Offer = { id:string; title:string; discountPct:number|null; endsAt:string; restaurant:{id:string;name:string;cuisine:string;address:string} };
type Result = { offers:Offer[]; message:string; limitations:string; retrievalMode:string; recommendationMode:string };
type Turn = { question:string; result?:Result; error?:string };
const examples = ["Italian restaurants with at least 20% discount", "Find Azerbaijani food offers", "Show Mediterranean dining deals"];

export function ConciergeSection() {
  const {user,loading}=useAuth();
  const [available,setAvailable]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    void api<{enabled:boolean}>("/concierge/status",{signal:controller.signal})
      .then(data=>setAvailable(data.enabled===true))
      .catch(()=>{});
    return ()=>controller.abort();
  },[]);
  if(!available || loading) return null;
  return <section id="ai-concierge" className="mx-auto max-w-[1400px] px-5 py-12 sm:px-8">
    <div className="mx-auto max-w-3xl rounded-3xl border border-gold/25 bg-card p-5 sm:p-8">
      <p className="text-xs font-bold uppercase tracking-widest text-gold">AI concierge · Beta</p>
      <h2 className="mt-2 font-display text-3xl font-semibold text-white">Find your next dining experience</h2>
      <p className="mt-3 text-sm leading-6 text-white/65">Describe the cuisine or discount you want. Recommendations use approved offers from our database.</p>
      {user ? <ConciergeChat key={user.id} /> : <Link to="/login?next=%2F%23ai-concierge" className="mt-5 inline-flex rounded-xl bg-gold px-5 py-3 font-semibold text-night">Log in to ask the concierge</Link>}
    </div>
  </section>;
}

function ConciergeChat(){
  const [draft,setDraft]=useState("");
  const [turns,setTurns]=useState<Turn[]>([]);
  const [busy,setBusy]=useState(false);
  const active=useRef<AbortController|null>(null);
  useEffect(()=>()=>{active.current?.abort();active.current=null;},[]);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const question=draft.trim();
    if(!question || question.length>500 || active.current) return;
    const controller=new AbortController();
    active.current=controller;
    setBusy(true);setDraft("");
    const timeout=window.setTimeout(()=>controller.abort(),75000);
    try{
      const result=await api<Result>("/concierge",{method:"POST",body:JSON.stringify({message:question}),signal:controller.signal});
      if(active.current!==controller) return;
      if(!Array.isArray(result.offers)||typeof result.message!=="string") throw new Error("Unexpected response");
      setTurns(old=>[...old.slice(-9),{question,result}]);
    }catch(error){
      if(active.current!==controller) return;
      const code=error instanceof Error?error.message:"";
      const message=code.includes("401")?"Your session may have expired. Log in again.":code.includes("429")?"Too many requests. Try again in a minute.":code.includes("503")?"The concierge is temporarily unavailable. Browse live offers instead.":controller.signal.aborted?"The request timed out or was canceled. Try again.":"Could not retrieve offers. Please try again.";
      setTurns(old=>[...old.slice(-9),{question,error:message}]);
      setDraft(question);
    }finally{
      window.clearTimeout(timeout);
      if(active.current===controller){active.current=null;setBusy(false);}
    }
  }
  function clear(){
    active.current?.abort();active.current=null;
    setBusy(false);setTurns([]);setDraft("");
  }
  return <div className="mt-6 space-y-4">
    <div className="flex flex-wrap gap-2">{examples.map(example=><button key={example} type="button" disabled={busy} onClick={()=>setDraft(example)} className="rounded-full border border-white/15 px-3 py-2 text-xs text-white/80 hover:border-gold disabled:opacity-50">{example}</button>)}</div>
    <div aria-live="polite" aria-busy={busy} className="max-h-[55vh] space-y-4 overflow-y-auto break-words">
      {turns.map((turn,i)=><article key={i} className="space-y-3">
        <div className="ml-auto w-fit max-w-[90%] rounded-2xl bg-gold/15 px-4 py-3 text-sm"><span className="sr-only">You: </span>{turn.question}</div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
          {turn.error?<p role="alert" className="text-sm text-red-200">{turn.error}</p>:turn.result&&<>
            <p className="text-sm text-white/90">{turn.result.message}</p>
            <div className="mt-3 space-y-2">{turn.result.offers.map(offer=><Link key={offer.id} to={"/deals/"+encodeURIComponent(offer.id)} className="block rounded-xl border border-white/10 p-3 hover:border-gold/60">
              <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-white">{offer.restaurant.name}</strong>{offer.discountPct!==null&&<span className="rounded-full bg-gold/15 px-2 py-1 text-xs font-bold text-gold">{offer.discountPct}% off</span>}</div>
              <p className="mt-1 text-sm text-white/80">{offer.title}</p><p className="mt-1 text-xs text-muted">{offer.restaurant.cuisine} · {offer.restaurant.address}</p>
              <p className="mt-2 text-xs text-muted">Ends {new Date(offer.endsAt).toLocaleString("en-GB",{timeZone:"Asia/Baku"})} (Baku time) · View offer</p>
            </Link>)}</div>
            {(turn.result.retrievalMode.includes("fallback")||turn.result.recommendationMode.includes("fallback"))&&<p className="mt-2 text-xs text-amber-200">Some AI ranking features were unavailable; showing fallback results.</p>}
            <p className="mt-3 text-xs leading-5 text-muted">{turn.result.limitations}</p>
          </>}
        </div>
      </article>)}
      {busy&&<p role="status" className="text-sm text-gold">Searching approved offers…</p>}
    </div>
    <form onSubmit={submit} className="space-y-3">
      <label className="block text-sm font-medium" htmlFor="concierge-question">What are you looking for?</label>
      <textarea id="concierge-question" value={draft} onChange={e=>setDraft(e.target.value)} maxLength={500} rows={3} disabled={busy} placeholder="Tell us your preferred cuisine or discount…" className="w-full resize-y rounded-xl border border-white/15 bg-night p-3 text-sm text-white outline-none focus:border-gold disabled:opacity-60"/>
      <div className="flex flex-wrap items-center gap-3"><span className="mr-auto text-xs text-muted">{draft.length}/500</span><button type="button" onClick={clear} className="rounded-xl border border-white/15 px-4 py-3 text-sm text-white/80">{busy?"Cancel and clear":"Clear"}</button><button type="submit" disabled={busy||!draft.trim()} className="rounded-xl bg-gold px-5 py-3 text-sm font-bold text-night disabled:opacity-50">Find offers</button></div>
    </form>
    <p className="text-xs leading-5 text-muted">Each request is independent; conversation history is not sent. Your request is processed by an external AI provider. Avoid personal information. Prices, dietary suitability and distance are not verified.</p>
  </div>;
}
