import { useEffect, useState } from 'react';

interface Dice3DProps {
    value: number | null;
    rolling?: boolean;
    delay?: number;
}

export function Dice3D({ value, rolling = false, delay = 0 }: Dice3DProps) {
    const [displayValue, setDisplayValue] = useState<number | null>(value);
    const [isRolling, setIsRolling] = useState(rolling);

    useEffect(() => {
        if (rolling) {
            setIsRolling(true);
            const rollInterval = setInterval(() => {
                setDisplayValue(Math.floor(Math.random() * 6) + 1);
            }, 100);

            const stopTimeout = setTimeout(() => {
                clearInterval(rollInterval);
                setIsRolling(false);
                setDisplayValue(value);
            }, 1000 + delay);

            return () => {
                clearInterval(rollInterval);
                clearTimeout(stopTimeout);
            };
        } else {
            setDisplayValue(value);
            setIsRolling(false);
        }
    }, [value, rolling, delay]);

    const getDiceFace = (val: number | null): number[] => {
        if (val === null || val < 1 || val > 6) return [];
        const dots: { [key: number]: number[] } = {
            1: [4], // center
            2: [0, 8], // top-left, bottom-right
            3: [0, 4, 8], // top-left, center, bottom-right
            4: [0, 2, 6, 8], // corners
            5: [0, 2, 4, 6, 8], // corners + center
            6: [0, 1, 2, 6, 7, 8], // left and right columns
        };
        return dots[val] || [];
    };

    const dots = getDiceFace(displayValue);

    return (
        <div
            style={{
                perspective: '1000px',
                display: 'inline-block',
                margin: '0 4px'
            }}
        >
            <div
                style={{
                    width: '50px',
                    height: '50px',
                    position: 'relative',
                    transformStyle: 'preserve-3d',
                    transform: isRolling
                        ? `rotateX(${Math.random() * 360}deg) rotateY(${Math.random() * 360}deg) rotateZ(${Math.random() * 360}deg)`
                        : 'rotateX(0deg) rotateY(0deg) rotateZ(0deg)',
                    transition: isRolling ? 'none' : 'transform 0.6s ease-out',
                    animation: isRolling ? 'roll 1s infinite' : 'none',
                }}
            >
                {/* Dice faces - 6 sides */}
                {[0, 1, 2, 3, 4, 5].map((face) => {
                    const faceDots = getDiceFace(face + 1);
                    const rotations = [
                        'rotateX(0deg) translateZ(25px)', // front
                        'rotateX(180deg) translateZ(25px)', // back
                        'rotateY(90deg) translateZ(25px)', // right
                        'rotateY(-90deg) translateZ(25px)', // left
                        'rotateX(90deg) translateZ(25px)', // top
                        'rotateX(-90deg) translateZ(25px)', // bottom
                    ];

                    return (
                        <div
                            key={face}
                            style={{
                                position: 'absolute',
                                width: '50px',
                                height: '50px',
                                background: displayValue === null ? '#ccc' : '#fff',
                                border: '2px solid #333',
                                borderRadius: '8px',
                                display: 'flex',
                                flexWrap: 'wrap',
                                justifyContent: 'space-around',
                                alignItems: 'center',
                                padding: '4px',
                                boxSizing: 'border-box',
                                transform: rotations[face],
                                backfaceVisibility: 'hidden',
                                boxShadow: 'inset 0 0 10px rgba(0,0,0,0.1)',
                            }}
                        >
                            {faceDots.map((dot, idx) => (
                                <div
                                    key={idx}
                                    style={{
                                        width: '8px',
                                        height: '8px',
                                        borderRadius: '50%',
                                        background: '#333',
                                        flexBasis: '33.33%',
                                    }}
                                />
                            ))}
                        </div>
                    );
                })}
            </div>
            <style>{`
                @keyframes roll {
                    0% { transform: rotateX(0deg) rotateY(0deg) rotateZ(0deg); }
                    25% { transform: rotateX(90deg) rotateY(90deg) rotateZ(90deg); }
                    50% { transform: rotateX(180deg) rotateY(180deg) rotateZ(180deg); }
                    75% { transform: rotateX(270deg) rotateY(270deg) rotateZ(270deg); }
                    100% { transform: rotateX(360deg) rotateY(360deg) rotateZ(360deg); }
                }
            `}</style>
        </div>
    );
}

interface DiceRollProps {
    d1: number | null;
    d2: number | null;
    d3: number | null;
    rolling?: boolean;
}

export function DiceRoll({ d1, d2, d3, rolling = false }: DiceRollProps) {
    return (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
            <Dice3D value={d1} rolling={rolling} delay={0} />
            <Dice3D value={d2} rolling={rolling} delay={100} />
            <Dice3D value={d3} rolling={rolling} delay={200} />
        </div>
    );
}

