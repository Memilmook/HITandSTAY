import React from 'react';
import { motion } from 'framer-motion';
import { Coins } from 'lucide-react';
import type { PlayerPublic } from '../types/game';

interface OpponentSeatProps {
  player: PlayerPublic;
  round: number;
  isTurn: boolean;
  isDealer: boolean;
}

export const OpponentSeat: React.FC<OpponentSeatProps> = ({ player, round, isTurn, isDealer }) => {
  return (
    <div
      className={`p-4 rounded-2xl border transition ${
        player.isEliminated
          ? 'bg-slate-900/40 border-slate-800 opacity-40'
          : isTurn
          ? 'bg-slate-800/90 border-amber-400 shadow-lg shadow-amber-500/10'
          : 'bg-slate-900/80 border-slate-800'
      }`}
    >
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2 font-bold">
          {isDealer && (
            <span className="text-[10px] bg-amber-500 text-black px-1.5 py-0.5 rounded font-extrabold">선</span>
          )}
          <span>{player.nickname}</span>
          {!player.connected && <span className="text-xs text-rose-400">(연결끊김)</span>}
        </div>
        <span className="text-amber-400 font-semibold flex items-center gap-1 text-sm">
          <Coins className="w-4 h-4" /> {player.chips}
        </span>
      </div>

      {player.isFolded && !player.isEliminated && (
        <span className="inline-block text-xs bg-rose-950 text-rose-300 px-2 py-0.5 rounded mb-2">포기 (FOLD)</span>
      )}

      <div className="flex items-center gap-2 mt-2 min-h-[56px]">
        {player.openCards.map((c, idx) => (
          <motion.div
            key={`open-${round}-${idx}`}
            initial={{ y: -25, opacity: 0, scale: 0.7 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            transition={{ delay: idx * 0.1, type: 'spring', stiffness: 260, damping: 20 }}
            className="w-10 h-14 bg-white text-slate-900 rounded-lg flex items-center justify-center font-extrabold text-lg shadow"
          >
            {c > 0 ? `+${c}` : c}
          </motion.div>
        ))}

        {Array.from({ length: player.hiddenCardCount }).map((_, idx) => (
          <motion.div
            key={`hidden-${round}-${idx}`}
            initial={{ y: -25, opacity: 0, scale: 0.7 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            transition={{ delay: (player.openCards.length + idx) * 0.1, type: 'spring', stiffness: 260, damping: 20 }}
            className="w-10 h-14 bg-indigo-950 border-2 border-indigo-500/40 rounded-lg flex items-center justify-center text-indigo-400 text-xs font-bold"
          >
            ?
          </motion.div>
        ))}
      </div>
    </div>
  );
};