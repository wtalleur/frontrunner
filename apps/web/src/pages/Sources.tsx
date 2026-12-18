import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";

export function Sources() {
  const sources = useQuery({
    queryKey: ["sources"],
    queryFn: api.sources,
    refetchInterval: 60_000,
  });

  return (
    <section className="page">
      <h1>Data sources</h1>
      <p className="lede">
        Every signal joins to a parcel. Live sources sync on a schedule; this page shows what is
        connected today and when each last ran.
      </p>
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
              <td>{s.kind.replace("_", " ")}</td>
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
