// Builds the Merkle tree. The rules are the same as in contracts/MerkleTree.sol. Only the root
// goes to the chain, so the whole tree can stay on a normal computer.

import { AbiCoder, concat, keccak256 } from "ethers";

/** The hash of one entry of the list. Hashed twice, so that no pair of nodes looks like it. */
export function leafOf({ account, amount }) {
  const encoded = AbiCoder.defaultAbiCoder().encode(["address", "uint256"], [account, amount]);
  return keccak256(keccak256(encoded));
}

/** The node above two others. The smaller one goes first. */
export function parentOf(a, b) {
  // All hashes are lower case and equally long, so sorting the text also sorts the numbers.
  return keccak256(concat([a, b].sort()));
}

/** All levels of the tree: the leaves first, and the root alone in the last one. */
export function buildLevels(entries) {
  if (entries.length === 0) throw new Error("the list is empty, so there is no tree");
  const levels = [entries.map(leafOf)];
  while (levels.at(-1).length > 1) {
    const below = levels.at(-1);
    const above = [];
    for (let i = 0; i < below.length; i += 2) {
      // With an odd number of nodes, the last one has no neighbour and moves up unchanged.
      above.push(i + 1 < below.length ? parentOf(below[i], below[i + 1]) : below[i]);
    }
    levels.push(above);
  }
  return levels;
}

export const rootOf = (levels) => levels.at(-1)[0];

/** The neighbour on every level between one node and the root. Level 0 holds the leaves. */
export function proofFor(levels, index, level = 0) {
  const proof = [];
  for (const nodes of levels.slice(level)) {
    // The pairs are (0, 1), (2, 3) and so on. The root and a node that moves up have none.
    const neighbour = index % 2 === 0 ? index + 1 : index - 1;
    if (neighbour < nodes.length) proof.push(nodes[neighbour]);
    index = Math.floor(index / 2);
  }
  return proof;
}
