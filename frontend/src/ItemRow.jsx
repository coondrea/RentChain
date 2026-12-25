import { formatEther, parseEther } from "ethers";
import { useState } from "react";
import ItemArt from "./ItemArt.jsx";
import { formatDuration, formatEth, shortAddress } from "./format.js";

/** Un NFT: cine îl are, în ce stare e și ce poate face contul curent cu el. */
export default function ItemRow({ item, account, now, busy, nft, market, run }) {
  const { tokenId, name, owner, user, offer, rental, refund, approved, userExpires } = item;
  const isOwner = owner === account;
  const isUser = user === account;
  const isRenter = rental?.renter === account && user !== null;
  const rentalExpired = rental !== null && now > rental.end;

  const [days, setDays] = useState("1");
  // Dacă există deja o ofertă, formularul pornește de la valorile ei.
  const [price, setPrice] = useState(offer ? formatEther(offer.pricePerDay) : "0.01");
  const [maxDays, setMaxDays] = useState(offer ? String(offer.maxDays) : "7");

  const validDays = offer && /^\d+$/.test(days) && +days >= 1 && +days <= offer.maxDays;
  const total = validDays ? offer.pricePerDay * BigInt(days) : null;

  let state = "idle";
  let status = offer ? "Disponibil" : "Nelistat";
  if (user) {
    state = "rented";
    const who = isUser ? "tine" : shortAddress(user);
    status = `Folosit de ${who}, încă ${formatDuration(userExpires - now)}`;
  } else if (rentalExpired) {
    status = "Perioada s-a încheiat, banii așteaptă împărțirea";
  }

  // Acceptăm și virgula ca separator zecimal: „0,01”.
  const priceInWei = () => parseEther(price.trim().replace(",", "."));

  async function list(event) {
    event.preventDefault();
    if (!approved) {
      const ok = await run("Aprobare piață", () => ({
        contract: nft,
        method: "approve",
        args: [market.target, tokenId],
      }));
      if (!ok) return;
    }
    await run("Listare", () => ({
      contract: market,
      method: "list",
      args: [tokenId, priceInWei(), BigInt(maxDays)],
    }));
  }

  function rent(event) {
    event.preventDefault();
    run("Închiriere", () => ({
      contract: market,
      method: "rent",
      args: [tokenId, BigInt(days)],
      value: total,
    }));
  }

  return (
    <li className={`item item-${state}`}>
      <ItemArt name={name} tokenId={tokenId} />

      <div className="item-main">
        <h3>
          {name} <span className="token-id">#{String(tokenId)}</span>
        </h3>
        <p className="muted" title={owner}>
          Proprietar: {isOwner ? "tu" : shortAddress(owner)}
        </p>
        {offer && (
          <p>
            {formatEth(offer.pricePerDay)} pe zi, maximum {offer.maxDays} zile
          </p>
        )}
        <p className="status-text">{status}</p>
        {rental && user && (
          <progress
            max={rental.end - rental.start}
            value={Math.min(now - rental.start, rental.end - rental.start)}
            aria-label={`Timp scurs din închirierea obiectului ${name}`}
          />
        )}
      </div>

      <div className="item-actions">
        {isUser && (
          <button
            disabled={busy}
            onClick={() =>
              run(`Folosire ${name}`, () => ({ contract: nft, method: "useItem", args: [tokenId] }))
            }
          >
            Folosește obiectul
          </button>
        )}

        {isRenter && (
          <>
            <button
              className="secondary"
              disabled={busy}
              onClick={() =>
                run("Renunțare", () => ({ contract: market, method: "endRental", args: [tokenId] }))
              }
            >
              Renunță la închiriere
            </button>
            <span className="muted">Primești înapoi aproximativ {formatEth(refund)}</span>
          </>
        )}

        {rentalExpired && (
          <button
            className="secondary"
            disabled={busy}
            onClick={() =>
              run("Încheiere", () => ({ contract: market, method: "settle", args: [tokenId] }))
            }
          >
            Încheie și împarte banii
          </button>
        )}

        {!isOwner && offer && !user && (
          <form onSubmit={rent}>
            <label>
              Zile
              <input
                type="number"
                min="1"
                max={offer.maxDays}
                value={days}
                onChange={(event) => setDays(event.target.value)}
                required
              />
            </label>
            <button disabled={busy || !total}>
              {total ? `Închiriază cu ${formatEth(total)}` : "Închiriază"}
            </button>
          </form>
        )}

        {isOwner && !user && (
          <form onSubmit={list}>
            <label>
              ETH pe zi
              <input
                inputMode="decimal"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                required
              />
            </label>
            <label>
              Zile maxim
              <input
                type="number"
                min="1"
                max="365"
                value={maxDays}
                onChange={(event) => setMaxDays(event.target.value)}
                required
              />
            </label>
            <button disabled={busy}>{offer ? "Actualizează oferta" : "Listează"}</button>
          </form>
        )}

        {isOwner && offer && (
          <button
            className="link"
            disabled={busy}
            onClick={() =>
              run("Retragere ofertă", () => ({ contract: market, method: "unlist", args: [tokenId] }))
            }
          >
            Retrage oferta
          </button>
        )}
      </div>
    </li>
  );
}
