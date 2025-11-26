# 🎲 SicBo Game - Private 3 Dice Game on FHEVM

A fully private SicBo (3 dice) game built on FHEVM (Fully Homomorphic Encryption Virtual Machine), featuring encrypted on-chain operations, ERC20 token support, and a modern 3D animated UI.

## ✨ Features

- **🔒 Fully Private**: Dice rolls and payouts are encrypted on-chain using FHEVM
- **🎲 3D Dice Animation**: Beautiful 3D animated dice with rolling effects
- **💰 ERC20 Token Support**: Uses DICE token for betting instead of ETH
- **🎯 Multiple Bet Types**: 
  - Big/Small (4-10 vs 11-17)
  - Sum Exact (bet on exact sum)
  - Any Triple (any matching triple)
  - Specific Triple (specific number triple)
  - Single Number (bet on a specific number appearing)
- **🎨 Modern UI**: Gradient backgrounds, smooth animations, and responsive design
- **📊 Table View**: Clean table layout for viewing all rounds
- **💾 Local Caching**: Dice values cached to avoid repeated decryption

## 🏗️ Architecture

### Smart Contracts
- **PrivateSicBo.sol**: Main game contract with FHE operations
- **DICE.sol**: ERC20 token contract for betting

### Frontend
- **React + TypeScript**: Modern frontend framework
- **Ethers.js v6**: Ethereum interaction library
- **FHEVM Relayer SDK**: For encryption/decryption operations
- **3D Dice Component**: Custom animated dice with CSS 3D transforms

## 📋 Prerequisites

- Node.js 18+ and npm/yarn
- MetaMask or compatible Web3 wallet
- Access to Sepolia testnet (or your target network)
- FHEVM Relayer access (for encryption/decryption)

## 🚀 Quick Start

### 1. Clone Repository

```bash
git clone <repository-url>
cd 3dice
```

### 2. Install Dependencies

```bash
# Install contract dependencies
cd contracts
npm install

# Install frontend dependencies
cd ../frontend
npm install
```

### 3. Configure Environment

Create `.env` file in `contracts/` directory:

```env
PRIVATE_KEY=your_private_key_here
SEPOLIA_RPC_URL=https://sepolia.infura.io/v3/your_key
ETHERSCAN_API_KEY=your_etherscan_key
```

### 4. Deploy Contracts

```bash
cd contracts

# Deploy DICE token
npm run deploy:dice

# Deploy PrivateSicBo contract
npm run deploy:sicbo

# Set token address in contract
npm run set:token

# Fund contract with DICE tokens
npm run fund:contract

# Or run all setup at once
npm run setup:all
```

### 5. Update Frontend Configuration

After deployment, update `frontend/src/utils/sicBoUtils.ts` with your contract addresses:

```typescript
export const CONTRACT_ADDRESS = "0xYourPrivateSicBoAddress";
export const DICE_TOKEN_ADDRESS = "0xYourDICEAddress";
```

Or the addresses will be automatically loaded from `frontend/src/deployments/` JSON files.

### 6. Run Frontend

```bash
cd frontend
npm run dev
```

Open `http://localhost:5173` in your browser.

## 🎮 How to Play

1. **Connect Wallet**: Click "Connect Wallet" and approve MetaMask connection
2. **Approve Tokens**: Click "Approve" to allow the contract to spend your DICE tokens
3. **Place Bet**:
   - Select bet type (Big/Small, Sum Exact, etc.)
   - Choose your bet parameters
   - Enter stake amount (max 18 DICE)
   - Click "Place Bet"
4. **Decrypt Dice**: Click "🔐 Decrypt" to reveal the dice results (requires signature)
5. **Settle**: Click "💰 Settle" to request settlement, then "✅ Finalize" to complete
6. **View Results**: Check your rounds table for win/loss status

## 🎲 Bet Types Explained

### Big/Small
- **Small**: Sum of 4-10 (loses on any triple)
- **Big**: Sum of 11-17 (loses on any triple)
- **Payout**: 1:1

### Sum Exact
- Bet on exact sum of three dice (3-18)
- **Payout**: Varies by sum (higher for rare sums)

### Any Triple
- All three dice show the same number (1-1-1, 2-2-2, etc.)
- **Payout**: 30:1

### Specific Triple
- All three dice show a specific number (e.g., 3-3-3)
- **Payout**: 180:1

### Single Number
- A specific number appears on at least one die
- **Payout**: Varies by number of occurrences

## 🔧 Technical Details

### FHEVM Integration
- Dice values are encrypted as `euint8` on-chain
- Payouts computed in encrypted form (`euint64`)
- Public decryption for payouts (anyone can decrypt)
- User decryption for dice (requires user's private key)

### Randomness
The contract uses a hash chain with multiple entropy sources:
- Block timestamp
- Block prevrandao
- Transaction counter
- Sender address
- Block number
- Gas limit
- Gas left
- Die index

### Security Features
- Maximum stake limit (18 DICE) to prevent overflow
- Encrypted operations prevent front-running
- On-chain verification of decryptions
- ERC20 token standard compliance

## 📁 Project Structure

```
3dice/
├── contracts/
│   ├── contracts/
│   │   ├── PrivateSicBo.sol      # Main game contract
│   │   ├── DICE.sol              # ERC20 token
│   │   └── IERC20.sol            # ERC20 interface
│   ├── scripts/
│   │   ├── deploy-sicbo.ts       # Deploy game contract
│   │   ├── deploy-dice.ts        # Deploy token
│   │   ├── set-token.ts          # Set token address
│   │   └── fund-contract.ts      # Fund contract
│   └── hardhat.config.ts
├── frontend/
│   ├── src/
│   │   ├── App.tsx               # Main app component
│   │   ├── components/
│   │   │   ├── Dice3D.tsx        # 3D dice component
│   │   │   └── FhevmProvider.tsx # FHEVM context
│   │   └── utils/
│   │       └── sicBoUtils.ts     # Contract utilities
│   └── package.json
└── README.md
```

## 🎨 UI Features

- **3D Dice Animation**: Realistic 3D dice with rolling animation
- **Gradient Backgrounds**: Modern purple gradient theme
- **Table Layout**: Clean table view for rounds
- **Hover Effects**: Interactive buttons and cards
- **Responsive Design**: Works on desktop and mobile
- **Status Indicators**: Visual status badges for rounds

## 🐛 Troubleshooting

### "Stake too large" Error
- Maximum stake is 18 DICE tokens
- Reduce your stake amount

### Decryption Fails
- Ensure you have FHEVM Relayer access
- Check browser console for errors
- Try refreshing and reconnecting wallet

### Contract Not Found
- Verify contract addresses in `sicBoUtils.ts`
- Check deployment JSON files in `frontend/src/deployments/`
- Ensure you're on the correct network (Sepolia)

### Transaction Fails
- Check you have enough ETH for gas
- Verify token approval is sufficient
- Ensure contract has enough DICE tokens for payouts

## 📝 Development

### Compile Contracts
```bash
cd contracts
npx hardhat compile
```

### Run Tests
```bash
cd contracts
npx hardhat test
```

### Build Frontend
```bash
cd frontend
npm run build
```

## 🔐 Security Considerations

- This is a demonstration project - not audited for production use
- Private keys should never be committed to the repository
- Use testnet tokens only for testing
- FHEVM operations require relayer infrastructure

## 📄 License

This project is for educational purposes. Use at your own risk.

## 🙏 Acknowledgments

- FHEVM team for the homomorphic encryption infrastructure
- Zama for FHE technology
- OpenZeppelin for ERC20 standard

## 📞 Support

For issues or questions, please open an issue on the repository.

---

**Enjoy playing SicBo! 🎲🎲🎲**
