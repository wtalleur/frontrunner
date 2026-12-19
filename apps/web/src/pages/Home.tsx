import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  EVENT_SIGNAL_KEYS,
  EVENT_SIGNALS,
  PARCEL_FIELDS,
  SOURCE_KEYS,
  SOURCES,
  TRADES,
} from "@frontrunner/shared";
import { DEMO_PLAYS, recipeOf, type DemoPlay } from "../components/home/demo";
import { SignalScene } from "../components/home/SignalScene";
import { loginUrl } from "../lib/api";
import { PlanCards } from "./Billing";
import "./home.css";

const FIT_FIELDS = Object.values(PARCEL_FIELDS);

const PACK_LABEL: Record<string, string> = {
  storm: "Storm pack",
  solar: "Solar pack",
  outdoor: "Outdoor pack",
  bids: "Public bids",
};

const SOURCE_KIND: Record<string, string> = {
  realtime_feed: "Real-time feed",
  bulk_dataset: "Bulk dataset",
  local_portal: "Local records",
  public_filing: "Public filings",
  paid: "Licensed",
};

const GUARDRAILS = [
  {
    title: "No targeting on protected traits",
    body: "Plays can only filter on an allow-list of property facts, like roof age and lot size. Race, religion, family status and the like can't be used, by construction.",
  },
  {
    title: "Mail and door-knocking first",
    body: "Postcards and door-knock routes are the default channels. There is no bulk texting and no autodialer.",
  },
  {
    title: "Call lists are scrubbed",
    body: "Numbers on national or state Do Not Call lists and known litigators are removed before a call list is built. An opt-out blocks every channel.",
  },
  {
    title: "Every signal has a source",
    body: "Each record keeps where it came from and when it was fetched, so you can show a homeowner exactly why you're at their door.",
  },
  {
    title: "Openers cite facts, not fear",
    body: "AI-written openers quote the signals that fired and their public source. They are written to inform, never to scare.",
  },
  {
    title: "Owners stay hidden until you unlock",
    body: "Previews blur owner names on the server, not only on screen. One credit unlocks one household's contacts.",
  },
];

const FAQ = [
  {
    q: "Are these shared leads?",
    a: "No. Frontrunner doesn't buy or resell form fills. It reads public signals, such as a hail report or a recent sale, and shows you the households they point to, usually before the homeowner has started looking.",
  },
  {
    q: "Do I need an account to try it?",
    a: "No. Pick a play and type a ZIP code in the Signal Explorer to see the count, the map and the top households. Owner names are blurred until you create a free account.",
  },
  {
    q: "Where does the data come from?",
    a: "Public and licensed sources. Live today: National Weather Service alerts, Storm Prediction Center storm reports, wildfire perimeters, the USGS earthquake feed, building permits and new business licenses from the first cities, and E-Rate bid requests from schools and libraries. Parcel records, more cities and county sales are being added. The data sources page shows what is live and when each last synced.",
  },
  {
    q: "What is a credit?",
    a: "One credit unlocks the owner and contact details for one household. The Free plan includes 10 a month, so you can test a play on real doors before paying.",
  },
  {
    q: "How can I contact the households?",
    a: "By postcard or at the door by default. Call lists are scrubbed against Do Not Call lists first. Frontrunner doesn't send bulk texts or run an autodialer.",
  },
  {
    q: "Which trades is it built for?",
    a: "Any business that sells to households. Roofing, restoration, solar and outdoor services have ready-made plays today, and the Pro plan lets you build your own. IT, networking and telecom sellers get the open bids list instead: schools and libraries that have published a request.",
  },
  {
    q: "What are open bids?",
    a: "Requests that a buyer has published and is legally taking bids on. The first source is the FCC's E-Rate program: every school and library that wants funded internet service, Wi-Fi or network gear posts a Form 470 and waits at least 28 days before choosing a vendor. Frontrunner lists the ones still open, with what they want, the deadline and the filing itself.",
  },
];

export function Home() {
  const [active, setActive] = useState(0);
  const play = DEMO_PLAYS[active]!;

  return (
    <div className="home">
      <Hero play={play} active={active} onPick={setActive} />
      <SignalStrip />
      <Compare />
      <Plays play={play} active={active} onPick={setActive} />
      <Signals />
      <OpenBids />
      <Trades />
      <Guardrails />
      <PricingTeaser />
      <Questions />
      <FinalCta />
    </div>
  );
}

function Hero({
  play,
  active,
  onPick,
}: {
  play: DemoPlay;
  active: number;
  onPick: (i: number) => void;
}) {
  return (
    <section className="hero">
      <div className="hero-inner">
        <div className="hero-copy">
          <p className="hero-badge">
            <span className="live-dot" /> Signal-based lead generation for home services
          </p>
          <h1>
            Know which homes need you <em>before they start looking.</em>
          </h1>
          <p className="hero-lede">
            Frontrunner joins storms, permits, home sales and solar potential to every property,
            then shows you which households need you now, why, and how to reach them.
          </p>
          <AreaForm active={active} onPick={onPick} idPrefix="hero" />
          <dl className="hero-facts">
            <div>
              <dt>5 min</dt>
              <dd>between weather alert syncs</dd>
            </div>
            <div>
              <dt>{EVENT_SIGNAL_KEYS.length}</dt>
              <dd>event signals watched</dd>
            </div>
            <div>
              <dt>{FIT_FIELDS.length}</dt>
              <dd>property fit signals</dd>
            </div>
          </dl>
        </div>

        <div className="hero-demo" aria-label="Example result">
          <div className="window">
            <div className="window-bar">
              <span className="window-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span className="window-title">Signal Explorer</span>
              <span className="window-area">
                {play.area} · {play.zip}
              </span>
            </div>
            <div className="window-body">
              <SignalScene overlay={play.overlay} topScore={play.house.score} />
              <div className="scene-label" key={`l-${play.template.slug}`}>
                <span className="swatch" /> {play.overlayLabel}
              </div>
              <div className="scene-count" key={`c-${play.template.slug}`}>
                <strong>{play.count}</strong>
                <span>{play.countReason}</span>
              </div>
              <HouseCard play={play} className="scene-house-card" key={play.template.slug} />
            </div>
          </div>
          <p className="demo-note">Example result. Run it on your own ZIP code to see live data.</p>
        </div>
      </div>
    </section>
  );
}

/** "Pick your trade, type your ZIP": deep-links into the Explorer with both filled in. */
function AreaForm({
  active,
  onPick,
  idPrefix,
}: {
  active: number;
  onPick: (i: number) => void;
  idPrefix: string;
}) {
  const navigate = useNavigate();
  const [zip, setZip] = useState("");
  const [error, setError] = useState<string | null>(null);
  const play = DEMO_PLAYS[active]!;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const value = zip.trim();
    if (value && !/^\d{5}$/.test(value)) return setError("Enter a 5-digit ZIP code");
    const params = new URLSearchParams({ play: play.template.slug });
    if (value) params.set("zip", value);
    void navigate(`/explorer?${params}`);
  }

  return (
    <form className="area-picker" onSubmit={onSubmit} noValidate>
      <div className="trade-tabs" role="radiogroup" aria-label="Your trade">
        {DEMO_PLAYS.map((p, i) => (
          <button
            key={p.template.slug}
            type="button"
            role="radio"
            aria-checked={i === active}
            className={i === active ? "active" : ""}
            onClick={() => onPick(i)}
          >
            {p.trade}
          </button>
        ))}
      </div>
      <div className="zip-row">
        <label htmlFor={`${idPrefix}-zip`} className="sr-only">
          ZIP code
        </label>
        <input
          id={`${idPrefix}-zip`}
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={5}
          placeholder={`Your ZIP code, e.g. ${play.zip}`}
          value={zip}
          onChange={(e) => {
            setZip(e.target.value);
            setError(null);
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${idPrefix}-zip-error` : undefined}
        />
        <button type="submit" className="button accent">
          See the demand <Arrow />
        </button>
      </div>
      {error ? (
        <p className="area-hint error" id={`${idPrefix}-zip-error`} role="alert">
          {error}
        </p>
      ) : (
        <p className="area-hint">No signup needed. Owner names unlock with a free account.</p>
      )}
    </form>
  );
}

function HouseCard({ play, className = "" }: { play: DemoPlay; className?: string }) {
  const { house } = play;
  return (
    <article className={`house-card ${className}`}>
      <header>
        <span className="house-score">{house.score}</span>
        <div>
          <strong>{house.address}</strong>
          <span>
            {play.area} {play.zip} · Built {house.built}
          </span>
        </div>
      </header>
      <p className="house-why">Why this house</p>
      <ul>
        {house.reasons.map((r) => (
          <li key={r.label}>
            <span className="tick" aria-hidden="true" />
            <span className="reason">
              <b>{r.label}</b> {r.detail}
            </span>
            <span className="source">{r.source}</span>
          </li>
        ))}
      </ul>
      <footer>
        <span className="owner-blur" aria-hidden="true">
          Jordan Whitfield
        </span>
        <span className="owner-lock">Owner unlocks with 1 credit</span>
      </footer>
    </article>
  );
}

function SignalStrip() {
  const labels = EVENT_SIGNAL_KEYS.map((k) => EVENT_SIGNALS[k].label);
  const fit = FIT_FIELDS.map((f) => f.label);
  const items = labels.flatMap((l, i) => (fit[i] ? [l, fit[i]] : [l]));
  return (
    <div className="strip" aria-hidden="true">
      <div className="strip-track">
        {[...items, ...items].map((label, i) => (
          <span key={i}>{label}</span>
        ))}
      </div>
    </div>
  );
}

function Compare() {
  return (
    <section className="section">
      <Reveal className="section-head">
        <p className="kicker">Why Frontrunner</p>
        <h2>
          Everyone in town sees the same hail map. <span>You see the houses.</span>
        </h2>
        <p>
          Shared leads arrive after the homeowner has already called three companies. Frontrunner
          starts from what just happened to the property, so you are the first knock, not the fifth
          quote.
        </p>
      </Reveal>
      <Reveal className="compare">
        <div className="compare-card">
          <h3>The usual way</h3>
          <ul className="x-list">
            <li>Leads sold to several competitors at once</li>
            <li>A storm map with no owners, roof ages or priorities</li>
            <li>Reps knock every door on the street</li>
            <li>You hear about demand after the search has started</li>
            <li>No answer when the homeowner asks "why me?"</li>
          </ul>
        </div>
        <div className="compare-card good">
          <h3>With Frontrunner</h3>
          <ul className="check-list">
            <li>Households found from public signals, not resold form fills</li>
            <li>Every home scored on the event and on how well it fits your trade</li>
            <li>A ranked list and a map, so reps knock the right doors first</li>
            <li>Real-time alerts when something happens in your ZIP codes</li>
            <li>A reason and a source on every lead</li>
          </ul>
        </div>
      </Reveal>
    </section>
  );
}

function Plays({
  play,
  active,
  onPick,
}: {
  play: DemoPlay;
  active: number;
  onPick: (i: number) => void;
}) {
  const recipe = recipeOf(play.template);
  return (
    <section className="section section-tint" id="how-it-works">
      <Reveal className="section-head">
        <p className="kicker">How it works</p>
        <h2>
          Pick a play. <span>See the homes, the reason and the first line.</span>
        </h2>
      </Reveal>
      <Reveal>
        <div className="play-tabs" role="tablist" aria-label="Plays">
          {DEMO_PLAYS.map((p, i) => (
            <button
              key={p.template.slug}
              type="button"
              role="tab"
              aria-selected={i === active}
              className={i === active ? "active" : ""}
              onClick={() => onPick(i)}
            >
              {p.template.name}
            </button>
          ))}
        </div>
        <div className="steps" key={play.template.slug}>
          <article className="step">
            <p className="step-num">01</p>
            <h3>Pick a play</h3>
            <p>{play.template.description}</p>
            <div className="recipe">
              {recipe.map((r) => (
                <span key={r.text} className={`rule ${r.kind}`}>
                  <i>{r.kind === "event" ? "Event" : "Fit"}</i>
                  {r.text}
                </span>
              ))}
            </div>
            <p className="step-foot">These are the play's actual filters.</p>
          </article>
          <article className="step">
            <p className="step-num">02</p>
            <h3>See why each house</h3>
            <p>
              Every household gets a score and the signals that fired, each with its public source.
            </p>
            <HouseCard play={play} />
          </article>
          <article className="step">
            <p className="step-num">03</p>
            <h3>Reach out with a reason</h3>
            <p>An opener is written for each home, citing the facts that made it a match.</p>
            <div className="opener">
              <p className="opener-label">
                <Spark /> AI opener
              </p>
              <blockquote>{play.opener}</blockquote>
              <div className="channels">
                <span>Postcard</span>
                <span>Door-knock route</span>
                <span>Scrubbed call list</span>
              </div>
            </div>
          </article>
        </div>
        <p className="steps-cta">
          <Link className="button primary" to={`/explorer?play=${play.template.slug}`}>
            Run “{play.template.name}” on your area <Arrow />
          </Link>
          <span>Homes and openers above are examples.</span>
        </p>
      </Reveal>
    </section>
  );
}

function Signals() {
  return (
    <section className="section section-dark" id="signals">
      <Reveal className="section-head">
        <p className="kicker">The signal graph</p>
        <h2>
          Every signal joins to a property. <span>Every lead shows its work.</span>
        </h2>
        <p>
          Event signals say something just happened near a home. Fit signals say the home is a
          strong candidate either way. A play combines both.
        </p>
      </Reveal>
      <Reveal className="signal-grid">
        <div className="signal-card">
          <h3>
            Event signals <span>something just happened</span>
          </h3>
          <ul className="signal-list">
            {EVENT_SIGNAL_KEYS.map((k) => (
              <li key={k}>
                <b>{EVENT_SIGNALS[k].label}</b>
                <span>{EVENT_SIGNALS[k].description}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="signal-card">
          <h3>
            Fit signals <span>the home is a match</span>
          </h3>
          <div className="fit-chips">
            {FIT_FIELDS.map((f) => (
              <span key={f.label}>{f.label}</span>
            ))}
          </div>
          <h3 className="sources-title">
            Sources <span>attributed on every record</span>
          </h3>
          <ul className="source-list">
            {SOURCE_KEYS.map((k) => (
              <li key={k}>
                <span className={SOURCES[k].implemented ? "status live" : "status"}>
                  {SOURCES[k].implemented ? "Live" : "Planned"}
                </span>
                <b>{SOURCES[k].name}</b>
                <span>{SOURCE_KIND[SOURCES[k].kind]}</span>
              </li>
            ))}
          </ul>
          <Link to="/sources" className="text-link">
            See live sync status <Arrow />
          </Link>
        </div>
      </Reveal>
    </section>
  );
}

function OpenBids() {
  return (
    <section className="section section-tint" id="open-bids">
      <Reveal className="section-head">
        <p className="kicker">Open bids</p>
        <h2>
          Some buyers don't need finding. <span>They have already asked.</span>
        </h2>
        <p>
          Schools and libraries must post a public request before they buy internet service, Wi-Fi
          or network gear with federal E-Rate funding, then wait at least 28 days before picking a
          vendor. Frontrunner reads every request and lists the ones still open.
        </p>
      </Reveal>
      <Reveal className="compare">
        <div className="compare-card good">
          <h3>What each request shows</h3>
          <ul className="check-list">
            <li>Who is buying: the district or library, its size and its state</li>
            <li>What they want, line by line, down to quantities and preferred makes</li>
            <li>The date their bid window closes</li>
            <li>The filing and the RFP, on the publisher's own site</li>
            <li>The named contact on the request, with a free account</li>
          </ul>
        </div>
        <div className="compare-card">
          <h3>Who it's for</h3>
          <p className="bids-for">
            Internet providers, network integrators, cabling and low-voltage contractors, and
            managed Wi-Fi sellers. Filter by state and by what you sell, and work the requests that
            close soonest first.
          </p>
          <Link className="button primary" to="/bids">
            See open bids <Arrow />
          </Link>
        </div>
      </Reveal>
    </section>
  );
}

function Trades() {
  return (
    <section className="section" id="trades">
      <Reveal className="section-head">
        <p className="kicker">Who it's for</p>
        <h2>
          Built for local sellers. <span>One model, every trade.</span>
        </h2>
      </Reveal>
      <Reveal className="trade-grid">
        {TRADES.map((t) => (
          <div key={t.key} className="trade">
            <strong>{t.label}</strong>
            {t.launchPack && <span>{PACK_LABEL[t.launchPack]}</span>}
          </div>
        ))}
      </Reveal>
    </section>
  );
}

function Guardrails() {
  return (
    <section className="section section-tint" id="guardrails">
      <Reveal className="section-head">
        <p className="kicker">Guardrails</p>
        <h2>
          Outreach you can stand behind. <span>The rules are built into the product.</span>
        </h2>
      </Reveal>
      <Reveal className="guard-grid">
        {GUARDRAILS.map((g) => (
          <article key={g.title} className="guard">
            <Shield />
            <h3>{g.title}</h3>
            <p>{g.body}</p>
          </article>
        ))}
      </Reveal>
    </section>
  );
}

function PricingTeaser() {
  return (
    <section className="section" id="pricing">
      <Reveal className="section-head">
        <p className="kicker">Pricing</p>
        <h2>
          One won job pays for a year. <span>Start free, upgrade when it's finding you work.</span>
        </h2>
        <p>
          Priced on the ZIP codes you watch and the households you unlock, so the same plan works
          for a roofer, a solar team and a lawn crew.
        </p>
      </Reveal>
      <Reveal>
        <PlanCards />
      </Reveal>
    </section>
  );
}

function Questions() {
  return (
    <section className="section section-tint" id="faq">
      <div className="faq">
        <Reveal className="section-head">
          <p className="kicker">Questions</p>
          <h2>Before you ask</h2>
          <p>What Frontrunner is, where the data comes from and how to start.</p>
        </Reveal>
        <Reveal className="faq-list">
          {FAQ.map((item, i) => (
            <details key={item.q} open={i === 0}>
              <summary>{item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </Reveal>
      </div>
    </section>
  );
}

function FinalCta() {
  const [active, setActive] = useState(0);
  return (
    <section className="final">
      <Reveal className="final-inner">
        <h2>
          What's happening on your streets <em>this week?</em>
        </h2>
        <p>Pick your trade, type your ZIP code and see the households that need you now.</p>
        <AreaForm active={active} onPick={setActive} idPrefix="final" />
        <p className="final-alt">
          Or <a href={loginUrl({ screen: "sign-up" })}>create a free account</a> to unlock owners
          and get tomorrow's matches.
        </p>
      </Reveal>
    </section>
  );
}

/** Fades content up the first time it scrolls into view. */
function Reveal({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return setShown(true);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setShown(true);
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref} className={`reveal${shown ? " shown" : ""} ${className}`}>
      {children}
    </div>
  );
}

function Arrow() {
  return (
    <svg className="arrow" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path
        d="M3 8h10M9 4l4 4-4 4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Spark() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
      <path d="M8 1l1.6 4.4L14 7l-4.4 1.6L8 13l-1.6-4.4L2 7l4.4-1.6z" fill="currentColor" />
    </svg>
  );
}

function Shield() {
  return (
    <svg className="shield" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
      <path
        d="M10 2l6 2.2v5c0 3.8-2.5 6.9-6 8.3-3.5-1.4-6-4.5-6-8.3v-5z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M7.2 10.2l2 2 3.7-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
