import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Coins, Dices } from 'lucide-react';
import type { GameSpeed } from '../types/game';

interface DiceRollerProps {
  round: number;
  limitNumber: number;
  pot: number;
  gameSpeed: GameSpeed;
  onRollComplete?: () => void;
}

const DICE_DURATION_MS: Record<GameSpeed, number> = {
  SLOW: 2400,
  NORMAL: 1500,
  FAST: 700,
};

export const DiceRoller: React.FC<DiceRollerProps> = ({
  round,
  limitNumber,
  pot,
  gameSpeed,
  onRollComplete,
}) => {
  const [displayNum, setDisplayNum] = useState<number>(limitNumber);
  const [isRolling, setIsRolling] = useState<boolean>(false);

  const durationMs = DICE_DURATION_MS[gameSpeed] || 1500;

  useEffect(() => {
    if (round <= 0) return;

    setIsRolling(true);
    const interval = setInterval(() => {
      setDisplayNum(Math.floor(Math.random() * 8) + 5);
    }, gameSpeed === 'SLOW' ? 95 : 65);

    const timer = setTimeout(() => {
      clearInterval(interval);
      setDisplayNum(limitNumber);
      setIsRolling(false);
      onRollComplete?.();
    }, durationMs);

    return () => {
      clearInterval(interval);
      clearTimeout(timer);
    };
  }, [round, limitNumber, durationMs, gameSpeed]);

  return (
    <div className="flex items-center gap-8 bg-slate-900/90 border border-slate-700/80 px-10 py-6 rounded-3xl shadow-2xl">
      <div className="text-center">
        <div className="text-xs text-slate-400 uppercase tracking-wider mb-2 flex items-center justify-center gap-1">
          <Dices className={`w-4 h-4 ${isRolling ? 'text-amber-400 animate-spin' : 'text-emerald-400'}`} />
          한계 숫자 (D8)
        </div>

        <motion.div
          key={`${round}-${isRolling}`}
          animate={
            isRolling
              ? { rotate: [0, -18, 18, -12, 12, 0], scale: [1, 1.15, 0.95, 1.1, 1] }
              : { scale: [1.4, 1], rotate: 0 }
          }
          transition={{
            duration: isRolling ? durationMs / 1000 : 0.45,
            repeat: isRolling ? Infinity : 0,
            ease: 'easeInOut',
          }}
          className={`w-20 h-20 mx-auto rounded-2xl flex items-center justify-center text-5xl font-black border-2 shadow-inner ${
            isRolling
              ? 'bg-amber-500/10 border-amber-400 text-amber-300'
              : 'bg-emerald-950/60 border-emerald-500/60 text-emerald-400'
          }`}
        >
          {displayNum}
        </motion.div>
      </div>

      <div className="h-14 w-px bg-slate-800"></div>

      <div className="text-center">
        <div className="text-xs text-slate-400 uppercase tracking-wider mb-2">현재 POT</div>
        <motion.div
          key={pot}
          initial={{ scale: 1.2 }}
          animate={{ scale: 1 }}
          className="text-4xl font-black text-amber-400 flex items-center justify-center gap-2 h-20"
        >
          <Coins className="w-7 h-7" /> {pot}
        </motion.div>
      </div>
    </div>
  );
};