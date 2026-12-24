// Ciclul unei tranzacții: estimare gaz → confirmare → trimitere → rezultat.
import { useEffect, useRef, useState } from "react";
import { describeError } from "./errors.js";
import { formatEth } from "./format.js";

export function useTransactions(session, onDone) {
  const [notice, setNotice] = useState(null); // { kind, text, hash? }
  const [review, setReview] = useState(null); // tranzacția care așteaptă confirmarea
  const [busy, setBusy] = useState(false);

  const currentSession = useRef(session);
  const cancelReview = useRef(null);

  // Dacă se schimbă contul sau rețeaua, renunțăm la tranzacția neconfirmată,
  // altfel ar pleca de pe contul vechi.
  useEffect(() => {
    currentSession.current = session;
    cancelReview.current?.();
  }, [session]);

  /** Cere confirmarea utilizatorului. Întoarce limita de gaz aleasă sau `null`. */
  function askForGasLimit(details) {
    if (currentSession.current !== session) return null; // cont schimbat în timpul estimării
    return new Promise((resolve) => {
      const finish = (gasLimit) => {
        cancelReview.current = null;
        setReview(null);
        resolve(gasLimit);
      };
      cancelReview.current = () => finish(null);
      setReview({ ...details, resolve: finish });
    });
  }

  /**
   * `build` întoarce { contract, method, args, value }. E o funcție ca erorile
   * de la citirea formularului să fie tratate tot aici. Întoarce `true` la succes.
   */
  async function run(label, build) {
    setBusy(true);
    let hash;
    try {
      const { contract, method, args = [], value = 0n } = build();

      setNotice({ kind: "pending", text: `${label}: se estimează gazul.` });
      // Estimarea simulează apelul: o condiție neîndeplinită apare deja aici.
      const [estimate, feeData] = await Promise.all([
        contract[method].estimateGas(...args, { value }),
        session.provider.getFeeData(),
      ]);
      const gasPrice = feeData.maxFeePerGas ?? feeData.gasPrice ?? 0n;

      setNotice(null);
      const gasLimit = await askForGasLimit({ label, estimate, gasPrice, value });
      if (gasLimit === null) {
        setNotice({ kind: "info", text: `${label}: anulată înainte de trimitere.` });
        return false;
      }

      setNotice({ kind: "wallet", text: `${label}: confirmă în portofel.` });
      const tx = await contract[method](...args, { value, gasLimit });
      hash = tx.hash;
      setNotice({ kind: "pending", text: `${label}: trimisă, se așteaptă un bloc.`, hash });

      let receipt;
      try {
        receipt = await tx.wait();
      } catch (error) {
        // Accelerată din portofel: a reușit sub alt hash.
        if (error.code !== "TRANSACTION_REPLACED" || error.cancelled) throw error;
        receipt = error.receipt;
      }

      setNotice({
        kind: "done",
        text:
          `${label}: confirmată în blocul ${receipt.blockNumber}. ` +
          `Gaz folosit: ${receipt.gasUsed} (estimat ${estimate}), ` +
          `cost ${formatEth(receipt.gasUsed * receipt.gasPrice, 8)}.`,
        hash: receipt.hash,
      });
      return true;
    } catch (error) {
      const reason = describeError(error, [session.market, session.nft]);
      setNotice({ kind: "error", text: `${label}: ${reason}`, hash });
      return false;
    } finally {
      await onDone();
      setBusy(false);
    }
  }

  return { run, busy, notice, setNotice, review };
}
