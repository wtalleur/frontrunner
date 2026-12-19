import { Link } from "react-router-dom";

export function Home() {
  return (
    <section className="hero">
      <p className="eyebrow">Signal-based lead generation for businesses that sell to households</p>
      <h1>Know which homes need you before they start looking.</h1>
      <p className="lede">
        Frontrunner joins storms, permits, sales, solar potential and hundreds of other public
        signals to every property, then tells you which households need you now, who owns them and
        how to reach them.
      </p>
      <div className="cta-row">
        <Link to="/explorer" className="button primary">
          See the demand in your area
        </Link>
        <Link to="/sources" className="button">
          Browse data sources
        </Link>
      </div>
      <ul className="packs">
        <li>
          <strong>Storm</strong> Hail and wind paths over older roofs
        </li>
        <li>
          <strong>Solar</strong> Sun, roof direction, electric rates and incentives
        </li>
        <li>
          <strong>Outdoor</strong> Big lots, tree canopy, pools and recent sales
        </li>
      </ul>
    </section>
  );
}
