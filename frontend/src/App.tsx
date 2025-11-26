import { useState, useEffect } from 'react'
import { BrowserProvider } from 'ethers'
import { useFhevm } from './components/FhevmProvider'
import { 
    BetType,
    RoundData,
    placeBet,
    getDiceHandles,
    decryptDice,
    requestSettle,
    finalizeSettle,
    getRoundData,
    getPlayerRounds,
    getRoundsCount,
    getTokenAddress,
    getTokenBalance,
    getTokenDecimals,
    approveToken,
    CONTRACT_ADDRESS,
} from './utils/sicBoUtils'
import { ethers } from 'ethers'

function App() {
    const { isInitialized, account, connect, error } = useFhevm();
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState<string>('');
    const [stakeAmount, setStakeAmount] = useState('100'); // Token amount (not ETH)
    const [selectedBetType, setSelectedBetType] = useState<BetType>(BetType.BigSmall);
    const [betParamA, setBetParamA] = useState<number>(1); // 0=Small, 1=Big for BigSmall
    const [playerRounds, setPlayerRounds] = useState<RoundData[]>([]);
    const [selectedRound, setSelectedRound] = useState<RoundData | null>(null);
    const [tokenAddress, setTokenAddress] = useState<string>('');
    const [tokenBalance, setTokenBalance] = useState<bigint>(0n);
    const [tokenDecimals, setTokenDecimals] = useState<number>(18);

    useEffect(() => {
        if (isInitialized && account) {
            loadTokenInfo();
            loadPlayerRounds();
        }
    }, [isInitialized, account]);

    const loadTokenInfo = async () => {
        if (!window.ethereum || !account) return;
        try {
            const provider = new BrowserProvider(window.ethereum);
            const tokenAddr = await getTokenAddress(provider);
            setTokenAddress(tokenAddr);
            
            if (tokenAddr && tokenAddr !== ethers.ZeroAddress) {
                const decimals = await getTokenDecimals(tokenAddr, provider);
                setTokenDecimals(decimals);
                
                const balance = await getTokenBalance(tokenAddr, account, provider);
                setTokenBalance(balance);
            }
        } catch (error: any) {
            console.error("Load token info error:", error);
        }
    };

    const loadPlayerRounds = async () => {
        if (!window.ethereum || !account) return;
        try {
            setLoading(true);
            const provider = new BrowserProvider(window.ethereum);
            const roundIds = await getPlayerRounds(account, provider);
            
            const rounds: RoundData[] = [];
            for (const roundId of roundIds) {
                const round = await getRoundData(roundId, provider);
                if (round) {
                    // Try to decrypt dice if not already decrypted
                    if (round.dice.d1 === null) {
                        try {
                            const [d1, d2, d3] = await getDiceHandles(roundId, provider);
                            const decrypted = await decryptDice([d1, d2, d3], account);
                            if (decrypted) {
                                round.dice = {
                                    d1: decrypted[0],
                                    d2: decrypted[1],
                                    d3: decrypted[2],
                                };
                            }
                        } catch (err) {
                            console.error("Failed to decrypt dice:", err);
                        }
                    }
                    rounds.push(round);
                }
            }
            setPlayerRounds(rounds.reverse()); // Latest first
        } catch (error: any) {
            console.error("Load rounds error:", error);
            setMessage("Error loading rounds: " + error.message);
        } finally {
            setLoading(false);
        }
    };

    const handlePlaceBet = async () => {
        if (!window.ethereum || !account) return;
        if (!tokenAddress || tokenAddress === ethers.ZeroAddress) {
            setMessage("Error: Token not set in contract");
            return;
        }
        
        setLoading(true);
        try {
            const provider = new BrowserProvider(window.ethereum);
            const signer = await provider.getSigner();
            
            // Convert stake amount to token's smallest unit
            const stakeAmountBigInt = ethers.parseUnits(stakeAmount, tokenDecimals);
            
            const roundId = await placeBet(selectedBetType, betParamA, 0, stakeAmountBigInt, signer);
            setMessage(`Bet placed! Round ID: ${roundId}`);
            
            // Reload token balance and rounds
            await loadTokenInfo();
            await new Promise(resolve => setTimeout(resolve, 2000)); // Wait for block confirmation
            await loadPlayerRounds();
        } catch (error: any) {
            console.error("Place bet error:", error);
            setMessage("Bet failed: " + error.message);
        } finally {
            setLoading(false);
        }
    };

    const handleApproveToken = async () => {
        if (!window.ethereum || !account || !tokenAddress) return;
        setLoading(true);
        try {
            const provider = new BrowserProvider(window.ethereum);
            const signer = await provider.getSigner();
            
            // Approve a large amount to avoid multiple approvals
            const approveAmount = ethers.parseUnits("1000000", tokenDecimals); // Approve 1M tokens
            await approveToken(tokenAddress, CONTRACT_ADDRESS, approveAmount, signer);
            setMessage("Token approved successfully!");
            await loadTokenInfo();
        } catch (error: any) {
            console.error("Approve token error:", error);
            setMessage("Approve failed: " + error.message);
        } finally {
            setLoading(false);
        }
    };

    const handleDecryptDice = async (roundId: number) => {
        if (!window.ethereum || !account) return;
        setLoading(true);
        try {
            const provider = new BrowserProvider(window.ethereum);
            const [d1, d2, d3] = await getDiceHandles(roundId, provider);
            const decrypted = await decryptDice([d1, d2, d3], account);
            
            if (decrypted) {
                setMessage(`Dice: ${decrypted[0]}, ${decrypted[1]}, ${decrypted[2]}`);
                await loadPlayerRounds();
            } else {
                setMessage("Failed to decrypt dice");
            }
        } catch (error: any) {
            console.error("Decrypt dice error:", error);
            setMessage("Decrypt failed: " + error.message);
        } finally {
            setLoading(false);
        }
    };

    const handleRequestSettle = async (roundId: number) => {
        if (!window.ethereum || !account) return;
        setLoading(true);
        try {
            const provider = new BrowserProvider(window.ethereum);
            const signer = await provider.getSigner();
            
            await requestSettle(roundId, signer);
            setMessage("Settlement requested! Now finalizing...");
            
            // Auto finalize after request
            await new Promise(resolve => setTimeout(resolve, 2000));
            await handleFinalizeSettle(roundId);
        } catch (error: any) {
            console.error("Request settle error:", error);
            setMessage("Request settle failed: " + error.message);
        } finally {
            setLoading(false);
        }
    };

    const handleFinalizeSettle = async (roundId: number) => {
        if (!window.ethereum || !account) return;
        setLoading(true);
        try {
            const provider = new BrowserProvider(window.ethereum);
            const signer = await provider.getSigner();
            
            await finalizeSettle(roundId, account, signer);
            setMessage("Settlement finalized! Check your wallet for payout.");
            await loadPlayerRounds();
        } catch (error: any) {
            console.error("Finalize settle error:", error);
            setMessage("Finalize failed: " + error.message);
        } finally {
            setLoading(false);
        }
    };

    const getBetTypeName = (betType: BetType): string => {
        switch (betType) {
            case BetType.BigSmall: return 'Big/Small';
            case BetType.SumExact: return 'Sum Exact';
            case BetType.AnyTriple: return 'Any Triple';
            case BetType.SpecificTriple: return 'Specific Triple';
            case BetType.SingleNumber: return 'Single Number';
            default: return 'Unknown';
        }
    };

    const getBetDescription = (betType: BetType, a: number): string => {
        switch (betType) {
            case BetType.BigSmall: return a === 0 ? 'Small (4-10)' : 'Big (11-17)';
            case BetType.SumExact: return `Sum = ${a}`;
            case BetType.AnyTriple: return 'Any Triple';
            case BetType.SpecificTriple: return `Triple ${a}`;
            case BetType.SingleNumber: return `Number ${a}`;
            default: return 'Unknown';
        }
    };

    return (
        <div style={{ padding: 20, maxWidth: 1200, margin: '0 auto' }}>
            <h1>🎲 Private SicBo - 3 Dice Game</h1>
            
            <div style={{ marginBottom: 20 }}>
                <p><strong>Account:</strong> {account || "Not connected"}</p>
                <p><strong>SDK Status:</strong> {isInitialized ? "✅ Initialized" : "❌ Not Initialized"}</p>
                {error && <p style={{ color: 'red' }}>Error: {error}</p>}
                {message && <p style={{ color: message.includes('Error') || message.includes('failed') ? 'red' : 'green' }}>{message}</p>}
            </div>

            {!account && (
                <button onClick={connect} style={{ padding: '10px 20px', fontSize: '16px', marginBottom: 20 }}>
                    Connect Wallet
                </button>
            )}

            {isInitialized && account && (
                <>
                    {/* Token Info Section */}
                    <div style={{ marginBottom: 20, padding: 15, background: '#e3f2fd', borderRadius: 10 }}>
                        <h3>Token Info</h3>
                        {tokenAddress && tokenAddress !== ethers.ZeroAddress ? (
                            <>
                                <p><strong>Token Address:</strong> {tokenAddress}</p>
                                <p><strong>Your Balance:</strong> {ethers.formatUnits(tokenBalance, tokenDecimals)} DICE</p>
                                <button 
                                    onClick={handleApproveToken}
                                    disabled={loading}
                                    style={{ padding: '8px 16px', fontSize: '14px', marginTop: 10 }}
                                >
                                    Approve Token
                                </button>
                            </>
                        ) : (
                            <p style={{ color: 'orange' }}>⚠️ Token not set in contract. Please set token address first.</p>
                        )}
                    </div>

                    {/* Betting Section */}
                    <div style={{ marginBottom: 30, padding: 20, background: '#f0f0f0', borderRadius: 10 }}>
                        <h2>Place Bet</h2>
                        
                        <div style={{ marginBottom: 15 }}>
                            <label style={{ display: 'block', marginBottom: 5 }}>
                                <strong>Bet Type:</strong>
                            </label>
                            <select 
                                value={selectedBetType} 
                                onChange={(e) => {
                                    setSelectedBetType(Number(e.target.value) as BetType);
                                    // Reset param based on bet type
                                    if (Number(e.target.value) === BetType.BigSmall) {
                                        setBetParamA(1);
                                    } else if (Number(e.target.value) === BetType.SumExact) {
                                        setBetParamA(10);
                                    } else if (Number(e.target.value) === BetType.SpecificTriple || Number(e.target.value) === BetType.SingleNumber) {
                                        setBetParamA(1);
                                    }
                                }}
                                style={{ padding: '8px', fontSize: '16px', width: '200px' }}
                            >
                                <option value={BetType.BigSmall}>Big/Small</option>
                                <option value={BetType.SumExact}>Sum Exact</option>
                                <option value={BetType.AnyTriple}>Any Triple</option>
                                <option value={BetType.SpecificTriple}>Specific Triple</option>
                                <option value={BetType.SingleNumber}>Single Number</option>
                            </select>
                        </div>

                        {selectedBetType === BetType.BigSmall && (
                            <div style={{ marginBottom: 15 }}>
                                <label style={{ display: 'block', marginBottom: 5 }}>
                                    <strong>Choose:</strong>
                                </label>
                                <select 
                                    value={betParamA} 
                                    onChange={(e) => setBetParamA(Number(e.target.value))}
                                    style={{ padding: '8px', fontSize: '16px', width: '200px' }}
                                >
                                    <option value={0}>Small (4-10)</option>
                                    <option value={1}>Big (11-17)</option>
                                </select>
                            </div>
                        )}

                        {selectedBetType === BetType.SumExact && (
                            <div style={{ marginBottom: 15 }}>
                                <label style={{ display: 'block', marginBottom: 5 }}>
                                    <strong>Sum (3-18):</strong>
                                </label>
                                <input 
                                    type="number" 
                                    min="3" 
                                    max="18" 
                                    value={betParamA} 
                                    onChange={(e) => setBetParamA(Number(e.target.value))}
                                    style={{ padding: '8px', fontSize: '16px', width: '200px' }}
                                />
                            </div>
                        )}

                        {selectedBetType === BetType.SpecificTriple && (
                            <div style={{ marginBottom: 15 }}>
                                <label style={{ display: 'block', marginBottom: 5 }}>
                                    <strong>Number (1-6):</strong>
                                </label>
                                <input 
                                    type="number" 
                                    min="1" 
                                    max="6" 
                                    value={betParamA} 
                                    onChange={(e) => setBetParamA(Number(e.target.value))}
                                    style={{ padding: '8px', fontSize: '16px', width: '200px' }}
                                />
                            </div>
                        )}

                        {selectedBetType === BetType.SingleNumber && (
                            <div style={{ marginBottom: 15 }}>
                                <label style={{ display: 'block', marginBottom: 5 }}>
                                    <strong>Number (1-6):</strong>
                                </label>
                                <input 
                                    type="number" 
                                    min="1" 
                                    max="6" 
                                    value={betParamA} 
                                    onChange={(e) => setBetParamA(Number(e.target.value))}
                                    style={{ padding: '8px', fontSize: '16px', width: '200px' }}
                                />
                            </div>
                        )}

                        <div style={{ marginBottom: 15 }}>
                            <label style={{ display: 'block', marginBottom: 5 }}>
                                <strong>Stake (DICE tokens):</strong>
                            </label>
                            <input 
                                type="text" 
                                value={stakeAmount} 
                                onChange={(e) => setStakeAmount(e.target.value)}
                                style={{ padding: '8px', fontSize: '16px', width: '200px' }}
                                placeholder="100"
                            />
                            {tokenBalance > 0n && (
                                <p style={{ fontSize: '12px', color: '#666', marginTop: 5 }}>
                                    Available: {ethers.formatUnits(tokenBalance, tokenDecimals)} DICE
                                </p>
                            )}
                        </div>

                        <button 
                            onClick={handlePlaceBet}
                            disabled={loading}
                            style={{ 
                                padding: '12px 24px', 
                                fontSize: '16px', 
                                background: '#28a745', 
                                color: 'white', 
                                border: 'none', 
                                borderRadius: 5,
                                cursor: loading ? 'not-allowed' : 'pointer'
                            }}
                        >
                            {loading ? 'Placing Bet...' : '🎲 Place Bet'}
                        </button>
                    </div>

                    {/* Player Rounds Section */}
                    <div style={{ marginBottom: 20 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 }}>
                            <h2>Your Rounds</h2>
                            <button 
                                onClick={loadPlayerRounds}
                                disabled={loading}
                                style={{ padding: '8px 16px', fontSize: '14px' }}
                            >
                                🔄 Refresh
                            </button>
                        </div>

                        {playerRounds.length === 0 ? (
                            <p style={{ color: '#666', fontStyle: 'italic' }}>No rounds yet. Place your first bet!</p>
                        ) : (
                            <div style={{ display: 'grid', gap: 15 }}>
                                {playerRounds.map((round) => (
                                    <div 
                                        key={round.roundId}
                                        style={{ 
                                            padding: 15, 
                                            background: round.settled ? '#d4edda' : '#fff3cd', 
                                            border: '2px solid', 
                                            borderColor: round.settled ? '#28a745' : '#ffc107',
                                            borderRadius: 8 
                                        }}
                                    >
                                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                                            <h3 style={{ margin: 0 }}>Round #{round.roundId}</h3>
                                            <span style={{ 
                                                padding: '4px 8px', 
                                                background: round.settled ? '#28a745' : '#ffc107',
                                                color: 'white',
                                                borderRadius: 4,
                                                fontSize: '12px'
                                            }}>
                                                {round.settled ? 'Settled' : round.settleRequested ? 'Settling...' : 'Active'}
                                            </span>
                                        </div>
                                        
                                        <p><strong>Bet:</strong> {getBetTypeName(round.betType)} - {getBetDescription(round.betType, round.a)}</p>
                                        <p><strong>Stake:</strong> {ethers.formatUnits(round.stakeWei, tokenDecimals)} DICE</p>
                                        
                                        {round.dice.d1 !== null ? (
                                            <div style={{ marginBottom: 10 }}>
                                                <strong>Dice:</strong> 
                                                <span style={{ fontSize: '24px', marginLeft: 10 }}>
                                                    🎲{round.dice.d1} 🎲{round.dice.d2} 🎲{round.dice.d3}
                                                </span>
                                            </div>
                                        ) : (
                                            <button 
                                                onClick={() => handleDecryptDice(round.roundId)}
                                                disabled={loading}
                                                style={{ padding: '6px 12px', fontSize: '14px', marginBottom: 10 }}
                                            >
                                                🔐 Decrypt Dice
                                            </button>
                                        )}

                                        {round.settled && (
                                            <p style={{ 
                                                color: round.clearPayoutWei > 0n ? 'green' : 'red',
                                                fontWeight: 'bold',
                                                fontSize: '18px'
                                            }}>
                                                {round.clearPayoutWei > 0n 
                                                    ? `🎉 You won ${ethers.formatUnits(round.clearPayoutWei, tokenDecimals)} DICE!`
                                                    : '😢 You lost this round'
                                                }
                                            </p>
                                        )}

                                        {!round.settleRequested && !round.settled && (
                                            <button 
                                                onClick={() => handleRequestSettle(round.roundId)}
                                                disabled={loading}
                                                style={{ 
                                                    padding: '8px 16px', 
                                                    fontSize: '14px',
                                                    background: '#007bff',
                                                    color: 'white',
                                                    border: 'none',
                                                    borderRadius: 5,
                                                    cursor: loading ? 'not-allowed' : 'pointer'
                                                }}
                                            >
                                                💰 Request Settlement
                                            </button>
                                        )}

                                        {round.settleRequested && !round.settled && (
                                            <button 
                                                onClick={() => handleFinalizeSettle(round.roundId)}
                                                disabled={loading}
                                                style={{ 
                                                    padding: '8px 16px', 
                                                    fontSize: '14px',
                                                    background: '#17a2b8',
                                                    color: 'white',
                                                    border: 'none',
                                                    borderRadius: 5,
                                                    cursor: loading ? 'not-allowed' : 'pointer'
                                                }}
                                            >
                                                ✅ Finalize Settlement
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}

export default App;
