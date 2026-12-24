// Mută înainte ceasul rețelei locale, ca să se vadă expirarea unei închirieri.
// Folosire: npm run skip-time -- 2   (numărul de zile, implicit 1)
const RPC_URL = "http://127.0.0.1:8545";
const HARDHAT_CHAIN_ID = 31337;

async function rpc(method, params = []) {
  const response = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const { result, error } = await response.json();
  if (error) throw new Error(error.message);
  return result;
}

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

const days = Number(process.argv[2] ?? 1);

if (!(days > 0 && days <= 365)) {
  fail("Scrie un număr de zile între 0 și 365, de exemplu: npm run skip-time -- 2");
} else {
  try {
    if (Number(await rpc("eth_chainId")) !== HARDHAT_CHAIN_ID) {
      throw new Error("la această adresă nu este o rețea Hardhat");
    }
    // O secundă în plus: rolul de user este valabil inclusiv în secunda expirării.
    await rpc("evm_increaseTime", [Math.round(days * 86400) + 1]);
    await rpc("evm_mine");
    const block = await rpc("eth_getBlockByNumber", ["latest", false]);
    const date = new Date(Number(block.timestamp) * 1000);
    console.log(`Ceasul rețelei este acum: ${date.toLocaleString("ro-RO")}`);
  } catch (error) {
    const reason = error instanceof TypeError ? "rețeaua nu răspunde" : error.message;
    fail(`Timpul nu a fost schimbat: ${reason}. Pornește rețeaua cu "npm run node".`);
  }
}
