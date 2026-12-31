# merkle-airdrop

An airdrop gives free tokens to many people. This one has 1,000 addresses on its list, and the
contract stores only one hash of 32 bytes: the root of a Merkle tree. Each person comes by
themselves, says "I am on the list with this amount", and brings a short proof. The contract
checks the proof against the root, and pays each address once.

In 2020, Uniswap set aside 400 UNI for each of the 251,534 addresses that had used it before
([announcement](https://blog.uniswap.org/uni)). The contract that it published for this,
[merkle-distributor](https://www.npmjs.com/package/@uniswap/merkle-distributor), uses the same
idea.

**For learning, not real funds.** Everything runs on Hardhat's private chain in memory. There
is no testnet and no real token in this project. The first three addresses on the list are
Hardhat's test accounts, and their private keys are public. All the others are made from a hash,
so nobody has their keys. Never send anything real to these addresses.

Project 4 of 10 in my medium blockchain series.
Previous project: [sealed-bid-auction](https://github.com/ijlaltauqir/sealed-bid-auction).

```mermaid
flowchart BT
    A["Ali gets 369"] --> LA["leaf: Ali"]
    S["Sara gets 58"] --> LS["leaf: Sara"]
    Z["Zain gets 322"] --> LZ["leaf: Zain"]
    O["somebody gets 248"] --> LO["leaf: somebody"]
    LA --> N1["node 1"]
    LS --> N1
    LZ --> N2["node 2"]
    LO --> N2
    N1 --> R["root: the only thing on the chain"]
    N2 --> R
    classDef proof fill:#ffe08a,stroke:#8a6d00,color:#000
    class LS,N2 proof
```

This is the tree for a list with only 4 entries. Ali's proof is the two yellow hashes. With his
own leaf and these two, anyone can calculate the root.

## Try it

You need [Node.js](https://nodejs.org) 22.13 or newer.

```
git clone https://github.com/ijlaltauqir/merkle-airdrop
cd merkle-airdrop
npm ci
npm test
npm run -s demo
```

`npm ci` installs exactly the versions in `package-lock.json`, including the Solidity
compiler.

| Command | What it does |
|---|---|
| `npm run -s demo` | plays the whole airdrop, with the attacks |
| `npm run -s root` | prints the root of `list.csv` |
| `npm run -s proof -- ADDRESS` | prints what this address has to send to claim |
| `npm run -s generate` | makes `list.csv` again, always with the same entries |

You can also change an amount in `list.csv` and look at the root again. It will be completely
different.

| File | What it is |
|---|---|
| `list.csv` | 1,000 addresses and amounts |
| `contracts/MerkleTree.sol` | the rules of the tree: leaf, node, and the climb to the root |
| `contracts/MerkleAirdrop.sol` | the airdrop itself: `claim` and `takeBack` |
| `contracts/AirdropToken.sol` | a normal token from OpenZeppelin |
| `contracts/testing/TrustingAirdrop.sol` | an airdrop with a famous kind of mistake, only for the tests and the demo |
| `contracts/testing/OddTokens.sol` | tokens and a receiver that behave badly, only for the tests |
| `contracts/testing/ProofCheck.sol` | compares my proofs with OpenZeppelin's, only for the tests |
| `scripts/list.js` | reads `list.csv` and checks every line |
| `scripts/tree.js` | builds the tree and the proofs |
| `scripts/airdrop.js` | the commands `root` and `proof` |
| `scripts/generate.js` | the command `generate` |
| `scripts/demo.js` | the story you see below |
| `scripts/errors.js` | turns a failed transaction into the name of the contract's error |

| Function | When | What it does |
|---|---|---|
| `claim(amount, proof)` | until the end, once for each address | checks the proof and pays |
| `takeBack()` | after the end | sends the rest to the owner. Anyone can call it |
| `isOnList(account, amount, proof)` | always | checks a proof without paying |
| `claimed(account)`, `root()`, `endsAt()` | always | show what is going on |

## Real output

You should get exactly the same output, because `list.csv` is included.

```
$ npm run -s demo
On Omar's computer: a list with 1000 addresses
  Ali gets 369 DROP
  Sara gets 58 DROP
  Zain gets 322 DROP
  Hina is not on the list
  all together get 258421 DROP
On the chain: only the root
  0x64d02b96740f1016c08a4d4ef63e231841bb21244de83cfc1806f641c2f546fc

Day 1: the airdrop is open for 30 days
  Ali claims 369 with a proof of 10 hashes: done
  Ali claims again: REFUSED, AlreadyClaimed
  Hina uses Sara's amount and proof: REFUSED, WrongProof
  Sara asks for 5000: REFUSED, WrongProof
  Sara claims 58: done

Day 2: Zain uses inner nodes as if they were leaves
  A broken airdrop pays 100 for each leaf, and the caller says what the leaf is
  -> Zain has 1 entry, but gets 11 payments, together 1100
  Zain skips the first hash of his proof in our airdrop: REFUSED, WrongProof

The last day
  Omar takes the rest back too early: REFUSED, AirdropNotOver
  Zain claims his 322 too late: REFUSED, AirdropOver
  Omar takes the rest back, 257994 DROP: done
```

What Ali needs for his claim. This works without any chain:

```
$ npm run -s root
1000 addresses get 258421.0 DROP
Nodes on each level: 1000, 500, 250, 125, 63, 32, 16, 8, 4, 2, 1
Root: 0x64d02b96740f1016c08a4d4ef63e231841bb21244de83cfc1806f641c2f546fc
$ npm run -s proof -- 0x70997970C51812dc3A010C7d01b50e0d17dc79C8
Entry 1 of 1000 gets 369.0 DROP
amount: 369000000000000000000
proof:
  0x4da14963ac0132ae5cd581bee7c00b43258c24696e343f13427ebefbda544d83
  0x7873a44145b380f4befd1680f60bb48d961c22665a286361e8de404a5c72e619
  0xd1c4e01de5ca9762a9ab21142de32386d41cbfe5a4b9e1f5a3651f710f81bf5f
  0x9795a14dea9a21a56ec837f55671fc2d6043f67bc9ea39a0cf69f1e518ac96e2
  0xc763f63c611476fe3fd9057cd6da59ce680aed8a9a07cbbc81d76ea6526a968d
  0xae39a106077db32a88f88895a1162ff8e115d4742d76b683dcd415422c36792a
  0x719bc21f6202981419f6411001726914619cb91d4c248e1c22649403d887da0d
  0x8eba77cd17bd2fccb39204ec99813dc4205ba760281a1d8516c62f3a9d7aef2a
  0xa791115642712f6c9c66744b9b88ab9a27d498830803b581f09b533397925b79
  0x021a1a6590d0f30a23ea5c7a3c48c5dc8412c58f584a44922b1a54ad0c6dfe58
```

## How it works

1. **The leaves.** Each line of the list becomes one hash, made from the address and the amount.
2. **The tree.** Two hashes are joined and hashed again, level by level, until one is left. This
   is the root. If one amount changes, the root changes. When a level has an odd number of
   hashes, the last one moves up as it is.
3. **The contract** gets the root and the tokens. The list and the tree stay on Omar's computer.
   He can publish them, because they are not secret.
4. **The proof** is the neighbour on each level. For 1,000 entries that is 10 hashes at most, and
   for a million entries it is 20. My beginner project
   [merkle-tree-verifier](https://github.com/ijlaltauqir/merkle-tree-verifier) shows the same in
   Python.
5. **The claim.** Ali sends only the amount and the proof. The contract takes his address from
   the transaction, makes the leaf itself, and climbs up. If it arrives at the root, Ali is on
   the list with this amount.
6. **Only once.** The contract writes down that Ali has claimed, and only then sends the tokens.
7. **The end.** After 30 days nobody can claim any more. The rest goes back to Omar.

### Two small rules that matter

**A leaf is hashed twice, a node only once.** An entry has 64 bytes: 32 for the address and 32
for the amount. The two hashes below a node also have 64 bytes together. If both were hashed the
same way, the inside of a node could be passed off as an entry. My beginner project used a
different first byte against this. Hashing twice does the same job. OpenZeppelin warns about
entries of 64 bytes in its `MerkleProof` library, and its own tree library hashes them twice too.

**In every pair, the smaller hash goes first.** Then a proof is just a list of hashes. It does not
have to say "left" or "right".

With these two rules, OpenZeppelin's own `MerkleProof` accepts my proofs too. The tests check this
for every place in lists of 1 to 33 entries.

## Attacks, and the tests that cover them

All of these tests are in `test/airdrop.test.js`. The tests for the list, the tree and the
commands are in `test/tree.test.js`.

| Attack | What stops it | Test |
|---|---|---|
| Claim twice | the contract remembers who has claimed | "A double claim is refused" |
| Claim again while the first payment is still running | it is written down before the tokens are sent | "A double claim is refused while the first claim is still being paid" |
| Use somebody else's proof | the caller's address is part of the leaf | "Somebody else's proof is useless for a person who is not on the list" |
| Use the proof of somebody who gets more | the same | "Somebody else's proof is useless for a person on the list who wants a bigger amount" |
| Copy a proof and send it first, to block the real person | a refused claim changes nothing | "Somebody else's proof does not stop the owner of the proof, not even when the thief comes first" |
| Ask for a different amount | the amount is part of the leaf | "A changed amount is refused, even when it differs by the smallest unit" |
| Pass an inner node as a leaf | the contract makes the leaf itself | "An inner node passed as a leaf fails here on every level, because the contract makes the leaf itself" |
| Find a node that looks like an entry inside | a leaf is hashed twice | "An inner node passed as a leaf fails even when the inside of a node looks exactly like an entry" |
| Change the proof | the climb ends somewhere else | "A changed proof is refused when a hash is wrong, missing, extra or in the wrong place" |
| Claim after the end | the clock is checked in every call | "The end of the airdrop lets people claim until the last second, but not after it" |

The trick with the inner node is a real attack. The test "is paid by an airdrop that takes the
leaf from the caller" lets Zain climb up in `TrustingAirdrop`. He has one entry and is paid 11
times: for his leaf, and for each of the 10 nodes above it.

One more test lets all 1,000 addresses claim, one after the other. Each one gets exactly the amount
from the list, and at the end the contract is empty.

I also broke the contracts and the scripts on purpose, in 71 ways. The tests noticed every one of
them. Before that, one change got through: a `-1` in `scripts/tree.js` made no difference. It was
not needed, so I removed it.

## Run the tests

```
npm test
```

29 tests. GitHub also runs them after every push.

## Can you explain it?

1. The contract makes the leaf itself. What could Zain do if he was allowed to send a ready-made
   leaf, and why does a correct proof not help against that?
2. Hina sees Sara's claim before it is in a block, copies the amount and the proof, and pays more
   gas to be first. What happens to Hina, and what happens to Sara?
3. A leaf is hashed twice and a node only once. What could go wrong if both were hashed once?
4. The list grows from 1,000 to 2,000 entries. What gets bigger: the data in the contract, the
   proof, or both? By how much?
5. On day 2 Omar notices that he forgot somebody. Why can he not just change the root, and why is
   that good for everybody else?

## Limits

- The contract cannot know if the list is fair or correct. A mistake in the list cannot be fixed
  after the start. Omar can only start a second airdrop.
- The contract does not check that it holds enough tokens for everybody. If there are too few, the
  last ones are refused until somebody sends more. Compare its balance with `npm run -s root`.
- The list has to stay available. Without it, nobody can make a proof any more.
- Everybody claims for themselves and pays their own gas. A contract that cannot call `claim`
  never gets its tokens.
- One person with ten addresses on the list gets ten payments. The contract sees only addresses.
- Some tokens take a fee from every transfer. With such a token, people would get a little less.
- `npm audit` lists a problem in `zod`, a package that Hardhat uses to read its settings. There
  was no fixed version for Hardhat when I made this. It is only a tool on your own computer and
  not part of the contracts.
- Nobody has audited these contracts. Do not use them for real tokens.

Written with Claude as a coding partner.
