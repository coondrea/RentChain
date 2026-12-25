import { BrowserProvider, Contract, ZeroAddress } from "ethers";

const deployments = Object.values(
  import.meta.glob("../../deployments/*.json", { eager: true, import: "default" }),
);

const LOCAL_CHAIN = {
  chainId: "0x7a69",
  chainName: "Hardhat local",
  rpcUrls: ["http://127.0.0.1:8545"],
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
};

const NETWORK_NAMES = { 31337: "Hardhat local", 11155111: "Sepolia" };

export const networkName = (chainId) => NETWORK_NAMES[chainId] ?? `rețeaua ${chainId}`;

export async function connectWallet({ prompt }) {
  const provider = new BrowserProvider(window.ethereum, "any", { cacheTimeout: -1 });
  provider.pollingInterval = 2000;
  const accounts = await provider.send(prompt ? "eth_requestAccounts" : "eth_accounts", []);
  if (accounts.length === 0) return null;

  const signer = await provider.getSigner();
  const chainId = Number((await provider.getNetwork()).chainId);
  const session = { provider, account: signer.address, chainId, nft: null, market: null };

  const deployment = deployments.find((item) => item.chainId === chainId);
  if (deployment) {
    const { RentableNFT, RentalMarket } = deployment.contracts;
    if ((await provider.getCode(RentalMarket.address)) !== "0x") {
      session.nft = new Contract(RentableNFT.address, RentableNFT.abi, signer);
      session.market = new Contract(RentalMarket.address, RentalMarket.abi, signer);
    }
  }
  return session;
}

export async function switchToLocalNetwork() {
  try {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: LOCAL_CHAIN.chainId }],
    });
  } catch (error) {
    if (error.code !== 4902) throw error;
    await window.ethereum.request({ method: "wallet_addEthereumChain", params: [LOCAL_CHAIN] });
  }
}

async function loadItem(nft, market, tokenId) {
  const [owner, name, user, userExpires, listing, rental, refund, approvedAddress] =
    await Promise.all([
      nft.ownerOf(tokenId),
      nft.itemName(tokenId),
      nft.userOf(tokenId),
      nft.userExpires(tokenId),
      market.listings(tokenId),
      market.rentals(tokenId),
      market.currentRefund(tokenId),
      nft.getApproved(tokenId),
    ]);
  const approved =
    approvedAddress === market.target || (await nft.isApprovedForAll(owner, market.target));

  return {
    tokenId,
    name,
    owner,
    user: user === ZeroAddress ? null : user,
    userExpires: Number(userExpires),
    offer:
      listing.owner === owner && approved
        ? { pricePerDay: listing.pricePerDay, maxDays: Number(listing.maxDays) }
        : null,
    rental:
      rental.renter === ZeroAddress
        ? null
        : { renter: rental.renter, start: Number(rental.start), end: Number(rental.end) },
    refund,
    approved,
  };
}

export async function loadData({ provider, account, nft, market }) {
  const [balance, block] = await Promise.all([
    provider.getBalance(account),
    provider.getBlock("latest"),
  ]);
  const data = { balance, blockTime: block.timestamp, pending: 0n, items: [] };
  if (!market) return data;

  const [pending, total] = await Promise.all([
    market.pendingWithdrawals(account),
    nft.totalMinted(),
  ]);
  data.pending = pending;
  data.items = await Promise.all(
    Array.from({ length: Number(total) }, (_, index) => loadItem(nft, market, BigInt(index + 1))),
  );
  return data;
}
