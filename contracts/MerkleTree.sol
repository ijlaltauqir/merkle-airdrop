// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

/// @title The rules of the Merkle tree
/// @notice Climbs from one entry of the list up to the root. scripts/tree.js builds the whole
/// tree with the same rules. If the two were different, no proof would ever fit.
library MerkleTree {
    /// @notice The hash of one entry of the list: this account gets this amount.
    /// @dev It is hashed twice, and a pair of nodes only once. An entry has 64 bytes, and so has
    /// a pair of nodes. With one hash for both, the inside of a node could be passed off as an
    /// entry that was never on the list.
    function leafOf(address account, uint256 amount) internal pure returns (bytes32) {
        return keccak256(bytes.concat(keccak256(abi.encode(account, amount))));
    }

    /// @notice The node above two others.
    /// @dev The smaller one always goes first. So a proof does not have to say which of the two
    /// is on the left and which is on the right.
    function parentOf(bytes32 a, bytes32 b) internal pure returns (bytes32) {
        return a < b ? keccak256(abi.encode(a, b)) : keccak256(abi.encode(b, a));
    }

    /// @notice Where the climb ends when it starts at this leaf. Only the real leaf, together
    /// with its real neighbours, ends at the real root.
    /// @param proof The neighbour on every level, from the bottom to the top.
    function rootFrom(bytes32 leaf, bytes32[] calldata proof) internal pure returns (bytes32) {
        bytes32 current = leaf;
        for (uint256 i = 0; i < proof.length; i++) {
            current = parentOf(current, proof[i]);
        }
        return current;
    }
}
