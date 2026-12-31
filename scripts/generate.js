// Makes list.csv: 1,000 addresses, always the same ones. Run with: npm run generate
// The first three are Hardhat's test accounts, because somebody has to be able to claim in the
// demo. All others come from a hash, so nobody has their keys. Never send real tokens to them.

import { writeFileSync } from "node:fs";

import { dataSlice, getAddress, id } from "ethers";
import { network } from "hardhat";

import { HEADER, LIST_FILE, parseList } from "./list.js";

const COUNT = 1000;

const { ethers } = await network.create();
const [, ali, sara, zain] = await ethers.getSigners();
const people = [ali, sara, zain].map((person) => person.address);

const lines = [HEADER];
for (let number = 1; number <= COUNT; number++) {
  const hash = id(`airdrop entry ${number}`);
  // Different bytes of one hash: 20 for the address, and 2 for an amount from 10 to 500.
  const account = people[number - 1] ?? getAddress(dataSlice(hash, 12));
  const amount = 10 + (Number(dataSlice(hash, 0, 2)) % 491);
  lines.push(`${account},${amount}`);
}

const text = `${lines.join("\n")}\n`;
console.log(`Wrote ${parseList(text).length} entries to list.csv`);
writeFileSync(LIST_FILE, text);
