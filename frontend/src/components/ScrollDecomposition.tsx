"use client";

import { useEffect, useRef, useState } from "react";

const parts = [
  { id: "01", name: "Navigation", target: "Find the cart entry point", code: 'await page.getByRole("link", { name: "Bag" }).click();', kind: "LOCATE" },
  { id: "02", name: "Product", target: "Confirm the selected item", code: 'await expect(page.getByText("Canvas tote")).toBeVisible();', kind: "ASSERT" },
  { id: "03", name: "Cart action", target: "Trigger the primary interaction", code: 'await page.getByRole("button", { name: "Add to cart" }).click();', kind: "ACT" },
  { id: "04", name: "Cart state", target: "Verify the interface changed", code: 'await expect(page.getByLabel("Cart count")).toHaveText("1");', kind: "VERIFY" },
];

export default function ScrollDecomposition() {
  const root = useRef<HTMLElement | null>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduceMotion.matches) return;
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

  const phase = progress < 0.22 ? 0 : progress < 0.56 ? 1 : progress < 0.84 ? 2 : 3;
  const smooth = (value: number) => { const t = Math.max(0, Math.min(1, value)); return t * t * (3 - 2 * t); };
  const split = smooth((progress - 0.10) / 0.62);
  const assemble = smooth((progress - 0.76) / 0.22);
  const browserTransform = `translate3d(${split * -38 + assemble * 38}px, ${split * -24 + assemble * 24}px, 0) rotateX(${split * 10 - assemble * 10}deg) rotateY(${split * -10 + assemble * 10}deg) scale(${1 - split * .1 + assemble * .1})`;

  return (
    <section className="nx-decompose" ref={root} aria-label="How a website becomes an inspectable browser test">
      <div className="nx-decompose-sticky">
        <div className="nx-decompose-copy">
          <span className="nx-overline">ONE PAGE. A WHOLE TESTING ENGINE.</span>
          <div className="nx-decompose-counter">0{phase + 1} <span>/ 04</span></div>
          <h2>{phase === 0 ? <>Start with<br/><em>the real interface.</em></> : phase === 1 ? <>Separate the<br/><em>moving parts.</em></> : phase === 2 ? <>Give every part<br/><em>a test.</em></> : <>Bring it together<br/><em>as an engine.</em></>}</h2>
          <p>{phase === 0 ? "A website begins as one connected experience. Nexora looks at the same page a user sees." : phase === 1 ? "Navigation, content and controls separate into meaningful pieces, each with a clear purpose." : phase === 2 ? "Each piece gets an inspectable browser action or assertion. These are example snippets, not executed tests." : "The pieces connect into one journey: discover, act, verify and preserve the evidence."}</p>
          <div className="nx-decompose-progress"><span style={{ transform: `scaleX(${progress})` }} /></div>
          <div className="nx-decompose-labels"><span>INTERFACE</span><span>COMPONENTS</span><span>TEST CODE</span></div>
        </div>

        <div className={`nx-decompose-stage nx-phase-${phase}`}>
          <div className="nx-stage-orbit" />
          <div className="nx-stage-browser" style={{ transform: browserTransform, opacity: 1 - split * .48 + assemble * .48 }}>
            <div className="nx-stage-browserbar"><span>● ● ●</span><b>example.store / cart</b><span>↗</span></div>
            <div className="nx-stage-site">
              <div className="nx-stage-nav"><b>northstar</b><span>SHOP &nbsp;&nbsp; JOURNAL &nbsp;&nbsp; BAG (1)</span></div>
              <div className="nx-stage-content">
                <div className="nx-stage-copy"><small>EXAMPLE STORE / CART</small><h3>Everyday<br/>essentials.</h3><p>Thoughtfully made for the everyday.</p><div className="nx-stage-button">Continue to checkout <span>→</span></div></div>
                <div className="nx-stage-image"><div className="nx-stage-tote">n.</div></div>
              </div>
            </div>
          </div>

          {parts.map((part, index) => (
            <article className={`nx-engine-part nx-engine-part-${index + 1}`} key={part.id} style={{ opacity: split, transform: `translate3d(${(index % 2 ? 1 : -1) * split * 42}px, ${(index < 2 ? -1 : 1) * split * 34}px, 0)` }}>
              <span className="nx-engine-part-index">{part.id} / {part.kind}</span>
              <b>{part.name}</b>
              <small>{part.target}</small>
            </article>
          ))}

          <div className="nx-code-stack" style={{ opacity: (() => { const t = Math.max(0, Math.min(1, (progress - .34) / .28)); return t * t * (3 - 2 * t); })() }}>
            <div className="nx-code-stack-head"><span>ILLUSTRATIVE PLAYWRIGHT STEPS</span><b>EXAMPLE CODE</b></div>
            {parts.map((part) => <div className="nx-code-row" key={part.id}><span>{part.id}</span><code>{part.code}</code></div>)}
            <div className="nx-code-stack-foot">Conceptual snippets · not generated from a live website</div>
          </div>

          <div className="nx-engine-core" style={{ opacity: assemble, transform: `translate(-50%, ${(1 - assemble) * 28}px) scale(${.92 + assemble * .08})` }}>
            <span className="nx-engine-core-mark">N</span>
            <b>NEXORA ENGINE</b>
            <div><span>DISCOVER</span><i>→</i><span>ACT</span><i>→</i><span>VERIFY</span><i>→</i><span>EVIDENCE</span></div>
            <small>ONE CONNECTED BROWSER JOURNEY</small>
          </div>
          <div className="nx-stage-caption">ILLUSTRATIVE PRODUCT STORY — ACTUAL TEST RESULTS COME FROM A RUN</div>
        </div>
      </div>
    </section>
  );
}
