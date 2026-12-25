"use client";

import { useEffect, useRef, useState } from "react";

const steps = [
  { id: "01", title: "Open the storefront", detail: "Starting point for the example journey", status: "MAPPED" },
  { id: "02", title: "Add an item to the cart", detail: "Interaction to observe and verify", status: "ACTION" },
  { id: "03", title: "Check the cart update", detail: "Expected change in the interface", status: "ASSERT" },
  { id: "04", title: "Continue to checkout", detail: "Next route in the user journey", status: "NEXT" },
];

export default function ScrollDecomposition() {
  const root = useRef<HTMLElement | null>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduceMotion.matches) {
      setProgress(0);
      return;
    }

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
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  const split = Math.max(0, Math.min(1, (progress - 0.18) / 0.48));
  const assemble = Math.max(0, Math.min(1, (progress - 0.72) / 0.25));
  const browserOpacity = 1 - split * 0.82 + assemble * 0.82;
  const cardOpacity = Math.max(0, Math.min(1, (progress - 0.28) / 0.25)) * (1 - assemble * 0.9);

  return (
    <section className="nx-decompose" ref={root} aria-label="Illustration of a website being mapped into test steps">
      <div className="nx-decompose-sticky">
        <div className="nx-decompose-copy">
          <span className="nx-overline">SCROLL TO EXPLORE THE IDEA</span>
          <div className="nx-decompose-counter">0{Math.min(3, Math.floor(progress * 3) + 1)} <span>/ 03</span></div>
          <h2>{progress < 0.34 ? <>Start with<br/><em>the experience.</em></> : progress < 0.72 ? <>Find the<br/><em>meaningful actions.</em></> : <>Shape a journey<br/><em>you can verify.</em></>}</h2>
          <p>{progress < 0.34 ? "A user sees one connected interface. A useful test begins by understanding the journey through it." : progress < 0.72 ? "Navigation, content and controls become distinct actions—with a purpose and an expected outcome." : "Turn those actions into a test plan. Run it against the real site, then inspect the evidence and result."}</p>
          <div className="nx-decompose-progress"><span style={{ transform: `scaleX(${progress})` }} /></div>
          <div className="nx-decompose-labels"><span>THE EXPERIENCE</span><span>THE ACTIONS</span><span>THE PLAN</span></div>
        </div>
        <div className="nx-decompose-stage">
          <div className="nx-stage-orbit" />
          <div className="nx-stage-browser" style={{ opacity: browserOpacity, transform: `translate3d(${split * -42 + assemble * 42}px, ${split * -30 + assemble * 30}px, 0) rotateX(${split * 13 - assemble * 13}deg) rotateY(${split * -13 + assemble * 13}deg) scale(${1 - split * .12 + assemble * .12})` }}>
            <div className="nx-stage-browserbar"><span>● ● ●</span><b>example.store / cart</b><span>↗</span></div>
            <div className="nx-stage-site">
              <div className="nx-stage-nav"><b>northstar</b><span>SHOP &nbsp;&nbsp; JOURNAL &nbsp;&nbsp; BAG (1)</span></div>
              <div className="nx-stage-content">
                <div className="nx-stage-copy"><small>EXAMPLE STORE / CART</small><h3>Everyday<br/>essentials.</h3><p>Thoughtfully made for the everyday.</p><div className="nx-stage-button">Continue to checkout <span>→</span></div></div>
                <div className="nx-stage-image"><div className="nx-stage-tote">n.</div></div>
              </div>
            </div>
            <div className="nx-stage-highlight" style={{ opacity: split * .9 }} />
          </div>
          <div className="nx-stage-fragment nx-fragment-nav" style={{ opacity: split, transform: `translate3d(${-split * 100}px, ${-split * 100}px, 0) rotate(-8deg)` }}>01 &nbsp; NAVIGATION</div>
          <div className="nx-stage-fragment nx-fragment-product" style={{ opacity: split, transform: `translate3d(${split * 110}px, ${-split * 35}px, 0) rotate(5deg)` }}>02 &nbsp; PRODUCT CONTENT</div>
          <div className="nx-stage-fragment nx-fragment-action" style={{ opacity: split, transform: `translate3d(${split * -90}px, ${split * 85}px, 0) rotate(-4deg)` }}>03 &nbsp; USER ACTION</div>
          <div className="nx-stage-tests" style={{ opacity: cardOpacity, transform: `translate3d(0, ${(1 - cardOpacity) * 45}px, 0) scale(${.94 + cardOpacity * .06})` }}>
            <div className="nx-stage-tests-head"><span>ILLUSTRATIVE TEST PLAN</span><b>4 JOURNEY STEPS</b></div>
            {steps.map((step) => <div className="nx-stage-test" key={step.id}><span className="nx-test-id">{step.id}</span><div><b>{step.title}</b><small>{step.detail}</small></div><span className="nx-test-label">{step.status}</span></div>)}
            <div className="nx-stage-test-footer"><span>Example only · no test has been run</span><span>↗</span></div>
          </div>
          <div className="nx-stage-caption">CONCEPTUAL VIEW — ACTUAL RESULTS COME FROM A RUN</div>
        </div>
      </div>
    </section>
  );
}
