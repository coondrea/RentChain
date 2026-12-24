import { expect } from "chai";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

const DAY = 24 * 60 * 60;

describe("RentableNFT", function () {
  async function deployFixture() {
    const [owner, renter, operator, stranger] = await ethers.getSigners();
    const nft = await ethers.deployContract("RentableNFT");
    await nft.mint("Sabie"); // tokenId 1, al lui owner
    return { nft, owner, renter, operator, stranger };
  }

  async function inDays(days) {
    return (await networkHelpers.time.latest()) + days * DAY;
  }

  describe("mint", function () {
    it("creează NFT-ul pentru apelant și îi reține numele", async function () {
      const { nft, owner, renter } = await networkHelpers.loadFixture(deployFixture);

      expect(await nft.ownerOf(1)).to.equal(owner.address);
      expect(await nft.itemName(1)).to.equal("Sabie");
      await expect(nft.connect(renter).mint("Scut"))
        .to.emit(nft, "ItemMinted")
        .withArgs(2, renter.address, "Scut");
    });

    it("numără NFT-urile create", async function () {
      const { nft } = await networkHelpers.loadFixture(deployFixture);

      expect(await nft.totalMinted()).to.equal(1);
      await nft.mint("Scut");
      expect(await nft.totalMinted()).to.equal(2);
    });

    it("declară suport pentru ERC-721 și ERC-4907", async function () {
      const { nft } = await networkHelpers.loadFixture(deployFixture);

      expect(await nft.supportsInterface("0x80ac58cd")).to.equal(true);
      expect(await nft.supportsInterface("0xad092b5c")).to.equal(true);
      expect(await nft.supportsInterface("0xffffffff")).to.equal(false);
    });
  });

  describe("setUser", function () {
    it("proprietarul poate seta un user", async function () {
      const { nft, renter } = await networkHelpers.loadFixture(deployFixture);
      const expires = await inDays(3);

      await expect(nft.setUser(1, renter.address, expires))
        .to.emit(nft, "UpdateUser")
        .withArgs(1, renter.address, expires);
      expect(await nft.userOf(1)).to.equal(renter.address);
      expect(await nft.userExpires(1)).to.equal(expires);
    });

    it("rolul de user expiră automat", async function () {
      const { nft, renter } = await networkHelpers.loadFixture(deployFixture);
      await nft.setUser(1, renter.address, await inDays(3));

      await networkHelpers.time.increase(3 * DAY + 1);

      expect(await nft.userOf(1)).to.equal(ethers.ZeroAddress);
    });

    it("un străin nu poate seta user-ul", async function () {
      const { nft, stranger } = await networkHelpers.loadFixture(deployFixture);

      await expect(
        nft.connect(stranger).setUser(1, stranger.address, await inDays(1)),
      ).to.be.revertedWithCustomError(nft, "ERC721InsufficientApproval");
    });

    it("respinge o dată de expirare prea îndepărtată", async function () {
      const { nft, renter } = await networkHelpers.loadFixture(deployFixture);

      await expect(
        nft.setUser(1, renter.address, await inDays(400)),
      ).to.be.revertedWithCustomError(nft, "ExpiryTooFar");
    });

    it("respinge un NFT inexistent", async function () {
      const { nft, renter } = await networkHelpers.loadFixture(deployFixture);

      await expect(
        nft.setUser(99, renter.address, await inDays(1)),
      ).to.be.revertedWithCustomError(nft, "ERC721NonexistentToken");
    });
  });

  describe("protecția chiriașului", function () {
    async function rentedByOperatorFixture() {
      const context = await deployFixture();
      const { nft, renter, operator } = context;
      await nft.setApprovalForAll(operator.address, true);
      await nft.connect(operator).setUser(1, renter.address, await inDays(3));
      return context;
    }

    it("proprietarul nu poate înlocui user-ul în timpul închirierii", async function () {
      const { nft, owner } = await networkHelpers.loadFixture(rentedByOperatorFixture);

      await expect(
        nft.setUser(1, owner.address, await inDays(1)),
      ).to.be.revertedWithCustomError(nft, "TokenIsRented");
    });

    it("operatorul poate încheia închirierea chiar dacă aprobarea a fost retrasă", async function () {
      const { nft, operator } = await networkHelpers.loadFixture(rentedByOperatorFixture);
      await nft.setApprovalForAll(operator.address, false);

      await nft.connect(operator).setUser(1, ethers.ZeroAddress, 0);

      expect(await nft.userOf(1)).to.equal(ethers.ZeroAddress);
    });

    it("NFT-ul nu poate fi transferat în timpul închirierii", async function () {
      const { nft, owner, stranger } = await networkHelpers.loadFixture(rentedByOperatorFixture);

      await expect(
        nft.transferFrom(owner.address, stranger.address, 1),
      ).to.be.revertedWithCustomError(nft, "TokenIsRented");
    });

    it("după expirare NFT-ul se transferă, iar user-ul vechi este șters", async function () {
      const { nft, owner, stranger } = await networkHelpers.loadFixture(rentedByOperatorFixture);
      await networkHelpers.time.increase(3 * DAY + 1);

      await expect(nft.transferFrom(owner.address, stranger.address, 1))
        .to.emit(nft, "UpdateUser")
        .withArgs(1, ethers.ZeroAddress, 0);
      expect(await nft.ownerOf(1)).to.equal(stranger.address);
      expect(await nft.userExpires(1)).to.equal(0);
    });
  });

  describe("useItem", function () {
    it("merge doar pentru user-ul curent", async function () {
      const { nft, owner, renter } = await networkHelpers.loadFixture(deployFixture);
      await nft.setUser(1, renter.address, await inDays(1));

      await expect(nft.connect(renter).useItem(1))
        .to.emit(nft, "ItemUsed")
        .withArgs(1, renter.address);
      await expect(nft.connect(owner).useItem(1))
        .to.be.revertedWithCustomError(nft, "NotCurrentUser");
    });

    it("nu mai merge după expirare", async function () {
      const { nft, renter } = await networkHelpers.loadFixture(deployFixture);
      await nft.setUser(1, renter.address, await inDays(1));
      await networkHelpers.time.increase(DAY + 1);

      await expect(nft.connect(renter).useItem(1))
        .to.be.revertedWithCustomError(nft, "NotCurrentUser");
    });
  });
});
