// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {AirdropToken} from "../AirdropToken.sol";
import {MerkleAirdrop} from "../MerkleAirdrop.sol";

// Tokens that do not behave like the usual ones, and a receiver that uses this. Only the tests
// use them.

/// @notice When it cannot pay, it says "false" and does not revert. Some real tokens do this.
contract SilentToken is AirdropToken {
    constructor(uint256 supply) AirdropToken(supply) {}

    function transfer(address to, uint256 amount) public override returns (bool) {
        if (balanceOf(msg.sender) < amount) return false;
        return super.transfer(to, amount);
    }
}

interface ITokenReceiver {
    function tokensReceived() external;
}

/// @notice Tells a receiver that is a contract about the new tokens. Real tokens with this idea
/// follow ERC-777.
contract TellingToken is AirdropToken {
    constructor(uint256 supply) AirdropToken(supply) {}

    function transfer(address to, uint256 amount) public override returns (bool) {
        super.transfer(to, amount);
        // A receiver that does not listen still gets its tokens.
        if (to.code.length > 0) try ITokenReceiver(to).tokensReceived() {} catch {}
        return true;
    }
}

/// @notice Is on the list, and claims a second time while it is being paid.
contract GreedyClaimer is ITokenReceiver {
    MerkleAirdrop private airdrop;
    uint256 private amount;
    bytes32[] private proof;

    uint256 public timesPaid;

    /// @notice The error that stopped the second claim, or 0 if nothing stopped it.
    bytes4 public refusedWith;

    function claim(MerkleAirdrop airdrop_, uint256 amount_, bytes32[] calldata proof_) external {
        airdrop = airdrop_;
        amount = amount_;
        proof = proof_;
        airdrop.claim(amount, proof);
    }

    function tokensReceived() external {
        timesPaid += 1;
        // Twice is enough to show the problem.
        if (timesPaid > 1) return;
        try airdrop.claim(amount, proof) {} catch (bytes memory reason) {
            refusedWith = bytes4(reason);
        }
    }
}
