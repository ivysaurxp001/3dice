import { useState, useEffect } from 'react'
import { BrowserProvider } from 'ethers'
import { useFhevm } from './components/FhevmProvider'
import { DiceRoll } from './components/Dice3D'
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
    getTokenAddress,
    getTokenBalance,
    getTokenDecimals,
    approveToken,
    CONTRACT_ADDRESS,
} from './utils/sicBoUtils'
import { ethers } from 'ethers'

function App() {
    const { isInitialized, account, connect } = useFhevm();
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState<string>('');
    const [stakeAmount, setStakeAmount] = useState('1'); // Token amount (not ETH) - max 10 DICE
    const [selectedBetType, setSelectedBetType] = useState<BetType>(BetType.BigSmall);
    const [betParamA, setBetParamA] = useState<number>(1); // 0=Small, 1=Big for BigSmall
    const [playerRounds, setPlayerRounds] = useState<RoundData[]>([]);
    const [tokenAddress, setTokenAddress] = useState<string>('');
    const [tokenBalance, setTokenBalance] = useState<bigint>(0n);
    const [tokenDecimals, setTokenDecimals] = useState<number>(18);
    const [rollingDice, setRollingDice] = useState<{ [roundId: number]: boolean }>({});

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
            
            // Load cached dice from localStorage
            const diceCacheKey = `dice_cache_${account}`;
            const cachedDice = JSON.parse(localStorage.getItem(diceCacheKey) || '{}');
            
            const rounds: RoundData[] = [];
            for (const roundId of roundIds) {
                const round = await getRoundData(roundId, provider);
                if (round) {
                    // Check if dice are cached
                    if (round.dice.d1 === null && cachedDice[roundId]) {
                        round.dice = cachedDice[roundId];
                    }
                    // Don't auto-decrypt on load - user can click "Decrypt Dice" button when needed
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
        
        // Validate stake amount
        const stakeNum = parseFloat(stakeAmount);
        if (isNaN(stakeNum) || stakeNum <= 0) {
            setMessage("Error: Invalid stake amount");
            return;
        }
        if (stakeNum > 18) {
            setMessage("Error: Maximum stake is 18 DICE tokens");
            return;
        }
        
        setLoading(true);
        try {
            const provider = new BrowserProvider(window.ethereum);
            const signer = await provider.getSigner();
            
            // Convert stake amount to token's smallest unit
            const stakeAmountBigInt = ethers.parseUnits(stakeAmount, tokenDecimals);
            
            // Double check the amount doesn't exceed uint64.max
            const maxStake = 18n * 10n**18n; // 18 tokens
            if (stakeAmountBigInt > maxStake) {
                setMessage("Error: Stake amount too large (max 18 DICE)");
                setLoading(false);
                return;
            }
            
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
        
        // Start rolling animation
        setRollingDice(prev => ({ ...prev, [roundId]: true }));
        
        try {
            const provider = new BrowserProvider(window.ethereum);
            const [d1, d2, d3] = await getDiceHandles(roundId, provider);
            const decrypted = await decryptDice([d1, d2, d3], account);
            
            if (decrypted) {
                // Save to cache
                const diceCacheKey = `dice_cache_${account}`;
                const cachedDice = JSON.parse(localStorage.getItem(diceCacheKey) || '{}');
                cachedDice[roundId] = {
                    d1: decrypted[0],
                    d2: decrypted[1],
                    d3: decrypted[2],
                };
                localStorage.setItem(diceCacheKey, JSON.stringify(cachedDice));
                
                // Stop rolling animation after a delay
                setTimeout(() => {
                    setRollingDice(prev => ({ ...prev, [roundId]: false }));
                }, 1000);
                
                setMessage(`Dice: ${decrypted[0]}, ${decrypted[1]}, ${decrypted[2]}`);
                await loadPlayerRounds();
            } else {
                setRollingDice(prev => ({ ...prev, [roundId]: false }));
                setMessage("Failed to decrypt dice");
            }
        } catch (error: any) {
            console.error("Decrypt dice error:", error);
            setRollingDice(prev => ({ ...prev, [roundId]: false }));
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
        <div style={{ 
            padding: '12px', 
            maxWidth: '100%', 
            margin: '0 auto',
            height: '100vh',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
            fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
        }}>
            {/* Compact Header */}
            <div style={{ 
                display: 'flex', 
                justifyContent: 'space-between', 
                alignItems: 'center',
                padding: '12px 16px',
                background: 'rgba(255, 255, 255, 0.95)',
                borderRadius: '12px',
                marginBottom: '12px',
                flexShrink: 0,
                boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
            }}>
                <h1 style={{ margin: 0, fontSize: '22px', fontWeight: 'bold', background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>🎲 SicBo Game</h1>
                <div style={{ display: 'flex', gap: '15px', alignItems: 'center', fontSize: '14px' }}>
                    {account ? (
                        <>
                            <span><strong>Account:</strong> {account.slice(0, 6)}...{account.slice(-4)}</span>
                            {tokenBalance > 0n && (
                                <span><strong>Balance:</strong> {ethers.formatUnits(tokenBalance, tokenDecimals)} DICE</span>
                            )}
                            <button 
                                onClick={handleApproveToken}
                                disabled={loading}
                                style={{ padding: '6px 12px', fontSize: '12px', background: '#007bff', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
                            >
                                Approve
                            </button>
                        </>
                    ) : (
                        <button onClick={connect} style={{ padding: '8px 16px', fontSize: '14px', background: '#28a745', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>
                            Connect Wallet
                        </button>
                    )}
                </div>
            </div>

            {message && (
                <div style={{ 
                    padding: '8px', 
                    marginBottom: '10px',
                    background: message.includes('Error') || message.includes('failed') ? '#f8d7da' : '#d4edda',
                    color: message.includes('Error') || message.includes('failed') ? '#721c24' : '#155724',
                    borderRadius: '4px',
                    fontSize: '14px',
                    flexShrink: 0
                }}>
                    {message}
                </div>
            )}

            {isInitialized && account && (
                <div style={{ 
                    display: 'grid', 
                    gridTemplateColumns: '320px 1fr', 
                    gap: '10px',
                    flex: 1,
                    overflow: 'hidden',
                    minHeight: 0
                }}>
                    {/* Betting Section - Left Sidebar */}
                    <div style={{ 
                        padding: '16px', 
                        background: 'rgba(255, 255, 255, 0.95)', 
                        borderRadius: '12px',
                        overflowY: 'auto',
                        height: '100%',
                        boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
                    }}>
                        <h2 style={{ marginTop: 0, fontSize: '20px', fontWeight: 'bold', color: '#333', marginBottom: '16px' }}>Place Bet</h2>
                        
                        <div style={{ marginBottom: '12px' }}>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '13px' }}>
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
                                style={{ 
                                    padding: '8px', 
                                    fontSize: '14px', 
                                    width: '100%',
                                    border: '1px solid #ddd',
                                    borderRadius: '6px',
                                    background: 'white',
                                    cursor: 'pointer'
                                }}
                            >
                                <option value={BetType.BigSmall}>Big/Small</option>
                                <option value={BetType.SumExact}>Sum Exact</option>
                                <option value={BetType.AnyTriple}>Any Triple</option>
                                <option value={BetType.SpecificTriple}>Specific Triple</option>
                                <option value={BetType.SingleNumber}>Single Number</option>
                            </select>
                        </div>

                        {selectedBetType === BetType.BigSmall && (
                            <div style={{ marginBottom: '12px' }}>
                                <label style={{ display: 'block', marginBottom: '4px', fontSize: '13px' }}>
                                    <strong>Choose:</strong>
                                </label>
                                <select 
                                    value={betParamA} 
                                    onChange={(e) => setBetParamA(Number(e.target.value))}
                                    style={{ padding: '6px', fontSize: '14px', width: '100%' }}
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
                                    style={{ padding: '6px', fontSize: '14px', width: '100%' }}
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
                                    style={{ padding: '6px', fontSize: '14px', width: '100%' }}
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
                                    style={{ padding: '6px', fontSize: '14px', width: '100%' }}
                                />
                            </div>
                        )}

                        <div style={{ marginBottom: '12px' }}>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '13px' }}>
                                <strong>Stake (DICE):</strong>
                            </label>
                                <input 
                                type="text" 
                                value={stakeAmount} 
                                onChange={(e) => {
                                    const value = e.target.value;
                                    if (value === '' || /^\d*\.?\d*$/.test(value)) {
                                        setStakeAmount(value);
                                    }
                                }}
                                style={{ 
                                    padding: '8px', 
                                    fontSize: '14px', 
                                    width: '100%',
                                    border: '1px solid #ddd',
                                    borderRadius: '6px',
                                    background: 'white'
                                }}
                                placeholder="1"
                            />
                            <p style={{ fontSize: '11px', color: '#666', marginTop: '4px', marginBottom: 0 }}>
                                Max: 18 DICE
                            </p>
                        </div>

                        <button 
                            onClick={handlePlaceBet}
                            disabled={loading}
                            style={{ 
                                padding: '12px', 
                                fontSize: '15px', 
                                background: loading ? '#ccc' : 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                                color: 'white', 
                                border: 'none', 
                                borderRadius: '8px',
                                cursor: loading ? 'not-allowed' : 'pointer',
                                width: '100%',
                                fontWeight: 'bold',
                                boxShadow: loading ? 'none' : '0 4px 12px rgba(102, 126, 234, 0.4)',
                                transition: 'all 0.3s ease',
                                transform: loading ? 'none' : 'translateY(0)'
                            }}
                            onMouseEnter={(e) => {
                                if (!loading) {
                                    e.currentTarget.style.transform = 'translateY(-2px)';
                                    e.currentTarget.style.boxShadow = '0 6px 16px rgba(102, 126, 234, 0.5)';
                                }
                            }}
                            onMouseLeave={(e) => {
                                if (!loading) {
                                    e.currentTarget.style.transform = 'translateY(0)';
                                    e.currentTarget.style.boxShadow = '0 4px 12px rgba(102, 126, 234, 0.4)';
                                }
                            }}
                        >
                            {loading ? 'Placing...' : '🎲 Place Bet'}
                        </button>
                    </div>

                    {/* Player Rounds Section - Right Side */}
                    <div style={{ 
                        padding: '12px', 
                        background: 'rgba(255, 255, 255, 0.95)', 
                        borderRadius: '12px',
                        overflow: 'hidden',
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexShrink: 0 }}>
                            <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 'bold', color: '#333' }}>Your Rounds</h2>
                            <button 
                                onClick={loadPlayerRounds}
                                disabled={loading}
                                style={{ padding: '6px 12px', fontSize: '12px', background: '#6c757d', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
                            >
                                🔄
                            </button>
                        </div>

                        {playerRounds.length === 0 ? (
                            <p style={{ color: '#666', fontStyle: 'italic', textAlign: 'center', marginTop: '20px' }}>No rounds yet. Place your first bet!</p>
                        ) : (
                            <div style={{ 
                                overflowY: 'auto',
                                flex: 1,
                                minHeight: 0
                            }}>
                                <table style={{ 
                                    width: '100%', 
                                    borderCollapse: 'collapse',
                                    fontSize: '13px'
                                }}>
                                    <thead style={{ 
                                        position: 'sticky', 
                                        top: 0, 
                                        background: 'rgba(255, 255, 255, 0.98)',
                                        zIndex: 10,
                                        boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
                                    }}>
                                        <tr>
                                            <th style={{ padding: '10px', textAlign: 'left', fontWeight: 'bold', borderBottom: '2px solid #ddd' }}>Round</th>
                                            <th style={{ padding: '10px', textAlign: 'left', fontWeight: 'bold', borderBottom: '2px solid #ddd' }}>Bet</th>
                                            <th style={{ padding: '10px', textAlign: 'left', fontWeight: 'bold', borderBottom: '2px solid #ddd' }}>Stake</th>
                                            <th style={{ padding: '10px', textAlign: 'center', fontWeight: 'bold', borderBottom: '2px solid #ddd' }}>Dice</th>
                                            <th style={{ padding: '10px', textAlign: 'center', fontWeight: 'bold', borderBottom: '2px solid #ddd' }}>Result</th>
                                            <th style={{ padding: '10px', textAlign: 'center', fontWeight: 'bold', borderBottom: '2px solid #ddd' }}>Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {playerRounds.map((round, index) => (
                                            <tr 
                                                key={round.roundId}
                                                style={{ 
                                                    background: index % 2 === 0 ? 'rgba(255, 255, 255, 0.5)' : 'rgba(248, 249, 250, 0.5)',
                                                    borderBottom: '1px solid #eee',
                                                    transition: 'all 0.2s ease'
                                                }}
                                                onMouseEnter={(e) => {
                                                    e.currentTarget.style.background = round.settled 
                                                        ? 'rgba(212, 237, 218, 0.8)' 
                                                        : 'rgba(255, 243, 205, 0.8)';
                                                }}
                                                onMouseLeave={(e) => {
                                                    e.currentTarget.style.background = index % 2 === 0 
                                                        ? 'rgba(255, 255, 255, 0.5)' 
                                                        : 'rgba(248, 249, 250, 0.5)';
                                                }}
                                            >
                                                <td style={{ padding: '12px' }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                        <strong style={{ fontSize: '14px' }}>#{round.roundId}</strong>
                                                        <span style={{ 
                                                            padding: '2px 6px', 
                                                            background: round.settled ? '#28a745' : round.settleRequested ? '#17a2b8' : '#ffc107',
                                                            color: 'white',
                                                            borderRadius: '4px',
                                                            fontSize: '10px',
                                                            fontWeight: 'bold'
                                                        }}>
                                                            {round.settled ? '✓' : round.settleRequested ? '...' : '●'}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td style={{ padding: '12px' }}>
                                                    <div>
                                                        <div style={{ fontWeight: 'bold', marginBottom: '2px' }}>
                                                            {getBetTypeName(round.betType)}
                                                        </div>
                                                        <div style={{ color: '#666', fontSize: '12px' }}>
                                                            {getBetDescription(round.betType, round.a)}
                                                        </div>
                                                    </div>
                                                </td>
                                                <td style={{ padding: '12px', fontWeight: 'bold' }}>
                                                    {ethers.formatUnits(round.stakeWei, tokenDecimals)} DICE
                                                </td>
                                                <td style={{ padding: '12px', textAlign: 'center' }}>
                                                    {round.dice.d1 !== null ? (
                                                        <div style={{ 
                                                            padding: '8px',
                                                            background: 'rgba(102, 126, 234, 0.1)',
                                                            borderRadius: '8px',
                                                            display: 'inline-block'
                                                        }}>
                                                            <DiceRoll 
                                                                d1={round.dice.d1} 
                                                                d2={round.dice.d2} 
                                                                d3={round.dice.d3}
                                                                rolling={rollingDice[round.roundId] || false}
                                                            />
                                                        </div>
                                                    ) : (
                                                        <button 
                                                            onClick={() => handleDecryptDice(round.roundId)}
                                                            disabled={loading}
                                                            style={{ 
                                                                padding: '6px 12px', 
                                                                fontSize: '11px', 
                                                                background: loading ? '#ccc' : 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', 
                                                                color: 'white', 
                                                                border: 'none', 
                                                                borderRadius: '4px', 
                                                                cursor: loading ? 'not-allowed' : 'pointer',
                                                                fontWeight: 'bold',
                                                                boxShadow: loading ? 'none' : '0 2px 4px rgba(102, 126, 234, 0.3)'
                                                            }}
                                                        >
                                                            🔐 Decrypt
                                                        </button>
                                                    )}
                                                </td>
                                                <td style={{ padding: '12px', textAlign: 'center' }}>
                                                    {round.settled ? (
                                                        <div style={{ 
                                                            color: round.clearPayoutWei > 0n ? '#28a745' : '#dc3545',
                                                            fontWeight: 'bold',
                                                            fontSize: '14px'
                                                        }}>
                                                            {round.clearPayoutWei > 0n 
                                                                ? `+${ethers.formatUnits(round.clearPayoutWei, tokenDecimals)} DICE`
                                                                : 'Lost'
                                                            }
                                                        </div>
                                                    ) : (
                                                        <span style={{ color: '#999', fontStyle: 'italic' }}>-</span>
                                                    )}
                                                </td>
                                                <td style={{ padding: '12px', textAlign: 'center' }}>
                                                    {!round.settleRequested && !round.settled && (
                                                        <button 
                                                            onClick={() => handleRequestSettle(round.roundId)}
                                                            disabled={loading}
                                                            style={{ 
                                                                padding: '6px 12px', 
                                                                fontSize: '12px',
                                                                background: loading ? '#ccc' : 'linear-gradient(135deg, #007bff 0%, #0056b3 100%)',
                                                                color: 'white',
                                                                border: 'none',
                                                                borderRadius: '4px',
                                                                cursor: loading ? 'not-allowed' : 'pointer',
                                                                fontWeight: 'bold',
                                                                boxShadow: loading ? 'none' : '0 2px 4px rgba(0, 123, 255, 0.3)',
                                                                transition: 'all 0.2s ease'
                                                            }}
                                                            onMouseEnter={(e) => {
                                                                if (!loading) {
                                                                    e.currentTarget.style.transform = 'scale(1.05)';
                                                                    e.currentTarget.style.boxShadow = '0 3px 6px rgba(0, 123, 255, 0.4)';
                                                                }
                                                            }}
                                                            onMouseLeave={(e) => {
                                                                if (!loading) {
                                                                    e.currentTarget.style.transform = 'scale(1)';
                                                                    e.currentTarget.style.boxShadow = '0 2px 4px rgba(0, 123, 255, 0.3)';
                                                                }
                                                            }}
                                                        >
                                                            💰 Settle
                                                        </button>
                                                    )}
                                                    {round.settleRequested && !round.settled && (
                                                        <button 
                                                            onClick={() => handleFinalizeSettle(round.roundId)}
                                                            disabled={loading}
                                                            style={{ 
                                                                padding: '6px 12px', 
                                                                fontSize: '12px',
                                                                background: loading ? '#ccc' : 'linear-gradient(135deg, #17a2b8 0%, #138496 100%)',
                                                                color: 'white',
                                                                border: 'none',
                                                                borderRadius: '4px',
                                                                cursor: loading ? 'not-allowed' : 'pointer',
                                                                fontWeight: 'bold',
                                                                boxShadow: loading ? 'none' : '0 2px 4px rgba(23, 162, 184, 0.3)',
                                                                transition: 'all 0.2s ease'
                                                            }}
                                                            onMouseEnter={(e) => {
                                                                if (!loading) {
                                                                    e.currentTarget.style.transform = 'scale(1.05)';
                                                                    e.currentTarget.style.boxShadow = '0 3px 6px rgba(23, 162, 184, 0.4)';
                                                                }
                                                            }}
                                                            onMouseLeave={(e) => {
                                                                if (!loading) {
                                                                    e.currentTarget.style.transform = 'scale(1)';
                                                                    e.currentTarget.style.boxShadow = '0 2px 4px rgba(23, 162, 184, 0.3)';
                                                                }
                                                            }}
                                                        >
                                                            ✅ Finalize
                                                        </button>
                                                    )}
                                                    {round.settled && (
                                                        <span style={{ color: '#28a745', fontSize: '18px' }}>✓</span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

export default App;
