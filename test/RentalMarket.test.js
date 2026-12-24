import { expect } from "chai";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

const DAY = 24 * 60 * 60;
const HOUR = 60 * 60;
const PRICE = ethers.parseEther("1"); // pe zi
const FEE_BPS = 500n; // 5%

const fee = (amount) => (amount * FEE_BPS) / 10_000n;

describe("RentalMarket", function () {
  async function deployFixture() {
    const [platform, owner, renter, other] = await ethers.getSigners();
    const nft = await ethers.deployContract("RentableNFT");
    const market = await ethers.deployContract("RentalMarket", [
      nft.target,
      platform.address,
      FEE_BPS,
    ]);
    await nft.connect(owner).mint("Sabie"); // tokenId 1
    return { nft, market, platform, owner, renter, other };
  }

  async function listedFixture() {
    const context = await deployFixture();
    const { nft, market, owner } = context;
    await nft.connect(owner).approve(market.target, 1);
    await market.connect(owner).list(1, PRICE, 10);
    return context;
  }

  async function rentedFixture() {
    const context = await listedFixture();
    const { market, renter } = context;
    await market.connect(renter).rent(1, 4, { value: PRICE * 4n });
    const start = await networkHelpers.time.latest();
    return { ...context, start };
  }

  const load = (fixture) => networkHelpers.loadFixture(fixture);

  describe("constructor", function () {
    it("respinge o taxă mai mare de 10%", async function () {
      const { nft, market, platform } = await load(deployFixture);

      await expect(
        ethers.deployContract("RentalMarket", [nft.target, platform.address, 1001]),
      ).to.be.revertedWithCustomError(market, "FeeTooHigh");
    });
  });

  describe("list și unlist", function () {
    it("proprietarul listează NFT-ul", async function () {
      const { nft, market, owner } = await load(deployFixture);
      await nft.connect(owner).approve(market.target, 1);

      await expect(market.connect(owner).list(1, PRICE, 10))
        .to.emit(market, "Listed")
        .withArgs(1, owner.address, PRICE, 10);
    });

    it("cere aprobarea pieței", async function () {
      const { market, owner } = await load(deployFixture);

      await expect(
        market.connect(owner).list(1, PRICE, 10),
      ).to.be.revertedWithCustomError(market, "MarketNotApproved");
    });

    it("respinge alt apelant, preț zero și durată invalidă", async function () {
      const { market, owner, other } = await load(listedFixture);

      await expect(market.connect(other).list(1, PRICE, 10))
        .to.be.revertedWithCustomError(market, "NotTokenOwner");
      await expect(market.connect(owner).list(1, 0, 10))
        .to.be.revertedWithCustomError(market, "InvalidPrice");
      await expect(market.connect(owner).list(1, PRICE, 366))
        .to.be.revertedWithCustomError(market, "InvalidDuration");
    });

    it("după unlist NFT-ul nu mai poate fi închiriat", async function () {
      const { market, owner, renter } = await load(listedFixture);
      await market.connect(owner).unlist(1);

      await expect(
        market.connect(renter).rent(1, 1, { value: PRICE }),
      ).to.be.revertedWithCustomError(market, "NotListed");
    });
  });

  describe("rent", function () {
    it("chiriașul plătește și devine user", async function () {
      const { nft, market, renter } = await load(listedFixture);

      const tx = market.connect(renter).rent(1, 4, { value: PRICE * 4n });

      await expect(tx).to.changeEtherBalances(
        ethers,
        [renter, market],
        [-PRICE * 4n, PRICE * 4n],
      );
      expect(await nft.userOf(1)).to.equal(renter.address);
      const rental = await market.rentals(1);
      expect(rental.end - rental.start).to.equal(BigInt(4 * DAY));
    });

    it("cere suma exactă și o durată permisă", async function () {
      const { market, renter } = await load(listedFixture);

      await expect(market.connect(renter).rent(1, 2, { value: PRICE }))
        .to.be.revertedWithCustomError(market, "WrongPayment")
        .withArgs(PRICE * 2n, PRICE);
      await expect(market.connect(renter).rent(1, 11, { value: PRICE * 11n }))
        .to.be.revertedWithCustomError(market, "InvalidDuration");
      await expect(market.connect(renter).rent(1, 0))
        .to.be.revertedWithCustomError(market, "InvalidDuration");
    });

    it("proprietarul nu își poate închiria propriul NFT", async function () {
      const { market, owner } = await load(listedFixture);

      await expect(
        market.connect(owner).rent(1, 1, { value: PRICE }),
      ).to.be.revertedWithCustomError(market, "CannotRentOwnItem");
    });

    it("nu permite două închirieri în același timp", async function () {
      const { market, other } = await load(rentedFixture);

      await expect(
        market.connect(other).rent(1, 1, { value: PRICE }),
      ).to.be.revertedWithCustomError(market, "AlreadyRented");
    });

    it("oferta veche nu mai e valabilă după transferul NFT-ului", async function () {
      const { nft, market, owner, renter, other } = await load(listedFixture);
      await nft.connect(owner).transferFrom(owner.address, other.address, 1);

      await expect(
        market.connect(renter).rent(1, 1, { value: PRICE }),
      ).to.be.revertedWithCustomError(market, "NotListed");
    });

    it("eșuează dacă aprobarea pieței a fost retrasă", async function () {
      const { nft, market, owner, renter } = await load(listedFixture);
      await nft.connect(owner).approve(ethers.ZeroAddress, 1);

      await expect(
        market.connect(renter).rent(1, 1, { value: PRICE }),
      ).to.be.revertedWithCustomError(nft, "ERC721InsufficientApproval");
    });

    it("eșuează dacă proprietarul a dat deja NFT-ul direct altcuiva", async function () {
      const { nft, market, owner, renter, other } = await load(listedFixture);
      const expires = (await networkHelpers.time.latest()) + DAY;
      await nft.connect(owner).setUser(1, other.address, expires);

      await expect(
        market.connect(renter).rent(1, 1, { value: PRICE }),
      ).to.be.revertedWithCustomError(nft, "TokenIsRented");
    });
  });

  describe("endRental", function () {
    it("returnează timpul nefolosit și împarte restul", async function () {
      const { nft, market, platform, owner, renter, start } = await load(rentedFixture);
      // După 1 din 4 zile: chiriașul primește înapoi 3 zile.
      await networkHelpers.time.setNextBlockTimestamp(start + DAY);

      await expect(market.connect(renter).endRental(1))
        .to.emit(market, "RentalEnded")
        .withArgs(1, renter.address, PRICE * 3n);

      expect(await market.pendingWithdrawals(renter.address)).to.equal(PRICE * 3n);
      expect(await market.pendingWithdrawals(owner.address)).to.equal(PRICE - fee(PRICE));
      expect(await market.pendingWithdrawals(platform.address)).to.equal(fee(PRICE));
      expect(await nft.userOf(1)).to.equal(ethers.ZeroAddress);
    });

    it("taxează minimum o oră", async function () {
      const { market, renter, start } = await load(rentedFixture);
      await networkHelpers.time.setNextBlockTimestamp(start + 60);
      await market.connect(renter).endRental(1);

      const total = PRICE * 4n;
      const charged = (total * BigInt(HOUR)) / BigInt(4 * DAY);
      const refund = await market.pendingWithdrawals(renter.address);
      // Rotunjirea în jos a rambursării poate diferi cu cel mult 1 wei.
      expect(total - refund - charged).to.be.oneOf([0n, 1n]);
    });

    it("doar chiriașul poate renunța, și doar cât închirierea e activă", async function () {
      const { market, renter, other } = await load(rentedFixture);

      await expect(market.connect(other).endRental(1))
        .to.be.revertedWithCustomError(market, "NotActiveRenter");

      await networkHelpers.time.increase(4 * DAY + 1);
      await expect(market.connect(renter).endRental(1))
        .to.be.revertedWithCustomError(market, "NotActiveRenter");
    });
  });

  describe("settle și withdraw", function () {
    it("nu permite decontarea înainte de expirare", async function () {
      const { market } = await load(rentedFixture);

      await expect(market.settle(1)).to.be.revertedWithCustomError(market, "RentalStillActive");
      await expect(market.settle(2)).to.be.revertedWithCustomError(market, "NoRental");
    });

    it("după expirare proprietarul și platforma își retrag banii", async function () {
      const { market, platform, owner } = await load(rentedFixture);
      await networkHelpers.time.increase(4 * DAY + 1);
      await market.settle(1);
      const total = PRICE * 4n;

      await expect(market.connect(owner).withdraw()).to.changeEtherBalances(
        ethers,
        [owner, market],
        [total - fee(total), -(total - fee(total))],
      );
      await expect(market.connect(platform).withdraw()).to.changeEtherBalances(
        ethers,
        [platform, market],
        [fee(total), -fee(total)],
      );
      expect(await ethers.provider.getBalance(market.target)).to.equal(0n);
    });

    it("nu permite retragerea de două ori", async function () {
      const { market, owner } = await load(rentedFixture);
      await networkHelpers.time.increase(4 * DAY + 1);
      await market.settle(1);
      await market.connect(owner).withdraw();

      await expect(market.connect(owner).withdraw())
        .to.be.revertedWithCustomError(market, "NothingToWithdraw");
    });

    it("o închiriere nouă o decontează automat pe cea expirată", async function () {
      const { nft, market, owner, other } = await load(rentedFixture);
      await networkHelpers.time.increase(4 * DAY + 1);

      await market.connect(other).rent(1, 1, { value: PRICE });

      const total = PRICE * 4n;
      expect(await market.pendingWithdrawals(owner.address)).to.equal(total - fee(total));
      expect(await nft.userOf(1)).to.equal(other.address);
    });

    it("banii rămân la proprietarul de la momentul închirierii", async function () {
      const { nft, market, owner, other } = await load(rentedFixture);
      await networkHelpers.time.increase(4 * DAY + 1);
      await nft.connect(owner).transferFrom(owner.address, other.address, 1);
      await market.settle(1);

      const total = PRICE * 4n;
      expect(await market.pendingWithdrawals(owner.address)).to.equal(total - fee(total));
      expect(await market.pendingWithdrawals(other.address)).to.equal(0n);
    });
  });

  describe("funcții de citire", function () {
    it("calculează prețul și rambursarea curentă", async function () {
      const { market, start } = await load(rentedFixture);

      expect(await market.quote(PRICE, 3)).to.equal(PRICE * 3n);
      await networkHelpers.time.increaseTo(start + 2 * DAY);
      expect(await market.currentRefund(1)).to.equal(PRICE * 2n);
      expect(await market.currentRefund(2)).to.equal(0n);
    });
  });
});
