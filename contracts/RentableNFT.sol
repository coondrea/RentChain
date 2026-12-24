// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {IERC4907} from "./interfaces/IERC4907.sol";

/// @title NFT care poate fi închiriat (ERC-721 + ERC-4907)
/// @notice Cât timp un NFT are un user activ, doar cel care l-a setat îl poate
///         schimba, iar NFT-ul nu poate fi transferat. Astfel chiriașul este protejat.
contract RentableNFT is ERC721, IERC4907 {
    struct UserInfo {
        address user; // cine folosește NFT-ul
        uint64 expires; // până când
        address setter; // cine a setat user-ul (proprietarul sau piața de închiriere)
    }

    /// @notice Durata maximă pentru care poate fi setat un user.
    uint64 public constant MAX_USER_DURATION = 365 days;

    uint256 private _nextTokenId = 1;
    mapping(uint256 tokenId => UserInfo) private _users;
    mapping(uint256 tokenId => string) private _itemNames;

    event ItemMinted(uint256 indexed tokenId, address indexed owner, string name);
    event ItemUsed(uint256 indexed tokenId, address indexed user);

    error TokenIsRented(uint256 tokenId);
    error ExpiryTooFar(uint64 expires);
    error NotCurrentUser(uint256 tokenId, address caller);

    /// @dev Permite apelul doar user-ului curent al NFT-ului.
    modifier onlyCurrentUser(uint256 tokenId) {
        if (userOf(tokenId) != msg.sender) {
            revert NotCurrentUser(tokenId, msg.sender);
        }
        _;
    }

    constructor() ERC721("RentChain Item", "RENT") {}

    /// @notice Creează un NFT nou pentru apelant.
    function mint(string calldata name) external returns (uint256 tokenId) {
        tokenId = _nextTokenId++;
        _itemNames[tokenId] = name;
        emit ItemMinted(tokenId, msg.sender, name);
        _safeMint(msg.sender, tokenId);
    }

    /// @notice Setează user-ul unui NFT.
    /// @dev Fără închiriere activă: poate apela proprietarul sau un operator aprobat.
    ///      Cu închiriere activă: poate apela doar cel care a setat user-ul.
    function setUser(uint256 tokenId, address user, uint64 expires) external override {
        address owner = _requireOwned(tokenId);

        if (userOf(tokenId) != address(0)) {
            if (_users[tokenId].setter != msg.sender) revert TokenIsRented(tokenId);
        } else {
            _checkAuthorized(owner, msg.sender, tokenId);
        }

        if (expires > block.timestamp + MAX_USER_DURATION) revert ExpiryTooFar(expires);

        _users[tokenId] = UserInfo({user: user, expires: expires, setter: msg.sender});
        emit UpdateUser(tokenId, user, expires);
    }

    /// @notice Funcție demonstrativă: doar user-ul curent poate folosi obiectul.
    function useItem(uint256 tokenId) external onlyCurrentUser(tokenId) {
        emit ItemUsed(tokenId, msg.sender);
    }

    function userOf(uint256 tokenId) public view override returns (address) {
        if (_users[tokenId].expires >= block.timestamp) {
            return _users[tokenId].user;
        }
        return address(0);
    }

    function userExpires(uint256 tokenId) external view override returns (uint256) {
        return _users[tokenId].expires;
    }

    /// @notice Câte NFT-uri au fost create. Id-urile sunt 1, 2, ..., totalMinted.
    function totalMinted() external view returns (uint256) {
        return _nextTokenId - 1;
    }

    /// @notice Numele obiectului reprezentat de NFT.
    function itemName(uint256 tokenId) external view returns (string memory) {
        _requireOwned(tokenId);
        return _itemNames[tokenId];
    }

    function supportsInterface(bytes4 interfaceId) public view override returns (bool) {
        return interfaceId == type(IERC4907).interfaceId || super.supportsInterface(interfaceId);
    }

    /// @dev Apelată de ERC-721 la mint și transfer. Blochează transferul unui NFT
    ///      închiriat și șterge user-ul expirat când NFT-ul își schimbă proprietarul.
    function _update(address to, uint256 tokenId, address auth) internal override returns (address) {
        address from = _ownerOf(tokenId);

        if (from != address(0) && from != to) {
            if (userOf(tokenId) != address(0)) revert TokenIsRented(tokenId);

            if (_users[tokenId].user != address(0)) {
                delete _users[tokenId];
                emit UpdateUser(tokenId, address(0), 0);
            }
        }

        return super._update(to, tokenId, auth);
    }
}
