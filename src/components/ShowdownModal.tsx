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
      initial={{ opacity: 0, y: 15, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      className="mt-4 bg-slate-900/95 border-2 border-amber-500/70 p-6 rounded-3xl max-w-xl w-full text-center shadow-2xl"
    >
      <div className="text-amber-400 font-extrabold text-lg mb-3 flex items-center justify-center gap-2">
        <Crown className="w-6 h-6" /> {result.reason}
      </div>

      {/* 승리자 패 중앙 대형 강조 영역 */}
      <div className="space-y-4 mb-4">
        {result.winners.map((w: any) => (
          <div key={w.userId} className="bg-slate-950/90 border border-amber-500/40 rounded-2xl p-4">
            <div className="text-base font-bold text-emerald-400 mb-3">
              🏆 {w.nickname}{' '}
              {w.sum !== '-' && (
                <span className="text-amber-300 text-sm ml-1">
                  (합계: {w.sum} / {w.cardCount}장)
                </span>
              )}
            </div>

            {w.allCards && w.allCards.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {w.allCards.map((card: number, idx: number) => (
                  <motion.div
                    key={idx}
                    initial={{ scale: 0.5, rotateY: 180 }}
                    animate={{ scale: 1, rotateY: 0 }}
                    transition={{ delay: idx * 0.1, type: 'spring', stiffness: 220 }}
                    className="shrink-0 w-16 h-24 bg-gradient-to-b from-white to-amber-50 border-2 border-amber-400 text-slate-900 rounded-xl flex items-center justify-center font-black text-2xl shadow-lg"
                  >
                    {card > 0 ? `+${card}` : card}
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* 전체 생존자 패 요약 */}
      {result.details?.length > 0 && (
        <div className="text-xs text-slate-300 bg-slate-950/70 p-3 rounded-xl mb-4 space-y-1.5 border border-slate-800">
          {result.details.map((d: any) => (
            <div key={d.userId} className="flex items-center justify-between px-2">
              <span className="font-semibold">{d.nickname}</span>
              <span>
                [{d.allCards.map((c: number) => (c > 0 ? `+${c}` : c)).join(', ')}] → 합{' '}
                <strong className={d.isBust ? 'text-rose-400' : 'text-emerald-400'}>{d.sum}</strong>
                {d.isBust && <span className="text-rose-400 ml-1">(초과)</span>}
              </span>
            </div>
          ))}
        </div>
      )}

      {isHost && phase === 'SHOWDOWN' && (
        <button
          onClick={onNextRound}
          className="px-7 py-2.5 bg-emerald-600 hover:bg-emerald-500 font-bold rounded-xl text-sm shadow-lg"
        >
          다음 라운드 진행 →
        </button>
      )}
      {isHost && phase === 'GAME_OVER' && (
        <button
          onClick={onRestartGame}
          className="px-7 py-2.5 bg-amber-500 text-black hover:bg-amber-400 font-bold rounded-xl text-sm shadow-lg"
        >
          새 게임 다시 시작
        </button>
      )}
    </motion.div>
  );
};