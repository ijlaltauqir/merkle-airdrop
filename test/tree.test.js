// Tests for the list and the tree, and for the command line tool. Run with: npm test

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { network } from "hardhat";

import { indexOf, loadList, parseList, totalOf } from "../scripts/list.js";
import { buildLevels, leafOf, parentOf, proofFor, rootOf } from "../scripts/tree.js";

const { ethers } = await network.create();
const [omar, ali, , , hina] = await ethers.getSigners();
const drop = ethers.parseEther;

const ADDRESS = ali.address;
const OTHER = hina.address;

/** A list with this many different addresses. */
function makeEntries(count) {
  return Array.from({ length: count }, (_, index) => ({
    account: ethers.getAddress(ethers.toBeHex(1000 + index, 20)),
    amount: BigInt(index + 1),
  }));
}

describe("The tree", () => {
  it("gives proofs that OpenZeppelin accepts too, for lists of 1 to 33 entries", async () => {
    const check = await ethers.deployContract("ProofCheck");
    for (let count = 1; count <= 33; count++) {
      const entries = makeEntries(count);
      const levels = buildLevels(entries);
      const root = rootOf(levels);
      for (const [index, entry] of entries.entries()) {
        const leaf = leafOf(entry);
        const proof = proofFor(levels, index);
        assert.equal(await check.ours(root, leaf, proof), true);
        assert.equal(await check.openZeppelins(root, leaf, proof), true);
      }
    }
  });

  it("has the same leaf as OpenZeppelin's format, written out by hand", () => {
    // 32 bytes for the address, 32 bytes for the amount, and then two times keccak256.
    const inside = `0x${"00".repeat(12)}${"11".repeat(20)}${"00".repeat(31)}05`;
    const leaf = ethers.keccak256(ethers.keccak256(inside));
    assert.equal(leafOf({ account: `0x${"11".repeat(20)}`, amount: 5n }), leaf);
  });

  it("moves a node without a neighbour up, and does not pair it with itself", () => {
    const entries = makeEntries(3);
    const [a, b, c] = entries.map(leafOf);
    const levels = buildLevels(entries);
    assert.deepEqual(levels, [[a, b, c], [parentOf(a, b), c], [parentOf(parentOf(a, b), c)]]);
    assert.deepEqual(proofFor(levels, 2), [parentOf(a, b)]);
    // With "pair it with itself", a list that names the last person twice has the same root.
    assert.notEqual(rootOf(levels), rootOf(buildLevels([...entries, entries[2]])));
  });

  it("changes its root when one amount changes", () => {
    const entries = loadList();
    const before = rootOf(buildLevels(entries));
    entries[500].amount += 1n;
    assert.notEqual(rootOf(buildLevels(entries)), before);
  });

  it("cannot be built from an empty list", () => {
    assert.throws(() => buildLevels([]), /the list is empty/);
  });
});

describe("The list", () => {
  it("has 1,000 different addresses, and proofs of at most 10 hashes", () => {
    const entries = loadList();
    assert.equal(new Set(entries.map(({ account }) => account)).size, 1000);
    const levels = buildLevels(entries);
    const lengths = entries.map((_, index) => proofFor(levels, index).length);
    assert.equal(Math.max(...lengths), 10);
  });

  it("can have small letters, decimals and line ends from Windows", () => {
    const text = `address,amount\r\n${ADDRESS.toLowerCase()},1.5\r\n${OTHER},2\r\n`;
    const entries = parseList(text);
    assert.deepEqual(entries, [
      { account: ADDRESS, amount: drop("1.5") },
      { account: OTHER, amount: drop("2") },
    ]);
    assert.equal(totalOf(entries), drop("3.5"));
    assert.equal(indexOf(entries, OTHER.toLowerCase()), 1);
  });

  it("is refused when a line is wrong, with the number of the line", () => {
    const wrong = [
      [`${ADDRESS},5`, /line 1 must be "address,amount"/],
      ["address,amount\nhello,5", /line 2: invalid address/],
      [`address,amount\n${ADDRESS}`, /line 2 must have an address and an amount/],
      [`address,amount\n${ADDRESS},1,000`, /line 2 must have an address and an amount/],
      [`address,amount\n${ADDRESS},many`, /line 2: invalid FixedNumber/],
      [`address,amount\n${ADDRESS},0`, /line 2: the amount must be more than 0/],
      [`address,amount\n${ADDRESS},-5`, /line 2: the amount must be more than 0/],
      [`address,amount\n${ADDRESS},5\n\n${OTHER},5`, /line 3 must have/],
    ];
    for (const [text, message] of wrong) assert.throws(() => parseList(text), message);
  });

  it("is refused when somebody is on it twice, even with other letters", () => {
    const text = `address,amount\n${ADDRESS},5\n${OTHER},5\n${ADDRESS.toLowerCase()},7`;
    assert.throws(() => parseList(text), /line 4: 0x\w+ is on the list twice/);
  });
});

describe("The command line tool", () => {
  const script = fileURLToPath(new URL("../scripts/airdrop.js", import.meta.url));
  const run = (...args) => promisify(execFile)(process.execPath, [script, ...args]);

  it("prints a root and a proof that work in the contract", async () => {
    const { stdout: rootText } = await run("root");
    const [, root] = rootText.match(/^Root: (0x\w{64})$/m);
    const { stdout: proofText } = await run("proof", ADDRESS.toLowerCase());
    const [, amount] = proofText.match(/^amount: (\d+)$/m);
    const proof = proofText.match(/^ {2}0x\w{64}$/gm).map((line) => line.trim());

    const token = await ethers.deployContract("AirdropToken", [amount], omar);
    const airdrop = await ethers.deployContract("MerkleAirdrop", [token, root, 60], omar);
    await token.transfer(airdrop, amount);
    await airdrop.connect(ali).claim(amount, proof);
    assert.equal(await token.balanceOf(ali), BigInt(amount));
  });

  it("says what is wrong, and ends with an error code", async () => {
    const wrong = [
      [["proof", OTHER], `error: ${OTHER} is not on the list`],
      [["proof", "hello"], "error: invalid address"],
      [["proof"], "error: use: npm run root, or: npm run proof -- ADDRESS"],
      [[], "error: use: npm run root, or: npm run proof -- ADDRESS"],
    ];
    for (const [args, message] of wrong) {
      await assert.rejects(run(...args), { code: 1, stdout: "", stderr: `${message}\n` });
    }
  });
});
