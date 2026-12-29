import Link from "next/link";
import ScrollDecomposition from "../components/ScrollDecomposition";
import HeroStory from "../components/HeroStory";

const capabilities = [
  { number: "01", title: "Describe the journey", body: "Write the outcome in plain language. No brittle scripts or selector maintenance to get started." },
  { number: "02", title: "Let the browser work", body: "Nexora navigates the real interface, observes what changes, and records the journey as it happens." },
  { number: "03", title: "Review the evidence", body: "Inspect steps, screenshots, recoveries and a transparent result before you ship." },
];

export default function Home() {
  return (
    <main className="nx-site">
      <nav className="nx-site-nav" aria-label="Main navigation">
        <Link className="nx-site-logo" href="/">Nexora<span>.</span></Link>
        <div className="nx-site-nav-links"><a href="#product">Product</a><a href="#workflow">How it works</a><a href="#principles">Why Nexora</a></div>
        <Link className="nx-site-nav-cta" href="/workspace/">Open workspace <span aria-hidden="true">↗</span></Link>
      </nav>

      <section className="nx-hero">
        <div className="nx-hero-copy">
          <div className="nx-overline"><span className="nx-live-dot" /> BROWSER QA, MADE VISIBLE</div>
          <h1>Ship with confidence.<br/><em>Not crossed fingers.</em></h1>
          <p className="nx-hero-lede">Your browser QA teammate. Describe a user journey, let Nexora explore it, and get a clear record of what actually happened.</p>
          <div className="nx-hero-actions"><Link className="nx-primary-cta" href="/workspace/">Start testing <span aria-hidden="true">↗</span></Link><a className="nx-text-cta" href="#workflow">See how it works <span aria-hidden="true">↓</span></a></div>
          <div className="nx-hero-capabilities" aria-label="Nexora capabilities"><span><i>01</i> Natural-language goals</span><span><i>02</i> Real browser journeys</span><span><i>03</i> Evidence-led results</span></div>
          <div className="nx-hero-proof"><span className="nx-proof-mark">◎</span><span>Plain-language journeys</span><i/><span>Inspectable steps</span><i/><span>Evidence to review</span></div>
        </div>
        <div className="nx-hero-visual" aria-label="Illustration of an autonomous browser test with recorded evidence">
          <div className="nx-visual-top"><span><b/> PRODUCT PREVIEW</span><span className="nx-visual-status">ILLUSTRATIVE · NOT A LIVE RUN</span></div>
          <div className="nx-hero-session"><div className="nx-session-orb"><span/></div><div className="nx-session-copy"><b>Journey intelligence</b><small>From plain-language intent to verifiable browser steps</small></div><div className="nx-session-meta"><span>4</span><small>CHECKPOINTS</small></div><div className="nx-session-meta"><span>1</span><small>USER FLOW</small></div></div>
          <div className="nx-browser">
            <div className="nx-browser-bar"><span>◦ &nbsp;◦ &nbsp;◦</span><div>demo.store / checkout</div><span>↗</span></div>
            <div className="nx-store">
              <div className="nx-store-nav"><b>northstar</b><span>SHOP &nbsp; JOURNAL &nbsp; BAG (1)</span></div>
              <div className="nx-store-body"><div><small>YOUR CART / 01 ITEM</small><h3>Everyday<br/>essentials.</h3><p>Thoughtfully made for the everyday.</p><div className="nx-product-line"><span>Canvas tote</span><b>$28.00</b></div><div className="nx-checkout">Continue to checkout <span>→</span></div></div><div className="nx-product-art"><div className="nx-tote"><span>n.</span></div></div></div>
            </div>
          </div>
          <div className="nx-agent-card"><div className="nx-agent-heading"><span className="nx-agent-icon">✳</span><span><b>Browser agent</b><small>Checkout journey</small></span><span className="nx-agent-running">EXAMPLE</span></div><div className="nx-agent-step"><span>01</span><div><b>Open the storefront</b><small>Example browser action</small></div><time>STEP</time></div><div className="nx-agent-step"><span>02</span><div><b>Add an item to the cart</b><small>Example interaction to verify</small></div><time>STEP</time></div><div className="nx-agent-step"><span>03</span><div><b>Continue to checkout</b><small>Example expected journey</small></div><time>STEP</time></div><div className="nx-agent-footer"><span>Illustrative interface — not a live run</span><span>•••</span></div></div>
          <div className="nx-visual-index">01 — ILLUSTRATIVE BROWSER JOURNEY</div>
          <div className="nx-hero-evidence"><span className="nx-evidence-check">✓</span><div><b>Every action leaves a trail</b><small>Steps · screenshots · assertions · outcome</small></div><span className="nx-evidence-arrow">↗</span></div>
        </div>
        <div className="nx-hero-bottom"><span>QUALITY THAT MOVES AT PRODUCT SPEED</span><span>EXPLORE &nbsp; / &nbsp; VERIFY &nbsp; / &nbsp; UNDERSTAND</span></div>
      </section>

      <HeroStory />

      <section className="nx-strip" id="product"><div><span className="nx-strip-number">01 / THE IDEA</span><h2>Testing should follow<br/>the user, not the script.</h2></div><p>Modern interfaces change constantly. Nexora is built around the thing that matters: whether a real user can complete the journey you care about. It turns a plain-language goal into browser activity you can inspect—not a black-box green check.</p></section>

      <ScrollDecomposition />

      <section className="nx-workflow" id="workflow"><div className="nx-section-heading"><div><span className="nx-overline">A CLEARER WAY TO VERIFY</span><h2>From intention<br/>to evidence.</h2></div><p>One focused workflow. A visible trail from the request to the result.</p></div><div className="nx-steps">{capabilities.map(item => <article className="nx-step" key={item.number}><span className="nx-step-number">{item.number}</span><div className="nx-step-rule"/><h3>{item.title}</h3><p>{item.body}</p></article>)}</div></section>

      <section className="nx-principles" id="principles"><div className="nx-principles-intro"><span className="nx-overline">BUILT FOR TRUST</span><h2>Automation is useful.<br/><em>Proof is essential.</em></h2><p>Nexora keeps the work visible, so teams can understand the outcome instead of blindly trusting a status badge.</p><Link href="/workspace/" className="nx-inline-link">Explore the workspace <span>↗</span></Link></div><div className="nx-principle-list"><article><span> A / 01</span><div><h3>See what happened</h3><p>Follow the browser steps and inspect captured screenshots from the run.</p></div><b>↗</b></article><article><span> B / 02</span><div><h3>Keep judgment grounded</h3><p>Results distinguish confirmed outcomes from cases that need human validation.</p></div><b>↗</b></article><article><span> C / 03</span><div><h3>Recover with context</h3><p>Review recovery actions and the evidence around them—not just the final status.</p></div><b>↗</b></article></div></section>

      <section className="nx-final-cta"><span className="nx-overline">YOUR NEXT TEST STARTS HERE</span><h2>Make the next release<br/><em>one you can trust.</em></h2><p>Bring a user journey. Explore it, then inspect what happened.</p><Link href="/workspace/" className="nx-primary-cta">Open Nexora workspace <span>↗</span></Link></section>
      <footer className="nx-footer"><Link className="nx-site-logo" href="/">Nexora<span>.</span></Link><span>Autonomous quality engineering</span><div><a href="#product">Product</a><a href="#workflow">How it works</a><Link href="/workspace/">Workspace ↗</Link></div><small>© {new Date().getFullYear()} Nexora</small></footer>
    </main>
  );
}