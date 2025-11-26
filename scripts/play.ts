/**
 * Example "play a round" script against Sepolia (or your configured FHEVM host chain).
 *
 * Requires relayer-sdk config; see docs for SepoliaConfig usage.
 */
import { ethers } from "hardhat";
import { createInstance, SepoliaConfig, initSDK } from "@zama-fhe/relayer-sdk/bundle";

async function main() {
  await initSDK();

  const [player] = await ethers.getSigners();
  const contractAddr = process.env.CONTRACT_ADDRESS;
  if (!contractAddr) throw new Error("Missing CONTRACT_ADDRESS env var");
  const contract = await ethers.getContractAt("PrivateSicBo", contractAddr, player);

  // Create relayer instance (uses Sepolia defaults; override network with hardhat provider)
  const config = { ...SepoliaConfig, network: (ethers.provider as any) };
  const instance = await createInstance(config);

  // 1) bet
  const stake = ethers.parseEther("0.01");
  await (await contract.bet(0, 1, 0, { value: stake })).wait(); // BigSmall, big

  const roundId = await contract.roundsCount();

  // 2) decrypt dice for UI (user decryption)
  const [d1, d2, d3] = await contract.getDiceHandles(roundId);

  // Relayer SDK has user decryption APIs; exact name depends on SDK version you use.
  // Plug your preferred method here.
  // Example (pseudo):
  //   const dice = await instance.userDecrypt([d1, d2, d3], { signer: player, contractAddress: contractAddr });
  //   console.log("Dice:", dice);

  // 3) request settle
  await (await contract.requestSettle(roundId)).wait();

  // 4) public decrypt the payout handle (permissionless)
  const encPayout = await contract.getEncryptedPayoutHandle(roundId);
  const results = await instance.publicDecrypt([encPayout]);

  // 5) finalize on-chain with proof
  const fin = await contract.finalizeSettle(roundId, results.abiEncodedClearValues, results.decryptionProof);
  const finRc = await fin.wait();

  console.log("Settled round", roundId.toString(), "tx =", finRc?.hash);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
