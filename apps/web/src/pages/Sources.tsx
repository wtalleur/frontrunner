import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";

export function Sources() {
  const sources = useQuery({
    queryKey: ["sources"],
    queryFn: api.sources,
    refetchInterval: 60_000,
  });

  return (
    <section className="page page-wide">
      <header className="page-head">
        <p className="kicker">Data sources</p>
        <h1>Every signal shows its source.</h1>
        <p className="lede">
          Property signals join to a parcel; bid requests name the organization that is buying. Live
          sources sync on a schedule. This page shows what is connected today and when each last
          ran.
        </p>
      </header>
      {sources.isError && <p className="error">{sources.error.message}</p>}
      <table className="households">
        <thead>
          <tr>
            <th>Source</th>
            <th>Type</th>
            <th>Status</th>
            <th>Last sync</th>
            <th>Rows</th>
          </tr>
        </thead>
        <tbody>
          {sources.data?.map((s) => (
            <tr key={s.key}>
              <td>
                {s.name}
                <div className="muted">{s.attribution}</div>
              </td>
              <td>{s.kind.replaceAll("_", " ")}</td>
              <td>
                {!s.implemented ? (
                  <span className="chip">Planned</span>
                ) : (
                  <span className={`chip status-${s.lastStatus ?? "pending"}`}>
                    {s.lastStatus ?? "Pending"}
                  </span>
                )}
              </td>
              <td>{s.lastSyncAt ? new Date(s.lastSyncAt).toLocaleString() : "—"}</td>
              <td>{s.lastRowCount ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
