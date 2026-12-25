"use client";

import { useEffect, useRef, useState } from "react";

const tests = [
  { id: "T-01", title: "Navigation loads", detail: "Storefront is reachable", status: "PASSED" },
  { id: "T-02", title: "Product is visible", detail: "Canvas tote · $28.00", status: "PASSED" },
  { id: "T-03", title: "Add to cart", detail: "Cart count changes to 1", status: "PASSED" },
  { id: "T-04", title: "Checkout opens", detail: "Checkout route responds", status: "VERIFY" },
];

export default function ScrollDecomposition() {
  const root = useRef<HTMLElement | null>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const update = () => {
      if (!root.current) return;
      const rect = root.current.getBoundingClientRect();
      const distance = Math.max(1, root.current.offsetHeight - window.innerHeight);
      setProgress(Math.max(0, Math.min(1, -rect.top / distance)));
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  const split = Math.max(0, Math.min(1, (progress - 0.18) / 0.48));
  const assemble = Math.max(0, Math.min(1, (progress - 0.72) / 0.25));
  const browserOpacity = 1 - split * 0.82 + assemble * 0.82;
  const cardOpacity = Math.max(0, Math.min(1, (progress - 0.28) / 0.25)) * (1 - assemble * 0.9);

  return (
    <section className="nx-decompose" ref={root} aria-label="How Nexora turns a website into tests">
      <div className="nx-decompose-sticky">
        <div className="nx-decompose-copy">
          <span className="nx-overline">SCROLL TO SEE THE TRANSFORMATION</span>
          <div className="nx-decompose-counter">0{Math.min(3, Math.floor(progress * 3) + 1)} <span>/ 03</span></div>
          <h2>{progress < 0.34 ? <>One interface.<br/><em>Every interaction.</em></> : progress < 0.72 ? <>Broken into<br/><em>testable moments.</em></> : <>From page to<br/><em>proof.</em></>}</h2>
          <p>{progress < 0.34 ? "Nexora starts with the experience your users see. It observes the page as a connected system—not a pile of selectors." : progress < 0.72 ? "The page separates into meaningful actions. Each interaction becomes a clear, inspectable test step." : "Those steps become an executable journey, with outcomes and evidence you can review."}</p>
          <div className="nx-decompose-progress"><span style={{ transform: `scaleX(${progress})` }} /></div>
          <div className="nx-decompose-labels"><span>THE PAGE</span><span>THE TESTS</span><span>THE PROOF</span></div>
        </div>
        <div className="nx-decompose-stage">
          <div className="nx-stage-orbit" />
          <div className="nx-stage-browser" style={{ opacity: browserOpacity, transform: `translate3d(${split * -42 + assemble * 42}px, ${split * -30 + assemble * 30}px, 0) rotateX(${split * 13 - assemble * 13}deg) rotateY(${split * -13 + assemble * 13}deg) scale(${1 - split * .12 + assemble * .12})` }}>
            <div className="nx-stage-browserbar"><span>● ● ●</span><b>northstar.store / cart</b><span>↗</span></div>
            <div className="nx-stage-site">
              <div className="nx-stage-nav"><b>northstar</b><span>SHOP &nbsp;&nbsp; JOURNAL &nbsp;&nbsp; BAG (1)</span></div>
              <div className="nx-stage-content">
                <div className="nx-stage-copy"><small>YOUR CART / 01 ITEM</small><h3>Everyday<br/>essentials.</h3><p>Thoughtfully made for the everyday.</p><div className="nx-stage-button">Continue to checkout <span>→</span></div></div>
                <div className="nx-stage-image"><div className="nx-stage-tote">n.</div></div>
              </div>
            </div>
            <div className="nx-stage-highlight" style={{ opacity: split * .9 }} />
          </div>
          <div className="nx-stage-fragment nx-fragment-nav" style={{ opacity: split, transform: `translate3d(${-split * 100}px, ${-split * 100}px, 0) rotate(-8deg)` }}>01 &nbsp; NAVIGATION</div>
          <div className="nx-stage-fragment nx-fragment-product" style={{ opacity: split, transform: `translate3d(${split * 110}px, ${-split * 35}px, 0) rotate(5deg)` }}>02 &nbsp; PRODUCT</div>
          <div className="nx-stage-fragment nx-fragment-action" style={{ opacity: split, transform: `translate3d(${split * -90}px, ${split * 85}px, 0) rotate(-4deg)` }}>03 &nbsp; PRIMARY ACTION</div>
          <div className="nx-stage-tests" style={{ opacity: cardOpacity, transform: `translate3d(0, ${(1 - cardOpacity) * 45}px, 0) scale(${.94 + cardOpacity * .06})` }}>
            <div className="nx-stage-tests-head"><span>GENERATED TEST PLAN</span><b>4 INTERACTIONS</b></div>
            {tests.map((test, index) => <div className="nx-stage-test" key={test.id} style={{ transitionDelay: `${index * 70}ms` }}><span className="nx-test-id">{test.id}</span><div><b>{test.title}</b><small>{test.detail}</small></div><span className={test.status === "PASSED" ? "nx-test-status" : "nx-test-status pending"}>{test.status === "PASSED" ? "✓" : "…"}</span></div>)}
            <div className="nx-stage-test-footer"><span>Journey mapped from live UI</span><span>↗</span></div>
          </div>
          <div className="nx-stage-caption">A LIVE INTERFACE, DECOMPOSED INTO VERIFIABLE STEPS</div>
        </div>
      </div>
    </section>
  );
}
