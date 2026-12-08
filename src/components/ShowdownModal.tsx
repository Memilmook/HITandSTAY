import React from 'react';
import { motion } from 'framer-motion';
import { Crown } from 'lucide-react';
import type { GamePhase } from '../types/game';

interface ShowdownModalProps {
  phase: GamePhase;
  result: any;
  isHost: boolean;
  onNextRound: () => void;
  onRestartGame: () => void;
}

export const ShowdownModal: React.FC<ShowdownModalProps> = ({
  phase,
  result,
  isHost,
  onNextRound,
  onRestartGame,
}) => {
  if ((phase !== 'SHOWDOWN' && phase !== 'GAME_OVER') || !result) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      className="mt-4 bg-slate-900 border-2 border-amber-500/60 p-5 rounded-2xl max-w-lg w-full text-center shadow-xl"
    >
      <div className="text-amber-400 font-bold text-lg mb-1 flex items-center justify-center gap-2">
        <Crown className="w-5 h-5" /> {result.reason}
      </div>
      <div className="text-sm text-slate-200 mb-3">
        승자:{' '}
        {result.winners.map((w: any) => (
          <span key={w.userId} className="font-bold text-emerald-400 mx-1">
            {w.nickname} (합계: {w.sum}, {w.cardCount}장)
          </span>
        ))}
      </div>

      {result.details?.length > 0 && (
        <div className="text-xs text-slate-400 bg-slate-950 p-2.5 rounded-lg mb-3 space-y-1">
          {result.details.map((d: any) => (
            <div key={d.userId}>
              {d.nickname}: [{d.allCards.join(', ')}] → 합계 <strong>{d.sum}</strong>{' '}
              {d.isBust && <span className="text-rose-400">(한계 초과!)</span>}
            </div>
          ))}
        </div>
      )}

      {isHost && phase === 'SHOWDOWN' && (
        <button
          onClick={onNextRound}
          className="px-6 py-2 bg-emerald-600 hover:bg-emerald-500 font-bold rounded-xl text-sm"
        >
          다음 라운드 진행 →
        </button>
      )}
      {isHost && phase === 'GAME_OVER' && (
        <button
          onClick={onRestartGame}
          className="px-6 py-2 bg-amber-500 text-black hover:bg-amber-400 font-bold rounded-xl text-sm"
        >
          새 게임 다시 시작
        </button>
      )}
    </motion.div>
  );
};