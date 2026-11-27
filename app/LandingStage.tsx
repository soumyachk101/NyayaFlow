/**
 * [INPUT]: Uses the bundled NF-01 receipt, observations from replays.ts and the shared icons.
 * [OUTPUT]: Exports LandingStage, a server-rendered figure showing a fictional receipt beside its payment review.
 * [POS]: The home hero shows the source and the observed payment statuses together. The case route owns review and draft actions.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { Icon } from "../components/ui/Icon";
import { replayCases } from "../lib/fixtures/replays";
import receipt from "../public/demo/payment-success.png";

const { transactions, missing } = replayCases["NF-01"].extraction;
const paidSource = transactions[0].amountPaise.refs[0];

export function LandingStage() {
  return (
    <figure className="landing-stage">
      <figcaption className="landing-stage-caption">
        <strong>Fictional sample</strong>
        <span>NF-01 replay</span>
      </figcaption>
      <div className="landing-stage-body">
        <div className="landing-stage-evidence">
          <p><Icon name="papers" size={16} /> Receipt {paidSource.evidenceId}</p>
          <picture>
            <img
              src={receipt.src}
              width={receipt.width}
              height={receipt.height}
              alt="Fictional Demo Bank screenshot of a successful outgoing UPI payment"
              decoding="async"
            />
          </picture>
        </div>
        <div className="landing-stage-review">
          <p className="landing-stage-title">Payment review</p>
          <ul className="landing-stage-payments" role="list">
            {transactions.map(({ amountPaise, status }) => {
              const source = amountPaise.refs[0];
              return (
                <li className="landing-stage-payment" key={source.evidenceId} data-status={status.value}>
                  <strong>{source.excerpt}</strong>
                  <div className="landing-stage-details">
                    <span>Receipt {source.evidenceId}</span>
                    <span className="landing-stage-status">{status.value === "success" ? "Shown as sent" : "Pending"}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <p className="landing-stage-note"><Icon name="unsure" size={16} /> <span>{missing[0]}</span></p>
    </figure>
  );
}
