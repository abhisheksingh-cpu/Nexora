"use client";

import { useEffect, useRef, useState } from "react";

const scenes = [
  { n:"01", label:"LIVING BROWSER", title:"Watch a journey become a test.", copy:"A storefront is more than a screenshot. Nexora follows the same path a customer takes: browse, add to cart, and continue to checkout.", tag:"BROWSER SESSION" },
  { n:"02", label:"EXPLODED ARCHITECTURE", title:"See the intelligence behind every action.", copy:"The journey separates into browser actions, reasoning, verification contracts, and evidence. Each layer has a job—and a trace you can inspect.", tag:"SYSTEM BREAKDOWN" },
  { n:"03", label:"AUTONOMOUS PIPELINE", title:"A clear path from intent to proof.", copy:"Understand the goal, explore the interface, execute the journey, verify the outcome, and preserve the evidence as one connected workflow.", tag:"EXECUTION PIPELINE" },
  { n:"04", label:"FAILURE REVEAL", title:"A click is not the same as success.", copy:"The checkout control responds, but the expected confirmation never appears. Nexora marks the failed assertion instead of reporting a misleading green check.", tag:"EXAMPLE FAILURE" },
  { n:"05", label:"EVIDENCE CONSTELLATION", title:"Every result has receipts.", copy:"Screenshots, browser events, assertions, and the final verdict connect back to the exact step that produced them.", tag:"TRACEABLE EVIDENCE" },
  { n:"06", label:"TEST TIMELINE", title:"Replay the journey, checkpoint by checkpoint.", copy:"Move through the run as a timeline. Each checkpoint carries its action, expected state, observed result, and supporting evidence.", tag:"RUN INSPECTOR" },
];

const layers = [
  ["01","Browser actions","Navigate · click · type"],
  ["02","Agent reasoning","Choose the next safe step"],
  ["03","Verification","Check the expected state"],
  ["04","Evidence","Capture what happened"],
];

export default function HeroStory() {
  const root = useRef<HTMLElement | null>(null);
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches) return;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!root.current) return;
        const rect = root.current.getBoundingClientRect();
        const distance = Math.max(1, root.current.offsetHeight - window.innerHeight);
        setProgress(Math.max(0, Math.min(1, -rect.top / distance)));
      });
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("scroll", update); window.removeEventListener("resize", update); };
  }, []);
  const active = Math.min(5, Math.floor(progress * 6));
  const scene = scenes[active];
  const phase = (progress * 6) % 1;
  return (
    <section className="nx-story" ref={root} aria-label="An interactive walkthrough of the Nexora browser QA workflow">
      <div className="nx-story-sticky">
        <div className="nx-story-copy">
          <span className="nx-overline">INSIDE THE NEXORA ENGINE</span>
          <div className="nx-story-count">{scene.n} <span>/ 06</span></div>
          <span className="nx-story-kicker">{scene.label}</span>
          <h2>{scene.title}</h2>
          <p>{scene.copy}</p>
          <div className="nx-story-progress"><span style={{transform:`scaleX(${progress})`}} /></div>
          <div className="nx-story-markers">{scenes.map((s,i)=><span key={s.n} className={i===active?"active":i<active?"done":""}>{s.n}</span>)}</div>
          <small className="nx-story-note">SCROLL TO EXPLORE THE SYSTEM</small>
        </div>
        <div className={`nx-story-stage nx-story-scene-${active}`}>
          <div className="nx-story-stage-head"><span><i/> {scene.tag}</span><span>ILLUSTRATIVE PRODUCT STORY</span></div>
          <div className="nx-story-window">
            <div className="nx-story-browserbar"><span>● ● ●</span><b>northstar.store / checkout</b><span>↗</span></div>
            <div className="nx-story-store">
              <div className="nx-story-nav"><b>northstar</b><span>SHOP　 JOURNAL　 BAG (1)</span></div>
              <div className="nx-story-product"><div><small>YOUR CART / 01 ITEM</small><h3>Everyday<br/>essentials.</h3><p>Canvas tote · $28.00</p><div className="nx-story-checkout">Continue to checkout <b>→</b></div></div><div className="nx-story-tote"><span>n.</span></div></div>
            </div>
            <div className="nx-story-cursor">↖</div>
            <div className="nx-story-scan">LIVE INTERFACE <span/></div>
          </div>
          <div className="nx-story-layer-stack">
            {layers.map((layer,i)=><article key={layer[0]} className={`nx-story-layer layer-${i+1}`}><span>{layer[0]}</span><div><b>{layer[1]}</b><small>{layer[2]}</small></div><i>↗</i></article>)}
          </div>
          <div className="nx-story-pipeline">{["UNDERSTAND","EXPLORE","EXECUTE","VERIFY","REPORT"].map((v,i)=><div key={v} className={i<=Math.floor(phase*5)?"reached":""}><span>{String(i+1).padStart(2,"0")}</span><b>{v}</b></div>)}</div>
          <div className="nx-story-failure"><span className="nx-story-alert">!</span><div><b>Expected confirmation not found</b><small>Assertion · checkout confirmation visible</small></div><strong>FAIL</strong></div>
          <div className="nx-story-evidence">{["Screenshot","Browser events","Assertions","Verdict"].map((v,i)=><div key={v}><span>{["▧","⌁","✓","◉"][i]}</span><b>{v}</b><small>{["step-04.png","12 events","3 passed · 1 failed","INCONCLUSIVE"][i]}</small></div>)}</div>
          <div className="nx-story-timeline"><div className="nx-story-track"><span style={{width:`${Math.max(8,phase*100)}%`}}/></div>{["Open store","Add item","Open cart","Checkout","Confirm"].map((v,i)=><div key={v} className={i<=Math.floor(phase*5)?"reached":""}><i/ ><b>{v}</b><small>0{i+1}</small></div>)}</div>
          <div className="nx-story-stage-foot"><span>ONE JOURNEY · SIX VIEWS</span><span>{scene.n} / 06</span></div>
        </div>
      </div>
    </section>
  );
}
