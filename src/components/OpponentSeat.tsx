import React from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, Clock, Coins } from 'lucide-react';
import type { GamePhase, PlayerPublic } from '../types/game';

interface OpponentSeatProps {
  player: PlayerPublic;
  phase: GamePhase;
  round: number;
  isTurn: boolean;
  isDealer: boolean;
  isDealingReady: boolean;
}

export const OpponentSeat: React.FC<OpponentSeatProps> = ({
  player,
  phase,
  round,
  isTurn,
  isDealer,
  isDealingReady,
}) => {
  const isShowdown = phase === 'SHOWDOWN' || phase === 'GAME_OVER';
  const showFullHand = isShowdown && player.revealedCards && player.revealedCards.length > 0;

  return (
    <div
      className={`min-w-[210px] w-fit max-w-full p-4 rounded-2xl border transition ${
        player.isEliminated
          ? 'bg-slate-900/40 border-slate-800 opacity-45'
          : isTurn
          ? 'bg-slate-800/90 border-amber-400 shadow-lg shadow-amber-500/10'
          : 'bg-slate-900/85 border-slate-800'
      }`}
    >
      <div className="flex items-center justify-between gap-4 mb-2">
        <div className="flex items-center gap-2 font-bold whitespace-nowrap">
          {isDealer && (
            <span className="text-[10px] bg-amber-500 text-black px-1.5 py-0.5 rounded font-extrabold">선</span>
          )}
          {player.isBot && (
            <span className="text-[10px] bg-indigo-600 text-white px-1.5 py-0.5 rounded font-bold">🤖 AI</span>
          )}
          <span>{player.nickname}</span>
          {!player.connected && <span className="text-xs text-rose-400">(끊김)</span>}
        </div>
        <span className="text-amber-400 font-semibold flex items-center gap-1 text-sm whitespace-nowrap">
          <Coins className="w-4 h-4" /> {player.chips}
        </span>
      </div>

      {player.isFolded && !player.isEliminated && (
        <span className="inline-block text-xs bg-rose-950 text-rose-300 px-2 py-0.5 rounded mb-2">포기 (FOLD)</span>
      )}

      {/* 카드 영역: shrink-0으로 카드 크기 고정 + flex-wrap으로 박스 자동 확장 */}
      <div className="flex flex-wrap items-center gap-2 mt-2 min-h-[56px]">
        {isDealingReady && !player.isEliminated && (
          showFullHand ? (
            // 쇼다운 종료 시 패 전체 공개
            player.revealedCards!.map((c, idx) => (
              <motion.div
                key={`rev-${round}-${idx}`}
                initial={{ rotateY: 90, opacity: 0 }}
                animate={{ rotateY: 0, opacity: 1 }}
                transition={{ delay: idx * 0.08, duration: 0.3 }}
                className="shrink-0 w-10 h-14 bg-amber-50 border-2 border-amber-400 text-slate-900 rounded-lg flex items-center justify-center font-extrabold text-lg shadow"
              >
                {c > 0 ? `+${c}` : c}
              </motion.div>
            ))
          ) : (
            <>
              {/* 공개된 카드 */}
              {player.openCards.map((c, idx) => (
                <motion.div
                  key={`open-${round}-${idx}`}
                  initial={{ rotateY: 90, opacity: 0 }}
                  animate={{ rotateY: 0, opacity: 1 }}
                  transition={{ duration: 0.3 }}
                  className="shrink-0 w-10 h-14 bg-white text-slate-900 rounded-lg flex items-center justify-center font-extrabold text-lg shadow"
                >
                  {c > 0 ? `+${c}` : c}
                </motion.div>
              ))}

              {/* 비공개 카드 */}
              {Array.from({ length: player.hiddenCardCount }).map((_, idx) => (
                <motion.div
                  key={`hidden-${round}-${idx}`}
                  initial={{ y: 20, opacity: 0, scale: 0.7 }}
                  animate={{ y: 0, opacity: 1, scale: 1 }}
                  transition={{ delay: idx * 0.12, type: 'spring', stiffness: 220, damping: 18 }}
                  className="shrink-0 w-10 h-14 bg-indigo-950 border-2 border-indigo-500/50 rounded-lg flex items-center justify-center text-indigo-300 text-xs font-bold shadow"
                >
                  ?
                </motion.div>
              ))}
            </>
          )
        )}
      </div>

      {isDealingReady && !player.isEliminated && !isShowdown && player.openCards.length === 0 && player.hiddenCardCount === 3 && (
        <div className="mt-2 text-[11px] flex items-center gap-1">
          {player.hasSelectedOpen ? (
            <span className="text-emerald-400 flex items-center gap-1 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" /> 선택 완료
            </span>
          ) : (
            <span className="text-amber-300/80 flex items-center gap-1 animate-pulse">
              <Clock className="w-3.5 h-3.5" /> 고르는 중...
            </span>
          )}
        </div>
      )}
    </div>
  );
};