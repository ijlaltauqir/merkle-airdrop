// Tests for the airdrop contract. Run with: npm test

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { network } from "hardhat";

import { contractError } from "../scripts/errors.js";
import { indexOf, loadList, totalOf } from "../scripts/list.js";
import { buildLevels, leafOf, parentOf, proofFor, rootOf } from "../scripts/tree.js";

const { ethers, networkHelpers } = await network.create();
const { time } = networkHelpers;
const { ZeroHash, MaxUint256 } = ethers;
const drop = ethers.parseEther;
const [omar, ali, sara, zain, hina] = await ethers.getSigners();

const DAY = 24 * 3600;

const entries = loadList();
const levels = buildLevels(entries);
const total = totalOf(entries);

/** The amount and the proof for a person on the list. */
function entryOf(person) {
  const index = indexOf(entries, person.address);
  return { index, amount: entries[index].amount, proof: proofFor(levels, index) };
}

/** Omar starts an airdrop for 30 days. Without options: for the whole list, and with tokens. */
async function startAirdrop({ root = rootOf(levels), funds = total, kind = "AirdropToken" } = {}) {
  const token = await ethers.deployContract(kind, [funds], omar);
  const airdrop = await ethers.deployContract("MerkleAirdrop", [token, root, 30 * DAY], omar);
  await token.transfer(airdrop, funds);
  return { token, airdrop };
}

const claim = (airdrop, person, { amount, proof }) => airdrop.connect(person).claim(amount, proof);

/** Check that the contract refuses, with exactly this error. */
async function refuses(contract, action, name, args) {
  await assert.rejects(action, (error) => {
    const refused = contractError(contract, error);
    assert.equal(refused.name, name);
    if (args !== undefined) assert.deepEqual(refused.args, args);
    return true;
  });
}

/** Check that a claim is refused because of the proof, and that nothing is paid. */
async function refusesProof({ airdrop, token }, person, entry) {
  const before = await token.balanceOf(person);
  const args = [person.address, entry.amount];
  await refuses(airdrop, claim(airdrop, person, entry), "WrongProof", args);
  assert.equal(await token.balanceOf(person), before);
  assert.equal(await airdrop.claimed(person), false);
}

/** The names and arguments of the airdrop's own events in one transaction. */
async function eventsOf(airdrop, transaction) {
  const { logs } = await (await transaction).wait();
  const address = await airdrop.getAddress();
  return logs
    .filter((log) => log.address === address)
    .map((log) => airdrop.interface.parseLog(log))
    .map((event) => [event.name, ...event.args]);
}

describe("A normal airdrop", () => {
  it("pays all 1,000 addresses exactly what the list says, and nothing is left", async () => {
    const { token, airdrop } = await startAirdrop();
    assert.equal(entries.length, 1000);

    for (const [index, { account, amount }] of entries.entries()) {
      // Nobody has the keys of most of these addresses. Hardhat's private chain lets the tests
      // act for them anyway.
      const person = await ethers.getImpersonatedSigner(account);
      await networkHelpers.setBalance(account, drop("1"));
      await claim(airdrop, person, { amount, proof: proofFor(levels, index) });
      assert.equal(await token.balanceOf(account), amount);
    }
    assert.equal(await token.balanceOf(airdrop), 0n);
  });

  it("writes down who has claimed, and reports it", async () => {
    const { token, airdrop } = await startAirdrop();
    assert.equal(await airdrop.token(), await token.getAddress());
    assert.equal(await airdrop.root(), rootOf(levels));
    assert.equal(await airdrop.owner(), omar.address);

    const entry = entryOf(ali);
    assert.equal(await airdrop.claimed(ali), false);
    assert.deepEqual(await eventsOf(airdrop, claim(airdrop, ali, entry)), [
      ["Claimed", ali.address, entry.amount],
    ]);
    assert.equal(await airdrop.claimed(ali), true);
    assert.equal(await airdrop.claimed(sara), false);
  });

  it("can check a proof for free, before anybody pays gas", async () => {
    const { airdrop } = await startAirdrop();
    const { amount, proof } = entryOf(ali);
    assert.equal(await airdrop.isOnList(ali, amount, proof), true);
    assert.equal(await airdrop.isOnList(sara, amount, proof), false);
  });

  it("does not start without a root or without time", async () => {
    const { airdrop, token } = await startAirdrop();
    const start = (root, seconds) =>
      ethers.deployContract("MerkleAirdrop", [token, root, seconds], omar);
    await refuses(airdrop, start(ZeroHash, DAY), "MissingRoot");
    await refuses(airdrop, start(rootOf(levels), 0), "NoTimeToClaim");
  });
});

describe("A double claim", () => {
  it("is refused", async () => {
    const { token, airdrop } = await startAirdrop();
    const entry = entryOf(ali);
    await claim(airdrop, ali, entry);
    await refuses(airdrop, claim(airdrop, ali, entry), "AlreadyClaimed", [ali.address]);
    assert.equal(await token.balanceOf(ali), entry.amount);
  });

  it("is refused while the first claim is still being paid", async () => {
    const greedy = await ethers.deployContract("GreedyClaimer", hina);
    const list = [
      { account: await greedy.getAddress(), amount: drop("10") },
      { account: ali.address, amount: drop("90") },
    ];
    const small = buildLevels(list);
    // This token tells the receiver about the payment, so the receiver's code runs during it.
    const options = { root: rootOf(small), funds: drop("100"), kind: "TellingToken" };
    const { token, airdrop } = await startAirdrop(options);

    await greedy.claim(airdrop, list[0].amount, proofFor(small, 0));
    assert.equal(await greedy.timesPaid(), 1n);
    const { selector } = airdrop.interface.getError("AlreadyClaimed");
    assert.equal(await greedy.refusedWith(), selector);
    assert.equal(await token.balanceOf(greedy), drop("10"));
  });
});

describe("Somebody else's proof", () => {
  it("is useless for a person who is not on the list", async () => {
    const started = await startAirdrop();
    await refusesProof(started, hina, entryOf(sara));
  });

  it("is useless for a person on the list who wants a bigger amount", async () => {
    const started = await startAirdrop();
    assert.ok(entryOf(ali).amount > entryOf(sara).amount);
    await refusesProof(started, sara, entryOf(ali));
  });

  it("does not stop the owner of the proof, not even when the thief comes first", async () => {
    const started = await startAirdrop();
    const entry = entryOf(sara);
    await refusesProof(started, hina, entry);
    await claim(started.airdrop, sara, entry);
    assert.equal(await started.token.balanceOf(sara), entry.amount);
  });
});

describe("A changed amount", () => {
  it("is refused, even when it differs by the smallest unit", async () => {
    const started = await startAirdrop();
    const entry = entryOf(ali);
    const { amount: real } = entry;
    for (const amount of [real + 1n, real - 1n, real * 10n, 0n, MaxUint256]) {
      await refusesProof(started, ali, { ...entry, amount });
    }
    await claim(started.airdrop, ali, entry);
    assert.equal(await started.token.balanceOf(ali), entry.amount);
  });
});

describe("A changed proof", () => {
  it("is refused when a hash is wrong, missing, extra or in the wrong place", async () => {
    const started = await startAirdrop();
    const entry = entryOf(ali);
    const [first, second, ...others] = entry.proof;
    const changed = {
      "no proof at all": [],
      "one hash wrong": [ZeroHash, second, ...others],
      "the last hash missing": entry.proof.slice(0, -1),
      "one hash too many": [...entry.proof, ZeroHash],
      "two hashes swapped": [second, first, ...others],
      "the root itself": [rootOf(levels)],
    };
    for (const proof of Object.values(changed)) {
      await refusesProof(started, ali, { ...entry, proof });
    }
  });
});

describe("An inner node passed as a leaf", () => {
  /** Start at Zain's leaf and go up. Returns each node on the way, with a proof for it. */
  function wayUp() {
    let { index } = entryOf(zain);
    return levels.map((nodes, level) => {
      const step = { leaf: nodes[index], proof: proofFor(levels, index, level) };
      index = Math.floor(index / 2);
      return step;
    });
  }

  it("is paid by an airdrop that takes the leaf from the caller", async () => {
    const token = await ethers.deployContract("AirdropToken", [drop("5000")], omar);
    const settings = [token, rootOf(levels), drop("100")];
    const trusting = await ethers.deployContract("TrustingAirdrop", settings, omar);
    await token.transfer(trusting, drop("5000"));

    for (const { leaf, proof } of wayUp()) await trusting.connect(zain).claim(leaf, proof);
    // One entry on the list, but 11 payments: the leaf, and the 10 nodes above it.
    assert.equal(await token.balanceOf(zain), drop("1100"));

    // Its other checks work. Only the choice of the leaf is wrong.
    const [{ leaf, proof }] = wayUp();
    await refuses(trusting, trusting.claim(leaf, proof), "AlreadyUsed", [leaf]);
    await refuses(trusting, trusting.claim(ZeroHash, proof), "WrongProof", [ZeroHash]);
  });

  it("fails here on every level, because the contract makes the leaf itself", async () => {
    const started = await startAirdrop();
    const entry = entryOf(zain);
    const [, ...inner] = wayUp();
    assert.equal(inner.length, 10);
    for (const { proof } of inner) await refusesProof(started, zain, { ...entry, proof });
    await claim(started.airdrop, zain, entry);
  });

  it("fails even when the inside of a node looks exactly like an entry", async () => {
    // Real hashes do not look like an address. Here the test helps the attacker, and puts her
    // address and an amount in the places of the two hashes below a node. The smaller one goes
    // first, so the amount has to be a bigger number than the address.
    const amount = 2n ** 160n;
    const inside = [ethers.zeroPadValue(hina.address, 32), ethers.toBeHex(amount, 32)];
    const node = parentOf(...inside);
    const neighbour = leafOf(entries[0]);
    const root = parentOf(node, neighbour);
    const started = await startAirdrop({ root, funds: amount });

    // If an entry was hashed only once, its hash would be this node, and the proof would fit.
    const encoding = ["address", "uint256"];
    const entry = ethers.AbiCoder.defaultAbiCoder().encode(encoding, [hina.address, amount]);
    assert.equal(ethers.keccak256(entry), node);
    const check = await ethers.deployContract("ProofCheck");
    assert.equal(await check.ours(root, node, [neighbour]), true);

    await refusesProof(started, hina, { amount, proof: [neighbour] });
  });
});

describe("The end of the airdrop", () => {
  it("lets people claim until the last second, but not after it", async () => {
    const { token, airdrop } = await startAirdrop();
    const endsAt = await airdrop.endsAt();
    const { blockNumber } = await airdrop.deploymentTransaction().wait();
    const { timestamp } = await ethers.provider.getBlock(blockNumber);
    assert.equal(endsAt, BigInt(timestamp + 30 * DAY));

    await time.setNextBlockTimestamp(endsAt - 1n);
    await claim(airdrop, ali, entryOf(ali));
    await time.setNextBlockTimestamp(endsAt);
    await refuses(airdrop, claim(airdrop, sara, entryOf(sara)), "AirdropOver", [endsAt]);
    assert.equal(await token.balanceOf(sara), 0n);
  });

  it("gives the rest to the owner, no matter who asks for it", async () => {
    const { token, airdrop } = await startAirdrop();
    const entry = entryOf(ali);
    await claim(airdrop, ali, entry);
    const endsAt = await airdrop.endsAt();

    await time.setNextBlockTimestamp(endsAt - 1n);
    await refuses(airdrop, airdrop.connect(omar).takeBack(), "AirdropNotOver", [endsAt]);
    await time.setNextBlockTimestamp(endsAt);
    const rest = total - entry.amount;
    assert.deepEqual(await eventsOf(airdrop, airdrop.connect(hina).takeBack()), [
      ["TakenBack", rest],
    ]);
    assert.equal(await token.balanceOf(omar), rest);
    assert.equal(await token.balanceOf(hina), 0n);
    assert.equal(await token.balanceOf(airdrop), 0n);
  });
});

describe("An airdrop with too few tokens", () => {
  it("refuses, and the same person can claim later", async () => {
    const token = await ethers.deployContract("AirdropToken", [total], omar);
    const settings = [token, rootOf(levels), DAY];
    const airdrop = await ethers.deployContract("MerkleAirdrop", settings, omar);
    const entry = entryOf(ali);
    await refuses(token, claim(airdrop, ali, entry), "ERC20InsufficientBalance");
    assert.equal(await airdrop.claimed(ali), false);

    await token.transfer(airdrop, entry.amount);
    await claim(airdrop, ali, entry);
    assert.equal(await token.balanceOf(ali), entry.amount);
  });

  it("notices a token that only says false when it cannot pay", async () => {
    const { airdrop } = await startAirdrop({ funds: 0n, kind: "SilentToken" });
    await refuses(airdrop, claim(airdrop, ali, entryOf(ali)), "SafeERC20FailedOperation");
    assert.equal(await airdrop.claimed(ali), false);
  });
});
