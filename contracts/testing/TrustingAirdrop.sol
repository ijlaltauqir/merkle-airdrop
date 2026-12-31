// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

import {MerkleTree} from "../MerkleTree.sol";

/// @title BROKEN ON PURPOSE: an airdrop that lets the caller choose the leaf
/// @notice Every leaf gets the same amount, once. Only the tests and the demo use it.
/// @dev The proof is checked correctly, and that is not enough. A proof only shows that a hash
/// is somewhere in the tree. It does not show that this hash is a leaf. All the nodes above the
/// leaves are in the tree too, so each of them is paid like one more person.
contract TrustingAirdrop {
    using SafeERC20 for IERC20;

    IERC20 public immutable token;
    bytes32 public immutable root;
    uint256 public immutable amountEach;

    mapping(bytes32 leaf => bool) public used;

    error AlreadyUsed(bytes32 leaf);
    error WrongProof(bytes32 leaf);

    constructor(IERC20 token_, bytes32 root_, uint256 amountEach_) {
        token = token_;
        root = root_;
        amountEach = amountEach_;
    }

    function claim(bytes32 leaf, bytes32[] calldata proof) external {
        if (used[leaf]) revert AlreadyUsed(leaf);
        if (MerkleTree.rootFrom(leaf, proof) != root) revert WrongProof(leaf);
        used[leaf] = true;
        token.safeTransfer(msg.sender, amountEach);
    }
}
