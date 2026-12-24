// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IERC4907} from "./interfaces/IERC4907.sol";
import {IRentable} from "./interfaces/IRentable.sol";
import {RentMath} from "./libraries/RentMath.sol";

/// @title Piața de închiriere pentru NFT-uri ERC-4907
/// @notice Banii stau în contract până când închirierea se încheie, apoi fiecare
///         își retrage partea cu `withdraw` (Withdrawal Pattern).
contract RentalMarket is IRentable {
    struct Listing {
        address owner; // cine a listat NFT-ul
        uint64 maxDays; // durata maximă a unei închirieri
        uint256 pricePerDay; // în wei
    }

    struct Rental {
        address renter; // chiriașul
        uint64 start;
        uint64 end;
        address payee; // proprietarul de la momentul închirierii
        uint256 amount; // suma plătită, în wei
    }

    uint64 public constant MAX_DAYS = 365;
    /// @notice La renunțare anticipată se taxează cel puțin atât.
    uint64 public constant MIN_CHARGED_TIME = 1 hours;
    uint256 public constant MAX_FEE_BPS = 1_000; // 10%

    IERC721 public immutable nft;
    address public immutable feeRecipient;
    uint256 public immutable feeBps;

    mapping(uint256 tokenId => Listing) public listings;
    mapping(uint256 tokenId => Rental) public rentals;
    mapping(address account => uint256) public pendingWithdrawals;

    error UnsupportedToken();
    error InvalidAddress();
    error FeeTooHigh(uint256 feeBps);
    error NotTokenOwner(uint256 tokenId, address caller);
    error MarketNotApproved(uint256 tokenId);
    error InvalidPrice();
    error InvalidDuration(uint64 numDays);
    error NotListed(uint256 tokenId);
    error CannotRentOwnItem();
    error WrongPayment(uint256 expected, uint256 sent);
    error AlreadyRented(uint256 tokenId);
    error NotActiveRenter(uint256 tokenId, address caller);
    error NoRental(uint256 tokenId);
    error RentalStillActive(uint256 tokenId);
    error NothingToWithdraw();
    error TransferFailed();

    modifier onlyTokenOwner(uint256 tokenId) {
        if (nft.ownerOf(tokenId) != msg.sender) revert NotTokenOwner(tokenId, msg.sender);
        _;
    }

    modifier onlyActiveRenter(uint256 tokenId) {
        Rental storage rental = rentals[tokenId];
        if (rental.renter != msg.sender || block.timestamp > rental.end) {
            revert NotActiveRenter(tokenId, msg.sender);
        }
        _;
    }

    constructor(address nftAddress, address feeRecipient_, uint256 feeBps_) {
        if (!IERC721(nftAddress).supportsInterface(type(IERC4907).interfaceId)) {
            revert UnsupportedToken();
        }
        if (feeRecipient_ == address(0)) revert InvalidAddress();
        if (feeBps_ > MAX_FEE_BPS) revert FeeTooHigh(feeBps_);

        nft = IERC721(nftAddress);
        feeRecipient = feeRecipient_;
        feeBps = feeBps_;
    }

    /// @dev Proprietarul trebuie să fi aprobat piața înainte (`approve` sau `setApprovalForAll`).
    function list(uint256 tokenId, uint256 pricePerDay, uint64 maxDays)
        external
        override
        onlyTokenOwner(tokenId)
    {
        if (pricePerDay == 0) revert InvalidPrice();
        if (maxDays == 0 || maxDays > MAX_DAYS) revert InvalidDuration(maxDays);
        if (!_isApproved(msg.sender, tokenId)) revert MarketNotApproved(tokenId);

        listings[tokenId] = Listing({owner: msg.sender, maxDays: maxDays, pricePerDay: pricePerDay});
        emit Listed(tokenId, msg.sender, pricePerDay, maxDays);
    }

    function unlist(uint256 tokenId) external override onlyTokenOwner(tokenId) {
        delete listings[tokenId];
        emit Unlisted(tokenId, msg.sender);
    }

    function rent(uint256 tokenId, uint64 numDays) external payable override {
        Listing memory listing = listings[tokenId];

        // O ofertă veche nu mai e valabilă dacă NFT-ul a ajuns la alt proprietar.
        if (listing.owner == address(0) || nft.ownerOf(tokenId) != listing.owner) {
            revert NotListed(tokenId);
        }
        if (msg.sender == listing.owner) revert CannotRentOwnItem();
        if (numDays == 0 || numDays > listing.maxDays) revert InvalidDuration(numDays);

        uint256 price = RentMath.totalPrice(listing.pricePerDay, numDays);
        if (msg.value != price) revert WrongPayment(price, msg.value);

        Rental storage previous = rentals[tokenId];
        if (previous.renter != address(0)) {
            if (block.timestamp <= previous.end) revert AlreadyRented(tokenId);
            _settle(tokenId);
        }

        uint64 start = uint64(block.timestamp);
        uint64 end = start + numDays * 1 days;
        rentals[tokenId] =
            Rental({renter: msg.sender, start: start, end: end, payee: listing.owner, amount: msg.value});
        emit Rented(tokenId, msg.sender, end, msg.value);

        // Interacțiunea cu NFT-ul: chiriașul devine user. Dacă eșuează, se anulează tot.
        IERC4907(address(nft)).setUser(tokenId, msg.sender, end);
    }

    function endRental(uint256 tokenId) external override onlyActiveRenter(tokenId) {
        Rental memory rental = rentals[tokenId];
        uint256 refund = _refundAt(rental, block.timestamp);

        delete rentals[tokenId];
        pendingWithdrawals[rental.renter] += refund;
        _distribute(tokenId, rental.payee, rental.amount - refund);
        emit RentalEnded(tokenId, rental.renter, refund);

        IERC4907(address(nft)).setUser(tokenId, address(0), 0);
    }

    function settle(uint256 tokenId) external override {
        Rental storage rental = rentals[tokenId];
        if (rental.renter == address(0)) revert NoRental(tokenId);
        if (block.timestamp <= rental.end) revert RentalStillActive(tokenId);
        _settle(tokenId);
    }

    function withdraw() external override {
        uint256 amount = pendingWithdrawals[msg.sender];
        if (amount == 0) revert NothingToWithdraw();

        // Soldul se golește înainte de transfer, ca să nu poată fi retras de două ori.
        pendingWithdrawals[msg.sender] = 0;
        emit Withdrawn(msg.sender, amount);

        (bool success,) = msg.sender.call{value: amount}("");
        if (!success) revert TransferFailed();
    }

    /// @notice Cât ar primi înapoi chiriașul dacă ar renunța acum.
    function currentRefund(uint256 tokenId) external view returns (uint256) {
        Rental memory rental = rentals[tokenId];
        if (rental.renter == address(0)) return 0;
        return _refundAt(rental, block.timestamp);
    }

    /// @notice Prețul total pentru un număr de zile, util în interfață.
    function quote(uint256 pricePerDay, uint64 numDays) external pure returns (uint256) {
        return RentMath.totalPrice(pricePerDay, numDays);
    }

    function _settle(uint256 tokenId) internal {
        Rental memory rental = rentals[tokenId];
        delete rentals[tokenId];
        _distribute(tokenId, rental.payee, rental.amount);
    }

    /// @dev Împarte banii câștigați între proprietar și platformă.
    function _distribute(uint256 tokenId, address payee, uint256 earned) private {
        uint256 fee = RentMath.feeAmount(earned, feeBps);
        pendingWithdrawals[payee] += earned - fee;
        pendingWithdrawals[feeRecipient] += fee;
        emit RentalSettled(tokenId, payee, earned - fee, fee);
    }

    function _refundAt(Rental memory rental, uint256 at) private pure returns (uint256) {
        uint256 minimumEnd = uint256(rental.start) + MIN_CHARGED_TIME;
        uint256 chargedUntil = at < minimumEnd ? minimumEnd : at;
        return RentMath.refundAmount(rental.amount, rental.start, rental.end, chargedUntil);
    }

    function _isApproved(address owner, uint256 tokenId) private view returns (bool) {
        return nft.getApproved(tokenId) == address(this) || nft.isApprovedForAll(owner, address(this));
    }
}
