// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

import {MerkleTree} from "./MerkleTree.sol";

/// @title Gives tokens to everybody on a list, without storing the list
/// @notice The contract knows only the root of a Merkle tree. Each account on the list comes by
/// itself, says how much it should get, and brings a proof.
/// @dev For learning. Nobody has audited this contract.
contract MerkleAirdrop {
    using SafeERC20 for IERC20;

    IERC20 public immutable token;

    /// @notice One hash that stands for the whole list.
    /// @dev Nobody can change it, not even the owner. Otherwise the owner could take somebody
    /// off the list after the airdrop has started.
    bytes32 public immutable root;

    /// @notice Gets the tokens that nobody has claimed.
    address public immutable owner;

    /// @notice From this second on, nobody can claim any more.
    uint256 public immutable endsAt;

    mapping(address account => bool) public claimed;

    event Claimed(address indexed account, uint256 amount);
    event TakenBack(uint256 amount);

    error MissingRoot();
    error NoTimeToClaim();
    error AirdropOver(uint256 endedAt);
    error AirdropNotOver(uint256 endsAt);
    error AlreadyClaimed(address account);
    error WrongProof(address account, uint256 amount);

    /// @param token_ What is given away. The tokens themselves are sent here afterwards.
    /// @param root_ Made from the list by scripts/tree.js.
    /// @param claimSeconds How long people have time to claim.
    constructor(IERC20 token_, bytes32 root_, uint256 claimSeconds) {
        if (root_ == 0) revert MissingRoot();
        if (claimSeconds == 0) revert NoTimeToClaim();
        token = token_;
        root = root_;
        owner = msg.sender;
        endsAt = block.timestamp + claimSeconds;
    }

    /// @notice Get your tokens. This works once for each account.
    /// @param amount What the list says for you, not more and not less.
    /// @param proof The neighbours of your entry, from scripts/airdrop.js.
    function claim(uint256 amount, bytes32[] calldata proof) external {
        // 1. Checks.
        if (block.timestamp >= endsAt) revert AirdropOver(endsAt);
        if (claimed[msg.sender]) revert AlreadyClaimed(msg.sender);
        if (!isOnList(msg.sender, amount, proof)) revert WrongProof(msg.sender, amount);

        // 2. Effects. This must come before the transfer. Some tokens tell the receiver about
        // it, and the receiver could claim again in that moment.
        claimed[msg.sender] = true;
        emit Claimed(msg.sender, amount);

        // 3. Interaction. If it fails, everything above is undone too.
        token.safeTransfer(msg.sender, amount);
    }

    /// @notice After the end, send everything that is left to the owner. Anyone can call this,
    /// because the tokens cannot go anywhere else.
    function takeBack() external {
        if (block.timestamp < endsAt) revert AirdropNotOver(endsAt);
        uint256 amount = token.balanceOf(address(this));
        emit TakenBack(amount);
        token.safeTransfer(owner, amount);
    }

    /// @notice Does this proof show that the account gets this amount?
    /// @dev The contract makes the leaf itself, from the account and the amount. It must never
    /// accept a ready-made leaf from the caller: see contracts/testing/TrustingAirdrop.sol.
    function isOnList(
        address account,
        uint256 amount,
        bytes32[] calldata proof
    ) public view returns (bool) {
        return MerkleTree.rootFrom(MerkleTree.leafOf(account, amount), proof) == root;
    }
}
