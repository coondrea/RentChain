// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title Interfața unei piețe de închiriere
interface IRentable {
    event Listed(uint256 indexed tokenId, address indexed owner, uint256 pricePerDay, uint64 maxDays);
    event Unlisted(uint256 indexed tokenId, address indexed owner);
    event Rented(uint256 indexed tokenId, address indexed renter, uint64 end, uint256 amount);
    event RentalEnded(uint256 indexed tokenId, address indexed renter, uint256 refund);
    event RentalSettled(uint256 indexed tokenId, address indexed payee, uint256 ownerAmount, uint256 fee);
    event Withdrawn(address indexed account, uint256 amount);

    /// @notice Pune un NFT la închiriat sau îi actualizează oferta.
    function list(uint256 tokenId, uint256 pricePerDay, uint64 maxDays) external;

    /// @notice Retrage oferta de închiriere.
    function unlist(uint256 tokenId) external;

    /// @notice Închiriază un NFT, cu plata exactă în ETH.
    function rent(uint256 tokenId, uint64 numDays) external payable;

    /// @notice Chiriașul încheie mai devreme și primește înapoi timpul nefolosit.
    function endRental(uint256 tokenId) external;

    /// @notice După expirare, trece banii în contul proprietarului și al platformei.
    function settle(uint256 tokenId) external;

    /// @notice Retrage banii cuveniți apelantului.
    function withdraw() external;
}
