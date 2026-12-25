// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

interface IRentable {
    event Listed(uint256 indexed tokenId, address indexed owner, uint256 pricePerDay, uint64 maxDays);
    event Unlisted(uint256 indexed tokenId, address indexed owner);
    event Rented(uint256 indexed tokenId, address indexed renter, uint64 end, uint256 amount);
    event RentalEnded(uint256 indexed tokenId, address indexed renter, uint256 refund);
    event RentalSettled(uint256 indexed tokenId, address indexed payee, uint256 ownerAmount, uint256 fee);
    event Withdrawn(address indexed account, uint256 amount);

    function list(uint256 tokenId, uint256 pricePerDay, uint64 maxDays) external;

    function unlist(uint256 tokenId) external;

    function rent(uint256 tokenId, uint64 numDays) external payable;

    function endRental(uint256 tokenId) external;

    function settle(uint256 tokenId) external;

    function withdraw() external;
}
