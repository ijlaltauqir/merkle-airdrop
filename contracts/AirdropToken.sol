// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title The token that is given away
/// @notice A normal ERC-20 token from OpenZeppelin. All of it is made once, for the deployer.
contract AirdropToken is ERC20 {
    constructor(uint256 supply) ERC20("Airdrop Token", "DROP") {
        _mint(msg.sender, supply);
    }
}
