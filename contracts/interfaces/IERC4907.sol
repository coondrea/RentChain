// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title Interfața standardului ERC-4907 (NFT închiriabil)
/// @notice Pe lângă proprietar, un NFT are un "user" temporar, cu dată de expirare.
interface IERC4907 {
    /// @notice Emis când se schimbă user-ul unui NFT sau data de expirare.
    event UpdateUser(uint256 indexed tokenId, address indexed user, uint64 expires);

    /// @notice Setează user-ul unui NFT până la momentul `expires` (timestamp în secunde).
    function setUser(uint256 tokenId, address user, uint64 expires) external;

    /// @notice User-ul curent, sau adresa zero dacă nu există ori a expirat.
    function userOf(uint256 tokenId) external view returns (address);

    /// @notice Momentul expirării pentru user-ul unui NFT.
    function userExpires(uint256 tokenId) external view returns (uint256);
}
