// Reads and checks list.csv: who gets how many tokens.

import { readFileSync } from "node:fs";

import { getAddress, parseEther } from "ethers";

export const LIST_FILE = new URL("../list.csv", import.meta.url);
export const HEADER = "address,amount";

/** Read the list from a file. Returns one { account, amount } for each line. */
export function loadList(file = LIST_FILE) {
  return parseList(readFileSync(file, "utf8"));
}

/** Check every line. A mistake must be found here, because the root can never be changed. */
export function parseList(text) {
  // Git and Excel on Windows can end the lines with \r\n.
  const [header, ...lines] = text.trimEnd().split(/\r?\n/);
  if (header !== HEADER) throw new Error(`line 1 must be "${HEADER}"`);

  const seen = new Set();
  return lines.map((line, index) => {
    const entry = parseLine(line, index + 2);
    // The contract pays each account once. The second entry could never be claimed.
    if (seen.has(entry.account)) {
      throw new Error(`line ${index + 2}: ${entry.account} is on the list twice`);
    }
    seen.add(entry.account);
    return entry;
  });
}

function parseLine(line, number) {
  const parts = line.split(",");
  if (parts.length !== 2) throw new Error(`line ${number} must have an address and an amount`);
  let entry;
  try {
    // parseEther is for ETH, but our token also has 18 decimals.
    entry = { account: getAddress(parts[0]), amount: parseEther(parts[1]) };
  } catch (error) {
    throw new Error(`line ${number}: ${error.shortMessage}`);
  }
  if (entry.amount <= 0n) throw new Error(`line ${number}: the amount must be more than 0`);
  return entry;
}

/** How many tokens the airdrop needs, so that everybody can claim. */
export const totalOf = (entries) => entries.reduce((sum, entry) => sum + entry.amount, 0n);

/** The place of an account on the list. */
export function indexOf(entries, account) {
  const wanted = getAddress(account);
  const index = entries.findIndex((entry) => entry.account === wanted);
  if (index === -1) throw new Error(`${wanted} is not on the list`);
  return index;
}
