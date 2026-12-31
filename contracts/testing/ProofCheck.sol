// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {MerkleProof} from "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";

import {MerkleTree} from "../MerkleTree.sol";

/// @notice Lets the tests ask two libraries about the same proof: the one in this project, and
/// the one from OpenZeppelin, which many real airdrops use.
contract ProofCheck {
    function ours(
        bytes32 root,
        bytes32 leaf,
        bytes32[] calldata proof
    ) external pure returns (bool) {
        return MerkleTree.rootFrom(leaf, proof) == root;
    }

    function openZeppelins(
        bytes32 root,
        bytes32 leaf,
        bytes32[] calldata proof
    ) external pure returns (bool) {
        return MerkleProof.verifyCalldata(proof, root, leaf);
    }
}
