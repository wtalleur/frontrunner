import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { EVENT_SIGNALS, getPlayTemplate, type PlayArea } from "@frontrunner/shared";
import { SignalMap } from "../components/SignalMap";
import { api, type PlayRunResult } from "../lib/api";
import { parseZipArea } from "../lib/area";

export function Explorer() {
  const templates = useQuery({ queryKey: ["templates"], queryFn: api.templates });
  // Marketing pages deep-link here with the play and area filled in: /explorer?play=…&zip=…
  const [params] = useSearchParams();
  const linkedPlay = getPlayTemplate(params.get("play") ?? "")?.slug;
  const linkedZip = params.get("zip");
  const [slug, setSlug] = useState(linkedPlay ?? "storm-response");
  const [zipInput, setZipInput] = useState(linkedZip ?? "74012, 74133, 74137");
  const [areaError, setAreaError] = useState<string | null>(null);

  const run = useMutation({
    mutationFn: ({ slug, area }: { slug: string; area: PlayArea }) => api.runTemplate(slug, area),
  });

  // A link that names an area shows a result, not a form: run it once on arrival.
  const autoRan = useRef(false);
  const { mutate } = run;
  useEffect(() => {
    if (autoRan.current || !linkedZip) return;
    autoRan.current = true;
    const area = parseZipArea(linkedZip);
    if (typeof area === "string") setAreaError(area);
    else mutate({ slug: linkedPlay ?? "storm-response", area });
  }, [linkedPlay, linkedZip, mutate]);

  const selected = templates.data?.find((t) => t.slug === slug);
  const result: PlayRunResult | undefined = run.data;

  const bbox = useMemo(() => boundsOf(result), [result]);
  const events = useQuery({
    queryKey: ["events", bbox],
    queryFn: () => api.events(bbox!),
    enabled: Boolean(bbox && selected?.definition.events?.length),
  });

  function onRun(e: React.FormEvent) {
    e.preventDefault();
    const area = parseZipArea(zipInput);
    if (typeof area === "string") return setAreaError(area);
    setAreaError(null);
    run.mutate({ slug, area });
  }

  return (
    <div className="explorer">
      <aside className="panel">
        <h2>Pick a play</h2>
        {templates.isPending && <p className="muted">Loading plays…</p>}
        {templates.isError && (
          <p className="error">Could not load plays: {templates.error.message}</p>
        )}
        <div className="templates">
          {templates.data?.map((t) => (
            <button
              key={t.slug}
              type="button"
              className={`template ${t.slug === slug ? "active" : ""}`}
              onClick={() => setSlug(t.slug)}
            >
              <strong>{t.name}</strong>
              <span>{t.description}</span>
            </button>
          ))}
        </div>

        <form onSubmit={onRun} className="area-form">
          <label htmlFor="zips">ZIP codes</label>
          <input id="zips" value={zipInput} onChange={(e) => setZipInput(e.target.value)} />
          {areaError && <p className="error">{areaError}</p>}
          <button className="button primary" type="submit" disabled={run.isPending}>
            {run.isPending ? "Running…" : "Run play"}
          </button>
        </form>
      </aside>

      <section className="results">
        <SignalMap households={result?.households ?? []} events={events.data} />
        {run.isError && <p className="error">{run.error.message}</p>}
        {result && (
          <>
            <p className="summary">
              <strong>{result.total.toLocaleString()}</strong> households match
              {selected ? ` "${selected.name}"` : ""}. Showing the top {result.households.length};
              owner names unlock with an account.
            </p>
            <table className="households">
              <thead>
                <tr>
                  <th>Score</th>
                  <th>Address</th>
                  <th>Owner</th>
                  <th>Built</th>
                  <th>Signals</th>
                </tr>
              </thead>
              <tbody>
                {result.households.map((h) => (
                  <tr key={h.parcelId}>
                    <td>
                      <span className="score">{h.score}</span>
                    </td>
                    <td>
                      {h.address}
                      <div className="muted">
                        {h.city}, {h.state} {h.zip}
                      </div>
                    </td>
                    <td className="blurred">{h.owner ?? "—"}</td>
                    <td>{h.yearBuilt ?? "—"}</td>
                    <td>
                      {h.reasons.length === 0 && <span className="muted">Fit</span>}
                      {h.reasons.map((r) => (
                        <span key={r.signal} className="chip">
                          {EVENT_SIGNALS[r.signal].label} · {r.daysAgo}d ago
                        </span>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </section>
    </div>
  );
}

function boundsOf(result: PlayRunResult | undefined): [number, number, number, number] | null {
  if (!result?.households.length) return null;
  const lats = result.households.map((h) => h.location.lat);
  const lngs = result.households.map((h) => h.location.lng);
  const pad = 0.05;
  return [
    Math.min(...lngs) - pad,
    Math.min(...lats) - pad,
    Math.max(...lngs) + pad,
    Math.max(...lats) + pad,
  ];
}
