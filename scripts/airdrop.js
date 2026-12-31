// Answers two questions about list.csv, without any chain:
//   npm run root                 which root belongs in the contract?
//   npm run proof -- ADDRESS     what does this person have to send?

import { formatEther } from "ethers";

import { indexOf, loadList, totalOf } from "./list.js";
import { buildLevels, proofFor, rootOf } from "./tree.js";

function printRoot(entries, levels) {
  console.log(`${entries.length} addresses get ${formatEther(totalOf(entries))} DROP`);
  console.log(`Nodes on each level: ${levels.map((nodes) => nodes.length).join(", ")}`);
  console.log(`Root: ${rootOf(levels)}`);
}

function printProof(entries, levels, account) {
  const index = indexOf(entries, account);
  const { amount } = entries[index];
  console.log(`Entry ${index + 1} of ${entries.length} gets ${formatEther(amount)} DROP`);
  console.log(`amount: ${amount}`);
  console.log("proof:");
  for (const neighbour of proofFor(levels, index)) console.log(`  ${neighbour}`);
}

const [command, account] = process.argv.slice(2);
try {
  const entries = loadList();
  const levels = buildLevels(entries);
  if (command === "root") printRoot(entries, levels);
  else if (command === "proof" && account) printProof(entries, levels, account);
  else throw new Error("use: npm run root, or: npm run proof -- ADDRESS");
} catch (error) {
  console.error(`error: ${error.shortMessage ?? error.message}`);
  process.exitCode = 1;
}
