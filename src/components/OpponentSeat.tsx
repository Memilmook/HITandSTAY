import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Clock, Coins } from 'lucide-react';
import type { GamePhase, PlayerActionFeedback, PlayerPublic } from '../types/game';

interface OpponentSeatProps {
  player: PlayerPublic;
  opponentCount: number; // 전체 상대방 수 (1~3명)
  phase: GamePhase;
  round: number;
  isTurn: boolean;
  isDealer: boolean;
  isDealingReady: boolean;
}

const TONE_STYLE: Record<PlayerActionFeedback['tone'], string> = {
  neutral: 'bg-slate-800/95 border-slate-500 text-slate-100',
  call: 'bg-emerald-900/95 border-emerald-400 text-emerald-100',
  raise: 'bg-amber-500/95 border-amber-200 text-slate-950 font-black',
  fold: 'bg-rose-900/95 border-rose-400 text-rose-100',
  hit: 'bg-indigo-700/95 border-indigo-300 text-white',
};

export const OpponentSeat: React.FC<OpponentSeatProps> = ({
  player,
  opponentCount,
  phase,
  round,
  isTurn,
  isDealer,
  isDealingReady,
}) => {
  const [visibleAction, setVisibleAction] = useState<PlayerActionFeedback | null>(null);

  useEffect(() => {
    const act = player.lastAction;
    if (!act) {
      setVisibleAction(null);
      return;
    }

    if (act.persistent === 'ROUND') {
      setVisibleAction(act);
      return;
    }

    if (act.persistent === 'TURN') {
      if (phase === 'ACTION' && !isTurn) {
        setVisibleAction(act);
      } else {
        setVisibleAction(null);
      }
      return;
    }

    setVisibleAction(act);
    const timer = setTimeout(() => {
      setVisibleAction(null);
    }, 2200);
    return () => clearTimeout(timer);
  }, [player.lastAction?.id, phase, isTurn]);

  const isShowdown = phase === 'SHOWDOWN' || phase === 'GAME_OVER';
  const showFullHand = isShowdown && player.revealedCards && player.revealedCards.length > 0;

  // 현재 표시되는 총 카드 개수 계산
  const totalCards = showFullHand
    ? player.revealedCards!.length
    : player.openCards.length + player.hiddenCardCount;

  // 카드 개수 + 상대 인원수에 따른 동적 카드 크기 클래스
  const getCardSizeClass = () => {
    if (totalCards >= 6) return 'w-6 h-9 text-xs rounded-md';
    if (totalCards >= 4 || opponentCount >= 3) return 'w-7 h-10 sm:w-8 sm:h-11 text-sm rounded-lg';
    return 'w-9 h-12 sm:w-10 sm:h-14 text-base sm:text-lg rounded-lg';
  };

  const cardSizeClass = getCardSizeClass();
  const isCompactSeat = opponentCount >= 2;

  return (
    <div
      className={`relative w-full ${isCompactSeat ? 'p-2.5 sm:p-3.5' : 'max-w-xs p-3.5 sm:p-4'} rounded-2xl border transition ${
        player.isEliminated
          ? 'bg-slate-900/40 border-slate-800 opacity-45'
          : isTurn
          ? 'bg-slate-800/90 border-amber-400 shadow-lg shadow-amber-500/10'
          : 'bg-slate-900/85 border-slate-800'
      }`}
    >
      {/* 상단 닉네임 & 보유 칩 */}
      <div className="flex items-center justify-between gap-1.5 mb-1.5">
        <div className="flex items-center gap-1 font-bold text-xs sm:text-sm min-w-0">
          {isDealer && (
            <span className="shrink-0 text-[9px] bg-amber-500 text-black px-1 py-0.5 rounded font-extrabold">선</span>
          )}
          {player.isBot && (
            <span className="shrink-0 text-[9px] bg-indigo-600 text-white px-1 py-0.5 rounded font-bold">AI</span>
          )}
          <span className="truncate">{player.nickname}</span>
          {!player.connected && <span className="shrink-0 text-[10px] text-rose-400">(끊김)</span>}
        </div>
        <span className="shrink-0 text-amber-400 font-semibold flex items-center gap-0.5 text-xs sm:text-sm">
          <Coins className="w-3.5 h-3.5" /> {player.chips}
        </span>
      </div>

      {/* 카드 영역 + 액션 말풍선 오버레이 */}
      <div
        className={`relative flex flex-wrap items-center ${
          totalCards >= 5 ? 'gap-1' : 'gap-1.5'
        } mt-1.5 ${totalCards >= 6 ? 'min-h-[36px]' : 'min-h-[44px] sm:min-h-[56px]'}`}
      >
        <AnimatePresence>
          {visibleAction && (
            <motion.div
              key={visibleAction.id}
              initial={{ opacity: 0, y: 8, scale: 0.85 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.9 }}
              transition={{ duration: 0.2 }}
              className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none"
            >
              <div
                className={`px-2.5 py-1 rounded-xl border-2 text-[11px] sm:text-xs font-extrabold shadow-xl whitespace-nowrap backdrop-blur-xs ${
                  TONE_STYLE[visibleAction.tone]
                }`}
              >
                {visibleAction.text}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {isDealingReady && !player.isEliminated && (
          showFullHand ? (
            player.revealedCards!.map((c, idx) => (
              <motion.div
                key={`rev-${round}-${idx}`}
                initial={{ rotateY: 90, opacity: 0 }}
                animate={{ rotateY: 0, opacity: 1 }}
                transition={{ delay: idx * 0.08, duration: 0.3 }}
                className={`shrink-0 ${cardSizeClass} bg-amber-50 border border-amber-400 text-slate-900 flex items-center justify-center font-extrabold shadow`}
              >
                {c > 0 ? `+${c}` : c}
              </motion.div>
            ))
          ) : (
            <>
              {player.openCards.map((c, idx) => (
                <motion.div
                  key={`open-${round}-${idx}`}
                  initial={{ rotateY: 90, opacity: 0 }}
                  animate={{ rotateY: 0, opacity: 1 }}
                  transition={{ duration: 0.3 }}
                  className={`shrink-0 ${cardSizeClass} bg-white text-slate-900 flex items-center justify-center font-extrabold shadow`}
                >
                  {c > 0 ? `+${c}` : c}
                </motion.div>
              ))}

              {Array.from({ length: player.hiddenCardCount }).map((_, idx) => (
                <motion.div
                  key={`hidden-${round}-${idx}`}
                  initial={{ y: 15, opacity: 0, scale: 0.7 }}
                  animate={{ y: 0, opacity: 1, scale: 1 }}
                  transition={{ delay: idx * 0.12, type: 'spring', stiffness: 220, damping: 18 }}
                  className={`shrink-0 ${cardSizeClass} bg-indigo-950 border border-indigo-500/50 flex items-center justify-center text-indigo-300 font-bold shadow`}
                >
                  ?
                </motion.div>
              ))}
            </>
          )
        )}
      </div>

      {isDealingReady && !player.isEliminated && !isShowdown && player.openCards.length === 0 && player.hiddenCardCount === 3 && (
        <div className="mt-1.5 text-[10px] sm:text-[11px] flex items-center gap-1">
          {player.hasSelectedOpen ? (
            <span className="text-emerald-400 flex items-center gap-1 font-semibold">
              <CheckCircle2 className="w-3 h-3" /> 선택 완료
            </span>
          ) : (
            <span className="text-amber-300/80 flex items-center gap-1 animate-pulse">
              <Clock className="w-3 h-3" /> 고르는 중...
            </span>
          )}
        </div>
      )}
    </div>
  );
};