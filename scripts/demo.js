// One airdrop from the list to the last day, on a chain in memory. Run with: npm run demo
// The accounts are Hardhat's test accounts. Their keys are public: never send them real tokens.

import { network } from "hardhat";

import { contractError } from "./errors.js";
import { indexOf, loadList, totalOf } from "./list.js";
import { buildLevels, proofFor, rootOf } from "./tree.js";

const { ethers, networkHelpers } = await network.create();
const [omar, ali, sara, zain, hina] = await ethers.getSigners();
const drop = ethers.parseEther;
const show = (amount) => Number(ethers.formatEther(amount));

const DAY = 24 * 3600;

const entries = loadList();
const levels = buildLevels(entries);
const root = rootOf(levels);
const total = totalOf(entries);

/** What this person has to know to claim: the place on the list, the amount and the proof. */
function entryOf(person) {
  const index = indexOf(entries, person.address);
  return { index, amount: entries[index].amount, proof: proofFor(levels, index) };
}

const forAli = entryOf(ali);
const forSara = entryOf(sara);
const forZain = entryOf(zain);

console.log(`On Omar's computer: a list with ${entries.length} addresses`);
console.log(`  Ali gets ${show(forAli.amount)} DROP`);
console.log(`  Sara gets ${show(forSara.amount)} DROP`);
console.log(`  Zain gets ${show(forZain.amount)} DROP`);
console.log("  Hina is not on the list");
console.log(`  all together get ${show(total)} DROP`);
console.log("On the chain: only the root");
console.log(`  ${root}`);

// Twice as many tokens as needed, because the broken airdrop below gets some too.
const token = await ethers.deployContract("AirdropToken", [total * 2n], omar);
const airdrop = await ethers.deployContract("MerkleAirdrop", [token, root, 30 * DAY], omar);
await token.transfer(airdrop, total);

const claim = (person, { amount, proof }) => airdrop.connect(person).claim(amount, proof);

/** Do one step, and print what happened. */
async function step(text, action) {
  try {
    await action();
    console.log(`  ${text}: done`);
  } catch (error) {
    console.log(`  ${text}: REFUSED, ${contractError(airdrop, error).name}`);
  }
}

console.log("\nDay 1: the airdrop is open for 30 days");
await step(`Ali claims ${show(forAli.amount)} with a proof of ${forAli.proof.length} hashes`, () =>
  claim(ali, forAli),
);
await step("Ali claims again", () => claim(ali, forAli));
await step("Hina uses Sara's amount and proof", () => claim(hina, forSara));
await step("Sara asks for 5000", () => claim(sara, { ...forSara, amount: drop("5000") }));
await step(`Sara claims ${show(forSara.amount)}`, () => claim(sara, forSara));

console.log("\nDay 2: Zain uses inner nodes as if they were leaves");
const trusting = await ethers.deployContract("TrustingAirdrop", [token, root, drop("100")], omar);
await token.transfer(trusting, drop("5000"));
console.log("  A broken airdrop pays 100 for each leaf, and the caller says what the leaf is");
let index = forZain.index;
let payments = 0;
for (const [level, nodes] of levels.entries()) {
  // One level higher each time, so the proof gets one hash shorter.
  await trusting.connect(zain).claim(nodes[index], proofFor(levels, index, level));
  payments += 1;
  index = Math.floor(index / 2);
}
const stolen = show(await token.balanceOf(zain));
console.log(`  -> Zain has 1 entry, but gets ${payments} payments, together ${stolen}`);
await step("Zain skips the first hash of his proof in our airdrop", () =>
  claim(zain, { ...forZain, proof: forZain.proof.slice(1) }),
);

console.log("\nThe last day");
await step("Omar takes the rest back too early", () => airdrop.takeBack());
await networkHelpers.time.increaseTo(await airdrop.endsAt());
await step(`Zain claims his ${show(forZain.amount)} too late`, () => claim(zain, forZain));
const rest = show(await token.balanceOf(airdrop));
await step(`Omar takes the rest back, ${rest} DROP`, () => airdrop.takeBack());
