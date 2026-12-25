import { useCallback, useEffect, useRef, useState } from "react";
import { describeError } from "./errors.js";
import { subscribeToEvents } from "./events.js";
import { formatEth, shortAddress } from "./format.js";
import GasDialog from "./GasDialog.jsx";
import ItemRow from "./ItemRow.jsx";
import Welcome from "./Welcome.jsx";
import { useTransactions } from "./useTransactions.js";
import { connectWallet, loadData, networkName, switchToLocalNetwork } from "./web3.js";

export default function App() {
  const [session, setSession] = useState(null);
  const [data, setData] = useState(null);
  const [activity, setActivity] = useState([]); // evenimentele primite live
  const [clock, setClock] = useState(() => Math.floor(Date.now() / 1000));
  const [itemName, setItemName] = useState("");

  // Răspunsurile întârziate, cerute pentru un cont anterior, sunt ignorate.
  const currentSession = useRef(null);
  const lastConnect = useRef(0);

  useEffect(() => {
    currentSession.current = session;
  }, [session]);

  const refresh = useCallback(async () => {
    if (!session) return;
    setClock(Math.floor(Date.now() / 1000));
    try {
      const loaded = await loadData(session);
      if (currentSession.current === session) setData(loaded);
    } catch (error) {
      if (currentSession.current !== session) return;
      setNotice({ kind: "error", text: `Datele nu au putut fi citite. ${describeError(error)}` });
    }
  }, [session]);

  const { run, busy, notice, setNotice, review } = useTransactions(session, refresh);

  const connect = useCallback(
    async (prompt) => {
      if (!window.ethereum) {
        if (prompt) setNotice({ kind: "error", text: "Instalează MetaMask ca să te conectezi." });
        return;
      }
      const attempt = ++lastConnect.current;
      try {
        setData(null);
        const connected = await connectWallet({ prompt });
        if (attempt === lastConnect.current) setSession(connected);
      } catch (error) {
        setNotice({ kind: "error", text: describeError(error) });
      }
    },
    [setNotice],
  );

  // Reconectare tăcută dacă site-ul are deja acces la portofel.
  useEffect(() => {
    connect(false);
  }, [connect]);

  // Când utilizatorul schimbă contul sau rețeaua în portofel, reîncărcăm totul.
  useEffect(() => {
    if (!session) return;
    const reload = () => {
      setNotice(null);
      connect(false);
    };
    window.ethereum.on("accountsChanged", reload);
    window.ethereum.on("chainChanged", reload);
    return () => {
      window.ethereum.removeListener("accountsChanged", reload);
      window.ethereum.removeListener("chainChanged", reload);
    };
  }, [session, connect, setNotice]);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 15000);
    return () => clearInterval(timer);
  }, [refresh]);

  // Evenimentele din contracte, inclusiv cele produse de alți utilizatori.
  useEffect(() => {
    if (!session?.market) return;
    let timer;
    const unsubscribe = subscribeToEvents(session, (entry) => {
      setActivity((list) =>
        list.some((item) => item.key === entry.key) ? list : [entry, ...list].slice(0, 10),
      );
      // O tranzacție poate emite mai multe evenimente: citim datele o singură dată.
      clearTimeout(timer);
      timer = setTimeout(refresh, 300);
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [session, refresh]);

  async function mint(event) {
    event.preventDefault();
    const ok = await run("Creare NFT", () => ({
      contract: session.nft,
      method: "mint",
      args: [itemName.trim()],
    }));
    if (ok) setItemName("");
  }

  async function switchNetwork() {
    try {
      await switchToLocalNetwork();
      await connect(false);
    } catch (error) {
      setNotice({ kind: "error", text: describeError(error) });
    }
  }

  // Ora folosită pentru expirare: cea mai nouă dintre ceas și ultimul bloc.
  const now = Math.max(clock, data?.blockTime ?? 0);

  return (
    <div className="page">
      <header className="top">
        <div>
          <h1>RentChain</h1>
          <p>Închiriază un NFT fără să-l dai din mână.</p>
        </div>

        {session && (
          <dl className="wallet">
            <div>
              <dt>Cont</dt>
              <dd title={session.account}>{shortAddress(session.account)}</dd>
            </div>
            <div>
              <dt>Sold</dt>
              <dd>{data ? formatEth(data.balance) : "…"}</dd>
            </div>
            <div>
              <dt>Rețea</dt>
              <dd>{networkName(session.chainId)}</dd>
            </div>
            <div>
              <dt>De retras</dt>
              <dd>
                {data ? formatEth(data.pending) : "…"}
                {data?.pending > 0n && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      run("Retragere bani", () => ({
                        contract: session.market,
                        method: "withdraw",
                      }))
                    }
                  >
                    Retrage
                  </button>
                )}
              </dd>
            </div>
          </dl>
        )}
      </header>

      {notice && (
        <p className={`notice notice-${notice.kind}`} role="status">
          {notice.text}
          {notice.hash && (
            <span className="hash">
              Tranzacția{" "}
              {session?.chainId === 11155111 ? (
                <a href={`https://sepolia.etherscan.io/tx/${notice.hash}`} target="_blank" rel="noreferrer">
                  {notice.hash}
                </a>
              ) : (
                <code>{notice.hash}</code>
              )}
            </span>
          )}
        </p>
      )}

      {review && <GasDialog review={review} />}

      {!session && <Welcome onConnect={() => connect(true)} />}

      {session && !session.market && (
        <section className="empty">
          <h2>Contractele nu sunt publicate pe {networkName(session.chainId)}</h2>
          <p>
            Pentru rețeaua locală rulează <code>npm run node</code>, apoi{" "}
            <code>npm run deploy:local</code> și reîncarcă pagina.
          </p>
          <button onClick={switchNetwork}>Treci pe rețeaua locală</button>
        </section>
      )}

      {session?.market && (
        <main>
          <form className="mint" onSubmit={mint}>
            <label>
              Numele obiectului
              <input
                value={itemName}
                onChange={(event) => setItemName(event.target.value)}
                placeholder="ex. Lance de cavaler"
                maxLength={60}
                required
              />
            </label>
            <button disabled={busy || !itemName.trim()}>Creează NFT</button>
          </form>

          <div className="columns">
            <section>
              <h2>Obiecte</h2>
              {!data && <p className="muted">Se încarcă…</p>}
              {data?.items.length === 0 && <p className="muted">Creează primul obiect mai sus.</p>}
              <ul className="items">
                {data?.items.map((item) => (
                  <ItemRow
                    key={`${session.account}-${item.tokenId}`}
                    item={item}
                    account={session.account}
                    now={now}
                    busy={busy}
                    nft={session.nft}
                    market={session.market}
                    run={run}
                  />
                ))}
              </ul>
            </section>

            <aside>
              <h2>Activitate live</h2>
              {activity.length === 0 ? (
                <p className="muted">Evenimentele din contracte apar aici pe măsură ce se întâmplă.</p>
              ) : (
                <ul className="activity" aria-live="polite">
                  {activity.map((entry) => (
                    <li key={entry.key}>
                      <span>{entry.text}</span>
                      <span className="muted">
                        {entry.name}, blocul {entry.block}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </aside>
          </div>
        </main>
      )}
    </div>
  );
}
