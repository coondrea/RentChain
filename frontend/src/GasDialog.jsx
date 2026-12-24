import { formatUnits } from "ethers";
import { useEffect, useRef, useState } from "react";
import { formatEth } from "./format.js";

/** Arată costul estimat și lasă utilizatorul să fixeze limita de gaz. */
export default function GasDialog({ review }) {
  const { label, estimate, gasPrice, value, resolve } = review;
  const dialog = useRef(null);
  // Propunem o marjă de 20% peste estimare. Gazul nefolosit nu se plătește.
  const [limit, setLimit] = useState(String((estimate * 120n) / 100n));

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal();
  }, []);

  const gasLimit = /^\d+$/.test(limit) ? BigInt(limit) : 0n;

  function submit(event) {
    event.preventDefault();
    if (gasLimit > 0n) resolve(gasLimit);
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="gas-title"
      onCancel={(event) => {
        event.preventDefault();
        resolve(null);
      }}
    >
      <h2 id="gas-title">{label}</h2>
      <dl>
        <dt>Gaz estimat</dt>
        <dd>{String(estimate)}</dd>
        <dt>Preț maxim pe unitate</dt>
        <dd>{Number(formatUnits(gasPrice, "gwei")).toFixed(3)} gwei</dd>
        <dt>Cost estimat al gazului</dt>
        <dd>{formatEth(estimate * gasPrice, 8)}</dd>
        <dt>Cost maxim cu limita aleasă</dt>
        <dd>{formatEth(gasLimit * gasPrice, 8)}</dd>
        {value > 0n && (
          <>
            <dt>Plată către contract</dt>
            <dd>{formatEth(value)}</dd>
          </>
        )}
      </dl>

      <form onSubmit={submit}>
        <label>
          Limită de gaz
          <input
            inputMode="numeric"
            value={limit}
            onChange={(event) => setLimit(event.target.value)}
          />
        </label>
        {gasLimit < estimate && (
          <p className="warning">Limita e sub estimare, tranzacția poate eșua.</p>
        )}
        <div className="dialog-buttons">
          <button disabled={gasLimit === 0n}>Trimite tranzacția</button>
          <button type="button" className="secondary" onClick={() => resolve(null)}>
            Renunță
          </button>
        </div>
      </form>
    </dialog>
  );
}
