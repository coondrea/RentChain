// Observer Pattern: contractele emit evenimente, iar aplicația se abonează la ele.
import { formatEth, shortAddress } from "./format.js";

const who = (address, account) => (address === account ? "tine" : shortAddress(address));

// Pentru fiecare eveniment urmărit: cum îl descriem utilizatorului.
const NFT_EVENTS = {
  ItemMinted: ([id, owner, name], me) => `NFT #${id} „${name}” creat de ${who(owner, me)}`,
  ItemUsed: ([id, user], me) => `Obiectul #${id} folosit de ${who(user, me)}`,
  UpdateUser: ([id, user], me) =>
    BigInt(user) === 0n
      ? `Obiectul #${id} nu mai are user`
      : `Obiectul #${id} are user nou: ${who(user, me)}`,
};

const MARKET_EVENTS = {
  Listed: ([id, , price]) => `Obiectul #${id} listat cu ${formatEth(price)} pe zi`,
  Unlisted: ([id]) => `Oferta pentru obiectul #${id} a fost retrasă`,
  Rented: ([id, renter, , amount], me) =>
    `Obiectul #${id} închiriat de ${who(renter, me)} cu ${formatEth(amount)}`,
  RentalEnded: ([id, renter, refund], me) =>
    `Închiriere încheiată la #${id}: ${formatEth(refund)} înapoi către ${who(renter, me)}`,
  RentalSettled: ([id, payee, ownerAmount], me) =>
    `Banii pentru #${id} împărțiți: ${formatEth(ownerAmount)} pentru ${who(payee, me)}`,
  Withdrawn: ([account, amount], me) => `${formatEth(amount)} retrași de ${who(account, me)}`,
};

/** Se abonează la evenimentele ambelor contracte. Întoarce funcția de dezabonare. */
export function subscribeToEvents({ nft, market, account }, onEvent) {
  let active = true;
  const subscriptions = [];

  for (const [contract, events] of [
    [nft, NFT_EVENTS],
    [market, MARKET_EVENTS],
  ]) {
    for (const [name, describe] of Object.entries(events)) {
      const listener = (...params) => {
        if (!active) return;
        // Ultimul parametru primit de la ethers conține argumentele și log-ul.
        const { args, log } = params.at(-1);
        onEvent({
          key: `${log.transactionHash}-${log.index}`,
          name,
          text: describe(args, account),
          block: log.blockNumber,
        });
      };
      subscriptions.push(
        contract.on(name, listener).then(() => () => contract.off(name, listener)),
      );
    }
  }

  return () => {
    active = false;
    for (const subscription of subscriptions) {
      subscription.then((unsubscribe) => unsubscribe()).catch(() => {});
    }
  };
}
