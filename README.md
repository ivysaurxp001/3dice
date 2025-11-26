# Private SicBo (3 Dice) on Zama FHEVM — Project Skeleton

Goal: a **single-round** 3-dice betting game (SicBo-like) where:
- The **3 dice are encrypted on-chain** and only the player can decrypt them (UI can show “all 3 dice”).
- The **payout is settled trustlessly** via **public decryption + on-chain signature verification** (oracle/relayer flow).
- No “encrypt every turn”: each round is `bet()` → (player decrypts dice) → `requestSettle()` → relayer/oracle `publicDecrypt()` → `finalizeSettle()`.

This repo is meant to be dropped into the official **FHEVM Hardhat template**. It follows the documented patterns:
- `FHE.makePubliclyDecryptable(...)`
- `FHE.checkSignatures(handles, abiEncodedCleartexts, decryptionProof)`
- permissions via `FHE.allowThis / FHE.allow` for user decryption

## 1) Install

Start from the FHEVM Hardhat template, then copy these files on top.

```bash
npm install
npx hardhat compile
npx hardhat test
```

## 2) Core flow

### Place a bet (player’s TX)
- `bet(betType, a, b)` with `msg.value = stake`
- Contract generates `d1,d2,d3` encrypted
- Contract computes `encPayout` encrypted (euint64)
- Contract grants:
  - dice decrypt permission to player (so UI can show dice)
  - contract permission to later mark payout publicly decryptable

### Show dice (client-side, private)
Client calls user-decryption on `d1,d2,d3` handles (can be done in **one** relayer “userDecrypt multiple” call).

### Request settle (player’s TX)
- `requestSettle(roundId)` calls `FHE.makePubliclyDecryptable(encPayout)` and emits `SettleRequested`.

### Oracle/Relayer decrypt + finalize (anyone)
- Off-chain: `instance.publicDecrypt([encPayoutHandle])` returns:
  - `abiEncodedClearValues`
  - `decryptionProof`
- On-chain: call `finalizeSettle(roundId, abiEncodedClearValues, decryptionProof)`
  - Contract verifies proof with `FHE.checkSignatures`
  - Transfers the decrypted payout ETH to player

## 3) Bet types implemented

Enum `BetType`:

- `BigSmall` (a=0 small, a=1 big). Triples lose.
- `SumExact` (a = 3..18). Multipliers table (classic-ish).
- `AnyTriple`
- `SpecificTriple` (a = 1..6)
- `SingleNumber` (a = 1..6) payout depends on occurrences (1/2/3).

> Note: these multipliers are configurable constants; tune to your economy.

## 4) Notes about randomness

This skeleton uses encrypted pseudo-random generation (`FHE.randEuint8Bounded`) and maps it to 1..6.
This is OK for dev/testnet exploration, but for production-grade “casino” fairness you’d likely:
- combine with VRF/commit-reveal, or
- accept Zama protocol randomness assumptions for your use case.

---

## Files

- `contracts/PrivateSicBo.sol` — main contract
- `test/PrivateSicBo.ts` — unit tests skeleton (includes settlement verification pattern)
- `scripts/play.ts` — example script showing relayer-sdk usage (SeopliaConfig)
