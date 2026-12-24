// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title Calculele de bani pentru închiriere
/// @notice Funcții `pure`: rezultatul depinde doar de parametri.
library RentMath {
    /// @notice 100% exprimat în puncte de bază (1 punct = 0,01%).
    uint256 internal constant BPS = 10_000;

    /// @notice Prețul total pentru un număr de zile.
    function totalPrice(uint256 pricePerDay, uint256 numDays) internal pure returns (uint256) {
        return pricePerDay * numDays;
    }

    /// @notice Suma returnată chiriașului dacă închirierea se încheie la momentul `at`.
    /// @dev Proporțional cu timpul rămas. Împărțirea rotunjește în jos.
    function refundAmount(uint256 amount, uint256 start, uint256 end, uint256 at)
        internal
        pure
        returns (uint256)
    {
        if (at >= end) return 0;
        if (at <= start) return amount;
        return (amount * (end - at)) / (end - start);
    }

    /// @notice Taxa platformei dintr-o sumă.
    function feeAmount(uint256 amount, uint256 feeBps) internal pure returns (uint256) {
        return (amount * feeBps) / BPS;
    }
}
