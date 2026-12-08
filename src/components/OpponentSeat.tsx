import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Clock, Coins } from 'lucide-react';
import type { GamePhase, PlayerActionFeedback, PlayerPublic } from '../types/game';

interface OpponentSeatProps {
  player: PlayerPublic;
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

    // 1. FOLD(ROUND 유지): 라운드가 끝날 때까지 계속 표시
    if (act.persistent === 'ROUND') {
      setVisibleAction(act);
      return;
    }

    // 2. HIT / STAY(TURN 유지): ACTION 페이즈에서 본인 차례가 다시 돌아오면 숨김
    if (act.persistent === 'TURN') {
      if (phase === 'ACTION' && !isTurn) {
        setVisibleAction(act);
      } else {
        setVisibleAction(null);
      }
      return;
    }

    // 3. 일반 베팅 액션(체크/콜/레이즈): 2.2초 후 자동 소멸
    setVisibleAction(act);
    const timer = setTimeout(() => {
      setVisibleAction(null);
    }, 2200);
    return () => clearTimeout(timer);
  }, [player.lastAction?.id, phase, isTurn]);

  const isShowdown = phase === 'SHOWDOWN' || phase === 'GAME_OVER';
  const showFullHand = isShowdown && player.revealedCards && player.revealedCards.length > 0;

  return (
    <div
      className={`relative min-w-[210px] w-fit max-w-full p-4 rounded-2xl border transition ${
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

      {/* 카드 영역 + 액션 말풍선 오버레이 */}
      <div className="relative flex flex-wrap items-center gap-2 mt-2 min-h-[56px]">
        <AnimatePresence>
          {visibleAction && (
            <motion.div
              key={visibleAction.id}
              initial={{ opacity: 0, y: 10, scale: 0.8 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.9 }}
              transition={{ duration: 0.22 }}
              className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none"
            >
              <div
                className={`px-3.5 py-1.5 rounded-xl border-2 text-xs font-extrabold shadow-xl whitespace-nowrap backdrop-blur-xs ${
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
                className="shrink-0 w-10 h-14 bg-amber-50 border-2 border-amber-400 text-slate-900 rounded-lg flex items-center justify-center font-extrabold text-lg shadow"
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
                  className="shrink-0 w-10 h-14 bg-white text-slate-900 rounded-lg flex items-center justify-center font-extrabold text-lg shadow"
                >
                  {c > 0 ? `+${c}` : c}
                </motion.div>
              ))}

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