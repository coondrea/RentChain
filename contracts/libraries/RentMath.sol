// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

library RentMath {
    uint256 internal constant BPS = 10_000;

    function totalPrice(uint256 pricePerDay, uint256 numDays) internal pure returns (uint256) {
        return pricePerDay * numDays;
    }

    function refundAmount(uint256 amount, uint256 start, uint256 end, uint256 at)
        internal
        pure
        returns (uint256)
    {
        if (at >= end) return 0;
        if (at <= start) return amount;
        return (amount * (end - at)) / (end - start);
    }

    function feeAmount(uint256 amount, uint256 feeBps) internal pure returns (uint256) {
        return (amount * feeBps) / BPS;
    }
}
