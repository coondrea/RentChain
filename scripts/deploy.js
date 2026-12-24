// Publică cele două contracte, creează NFT-uri demo și salvează adresele pentru aplicația web.
import { mkdir, writeFile } from "node:fs/promises";
import { artifacts, network } from "hardhat";

const FEE_BPS = 500; // taxa platformei: 5%

const DEMO_ITEMS = [
  { name: "Sabie legendară", pricePerDay: "0.01", maxDays: 7 },
  { name: "Scut de gardian", pricePerDay: "0.005", maxDays: 14 },
  { name: "Hartă secretă", pricePerDay: "0.002", maxDays: 30 },
];
// Creat, dar nelistat: cu el se poate arăta listarea din aplicație.
const UNLISTED_ITEM = "Inel fermecat";

const { ethers, networkName } = await network.create();

// Local: contul 0 publică și încasează taxa, contul 1 deține NFT-urile.
// Pe testnet există de obicei un singur cont, care face ambele lucruri.
const signers = await ethers.getSigners();
const deployer = signers[0];
const demoOwner = signers[1] ?? deployer;

const nft = await ethers.deployContract("RentableNFT");
const nftReceipt = await nft.deploymentTransaction().wait();

const market = await ethers.deployContract("RentalMarket", [nft.target, deployer.address, FEE_BPS]);
await market.waitForDeployment();

console.log(`RentableNFT:  ${nft.target}`);
console.log(`RentalMarket: ${market.target}`);

async function mint(name) {
  const receipt = await (await nft.connect(demoOwner).mint(name)).wait();
  const event = receipt.logs
    .map((log) => nft.interface.parseLog(log))
    .find((parsed) => parsed?.name === "ItemMinted");
  return event.args.tokenId;
}

// Piața primește voie să seteze user-ul pentru NFT-urile proprietarului demo.
await (await nft.connect(demoOwner).setApprovalForAll(market.target, true)).wait();

for (const item of DEMO_ITEMS) {
  const tokenId = await mint(item.name);
  const price = ethers.parseEther(item.pricePerDay);
  await (await market.connect(demoOwner).list(tokenId, price, item.maxDays)).wait();
  console.log(`NFT #${tokenId} "${item.name}" listat cu ${item.pricePerDay} ETH/zi`);
}
console.log(`NFT #${await mint(UNLISTED_ITEM)} "${UNLISTED_ITEM}" creat, nelistat`);

const deployment = {
  network: networkName,
  chainId: Number((await ethers.provider.getNetwork()).chainId),
  deployBlock: nftReceipt.blockNumber,
  contracts: {
    RentableNFT: {
      address: nft.target,
      abi: (await artifacts.readArtifact("RentableNFT")).abi,
    },
    RentalMarket: {
      address: market.target,
      abi: (await artifacts.readArtifact("RentalMarket")).abi,
    },
  },
};

await mkdir("deployments", { recursive: true });
await writeFile(`deployments/${networkName}.json`, JSON.stringify(deployment, null, 2) + "\n");
console.log(`Adrese salvate în deployments/${networkName}.json`);
