import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, ChevronUp, Coins, Eye, Flame, ShieldAlert, X } from 'lucide-react';
import type { GameSpeed, PlayerActionFeedback, PlayerPublic, RoomPublicState } from '../types/game';

interface PlayerHandProps {
  me: PlayerPublic;
  roomState: RoomPublicState;
  privateHand: { hand: number[]; openCards: number[]; hiddenCards: number[] };
  isMyTurn: boolean;
  isDealingReady: boolean;
  onAction: (payload: any) => void;
}

const DEAL_DELAY_SEC: Record<GameSpeed, number> = {
  SLOW: 0.35,
  NORMAL: 0.2,
  FAST: 0.08,
};

const TONE_STYLE: Record<PlayerActionFeedback['tone'], string> = {
  neutral: 'bg-slate-800/95 border-slate-400 text-slate-100',
  call: 'bg-emerald-900/95 border-emerald-400 text-emerald-100',
  raise: 'bg-amber-500/95 border-amber-200 text-slate-950 font-black',
  fold: 'bg-rose-900/95 border-rose-400 text-rose-100',
  hit: 'bg-indigo-700/95 border-indigo-300 text-white',
};

export const PlayerHand: React.FC<PlayerHandProps> = ({
  me,
  roomState,
  privateHand,
  isMyTurn,
  isDealingReady,
  onAction,
}) => {
  const dealDelay = DEAL_DELAY_SEC[roomState.gameSpeed] || 0.2;
  const totalMyCards =
  roomState.phase === 'SELECT_OPEN'
    ? privateHand.hand.length
    : privateHand.openCards.length + privateHand.hiddenCards.length;

  const getMyCardSizeClass = () => {
    if (totalMyCards >= 7) return 'w-10 h-14 sm:w-12 sm:h-16 text-sm sm:text-base rounded-lg';
    if (totalMyCards >= 5) return 'w-12 h-16 sm:w-14 sm:h-20 text-base sm:text-xl rounded-xl';
    return 'w-14 h-20 sm:w-16 sm:h-24 text-xl sm:text-2xl rounded-xl';
  };

  const myCardSizeClass = getMyCardSizeClass();
  const myTotalSum =
    roomState.phase === 'SELECT_OPEN'
      ? privateHand.hand.reduce((a, b) => a + b, 0)
      : [...privateHand.openCards, ...privateHand.hiddenCards].reduce((a, b) => a + b, 0);

  const isMyBust = roomState.limitNumber > 0 && myTotalSum > roomState.limitNumber;

  const callNeed = Math.max(0, roomState.highestBet - me.currentBet);
  const maxAddable = Math.min(me.chips, roomState.maxBetCap - me.roundTotalBet);
  const actualCallAmount = Math.min(callNeed, maxAddable);
  const minRaise = callNeed + 1;
  const canRaise = maxAddable >= minRaise;

  const [isRaiseOpen, setIsRaiseOpen] = useState<boolean>(false);
  const [raiseInput, setRaiseInput] = useState<string>(String(minRaise));
  const [visibleAction, setVisibleAction] = useState<PlayerActionFeedback | null>(null);

useEffect(() => {
    const act = me.lastAction;
    if (!act) {
      setVisibleAction(null);
      return;
    }

    // 1. FOLD(ROUND 유지): 라운드가 끝날 때까지 계속 표시
    if (act.persistent === 'ROUND') {
      setVisibleAction(act);
      return;
    }

    // 2. HIT / STAY(TURN 유지): ACTION 페이즈에서 내 차례가 다시 돌아오면 숨김
    if (act.persistent === 'TURN') {
      if (roomState.phase === 'ACTION' && !isMyTurn) {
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
  }, [me.lastAction?.id, roomState.phase, isMyTurn]);

  useEffect(() => {
    setIsRaiseOpen(false);
    setRaiseInput(String(minRaise));
  }, [isMyTurn, roomState.phase, minRaise]);

  const clampRaise = (val: number): number => {
    if (Number.isNaN(val)) return minRaise;
    return Math.max(minRaise, Math.min(maxAddable, Math.floor(val)));
  };

  const parsedRaise = clampRaise(Number(raiseInput));

  const adjustRaise = (delta: number) => {
    const current = Number.isNaN(Number(raiseInput)) ? minRaise : Number(raiseInput);
    setRaiseInput(String(clampRaise(current + delta)));
  };

  const handleConfirmRaise = () => {
    if (!canRaise) return;
    const finalAmount = clampRaise(Number(raiseInput));
    onAction({
      type: 'BET',
      action: 'RAISE',
      raiseAmount: finalAmount,
    });
    setIsRaiseOpen(false);
  };

  return (
    <div className="w-fit min-w-[340px] max-w-full mx-auto bg-slate-900/95 border border-slate-800 rounded-2xl p-5 transition-all">
      {/* 상단 내 정보 및 합계 표시 */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div className="flex items-center gap-3 whitespace-nowrap">
          {roomState.dealerUserId === me.userId && (
            <span className="text-xs bg-amber-500 text-black px-2 py-0.5 rounded font-extrabold">선 플레이어</span>
          )}
          <span className="text-lg font-bold">{me.nickname} (나)</span>
          <span className="text-amber-400 font-bold flex items-center gap-1">
            <Coins className="w-4 h-4" /> 보유 칩: {me.chips}
          </span>
        </div>

        {roomState.phase !== 'WAITING' && isDealingReady && (
          <div
            className={`px-3 py-1 rounded-lg text-sm font-bold flex items-center gap-1.5 whitespace-nowrap ${
              isMyBust ? 'bg-rose-950 text-rose-400 border border-rose-700' : 'bg-slate-800 text-emerald-400'
            }`}
          >
            {isMyBust && <ShieldAlert className="w-4 h-4" />}
            합계: {myTotalSum} / 한계 {roomState.limitNumber}
          </div>
        )}
      </div>

{/* 카드 패 영역 */}
   <div
     className={`relative flex flex-wrap items-center ${
       totalMyCards >= 6 ? 'gap-1.5' : 'gap-2.5 sm:gap-3'
     } mb-3 sm:mb-4 min-h-[80px] sm:min-h-[96px]`}
   >
     <AnimatePresence>
       {visibleAction && (
         <motion.div
           key={visibleAction.id}
           initial={{ opacity: 0, y: 12, scale: 0.8 }}
           animate={{ opacity: 1, y: 0, scale: 1 }}
           exit={{ opacity: 0, y: -14, scale: 0.9 }}
           transition={{ duration: 0.22 }}
           className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none"
         >
           <div
             className={`px-4 py-2 rounded-2xl border-2 text-xs sm:text-sm font-extrabold shadow-2xl whitespace-nowrap backdrop-blur-xs ${
               TONE_STYLE[visibleAction.tone]
             }`}
           >
             {visibleAction.text}
           </div>
         </motion.div>
       )}
     </AnimatePresence>

     {roomState.phase === 'SELECT_OPEN' ? (
       isDealingReady ? (
         privateHand.hand.map((card, idx) => (
           <motion.button
             key={`deal-${roomState.round}-${idx}`}
             initial={{ y: -150, x: 80 - idx * 60, opacity: 0, scale: 0.4, rotateY: 180 }}
             animate={{ y: 0, x: 0, opacity: 1, scale: 1, rotateY: 0 }}
             transition={{
               delay: idx * dealDelay,
               duration: 0.6,
               type: 'spring',
               stiffness: roomState.gameSpeed === 'SLOW' ? 130 : 210,
               damping: 18,
             }}
             whileHover={!me.hasSelectedOpen ? { y: -8, scale: 1.05 } : {}}
             disabled={me.hasSelectedOpen}
             onClick={() => onAction({ type: 'SELECT_OPEN', cardIndex: idx })}
             className={`shrink-0 relative ${myCardSizeClass} bg-white hover:bg-amber-100 disabled:opacity-50 text-slate-900 flex flex-col items-center justify-center font-black shadow-lg cursor-pointer`}
           >
             <span>{card > 0 ? `+${card}` : card}</span>
             {!me.hasSelectedOpen && (
               <span className="text-[9px] sm:text-[10px] font-bold text-indigo-600 mt-0.5 flex items-center gap-0.5">
                 <Eye className="w-2.5 h-2.5 sm:w-3 sm:h-3" /> 공개선택
               </span>
             )}
           </motion.button>
         ))
       ) : (
         <div className="text-sm text-amber-400/80 animate-pulse flex items-center gap-2 h-20 sm:h-24">
           🎲 한계 숫자를 정하는 중...
         </div>
       )
     ) : (
       <>
         {privateHand.openCards.map((card, idx) => (
           <motion.div
             key={`o-${roomState.round}-${idx}`}
             initial={{ y: -30, opacity: 0, scale: 0.8 }}
             animate={{ y: 0, opacity: 1, scale: 1 }}
             transition={{ type: 'spring', stiffness: 200, damping: 20 }}
             className={`shrink-0 relative ${myCardSizeClass} bg-white text-slate-900 flex flex-col items-center justify-center font-black shadow-lg`}
           >
             <span>{card > 0 ? `+${card}` : card}</span>
             <span className="text-[9px] sm:text-[10px] font-bold text-emerald-600 mt-0.5">공개</span>
           </motion.div>
         ))}
         {privateHand.hiddenCards.map((card, idx) => (
           <motion.div
             key={`h-${roomState.round}-${idx}`}
             layout
             className={`shrink-0 relative ${myCardSizeClass} bg-slate-800 border-2 border-indigo-500/60 text-white flex flex-col items-center justify-center font-black shadow-lg`}
           >
             <span>{card > 0 ? `+${card}` : card}</span>
             <span className="text-[9px] sm:text-[10px] font-semibold text-indigo-300 mt-0.5">비공개</span>
           </motion.div>
         ))}
       </>
     )}
   </div>
      {/* 오픈 카드 선택 안내 */}
      {roomState.phase === 'SELECT_OPEN' && isDealingReady && (
        <p className="text-sm text-amber-300">
          {me.hasSelectedOpen ? '다른 플레이어 선택 대기 중...' : '👆 공개할 카드 1장을 선택하세요'}
        </p>
      )}

      {/* 베팅 액션 영역 */}
      {(roomState.phase === 'BETTING_1' || roomState.phase === 'BETTING_2') && !me.isFolded && !me.isEliminated && (
        <div className="pt-3 border-t border-slate-800">
          {isMyTurn ? (
           !isRaiseOpen ? (
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  onClick={() => onAction({ type: 'BET', action: 'CALL' })}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 font-bold rounded-xl text-sm whitespace-nowrap transition"
                >
                  {actualCallAmount === 0 ? '체크 (0칩)' : `콜 (${actualCallAmount}칩)`}
                </button>

                {canRaise && (
                  <>
                    {/* 원클릭 즉시 최소 레이즈 버튼 */}
                    <button
                      onClick={() =>
                        onAction({
                          type: 'BET',
                          action: 'RAISE',
                          raiseAmount: minRaise,
                        })
                      }
                      className="px-4 py-2.5 bg-orange-600 hover:bg-orange-500 text-white font-bold rounded-xl text-sm flex items-center gap-1 whitespace-nowrap transition shadow-lg shadow-orange-950/40"
                    >
                      <Flame className="w-4 h-4" /> 빠른 레이즈 (+{minRaise}칩)
                    </button>

                    {/* 직접 칩 수량 조절 패널 열기 버튼 */}
                    <button
                      onClick={() => {
                        setRaiseInput(String(minRaise));
                        setIsRaiseOpen(true);
                      }}
                      className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-xl text-sm flex items-center gap-1 whitespace-nowrap transition shadow-lg shadow-amber-950/40"
                    >
                      레이즈 설정
                    </button>
                  </>
                )}

                <button
                  onClick={() => onAction({ type: 'BET', action: 'FOLD' })}
                  className="px-4 py-2.5 bg-rose-600 hover:bg-rose-500 font-bold rounded-xl text-sm ml-auto whitespace-nowrap transition"
                >
                  포기
                </button>
              </div>
            ) : (
              <div className="bg-slate-950/90 border border-amber-500/50 rounded-2xl p-3.5 space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="font-bold text-amber-400 flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5" /> 추가 베팅할 칩 설정
                  </span>
                  <span>
                    최소 <strong className="text-slate-200">{minRaise}</strong> ~ 최대{' '}
                    <strong className="text-rose-400">{maxAddable}</strong>칩
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRaiseInput(String(minRaise))}
                    className="px-2.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-lg text-xs border border-slate-700 transition"
                  >
                    0 (최소)
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustRaise(1)}
                    disabled={parsedRaise >= maxAddable}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-amber-300 font-bold rounded-lg text-xs border border-slate-700 transition"
                  >
                    +1
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustRaise(5)}
                    disabled={parsedRaise >= maxAddable}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-amber-300 font-bold rounded-lg text-xs border border-slate-700 transition"
                  >
                    +5
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustRaise(10)}
                    disabled={parsedRaise >= maxAddable}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-amber-300 font-bold rounded-lg text-xs border border-slate-700 transition"
                  >
                    +10
                  </button>

                  <div className="flex items-center bg-slate-900 border border-slate-700 rounded-xl overflow-hidden ml-auto">
                    <input
                      type="number"
                      inputMode="numeric"
                      min={minRaise}
                      max={maxAddable}
                      value={raiseInput}
                      onChange={(e) => setRaiseInput(e.target.value)}
                      onBlur={() => setRaiseInput(String(clampRaise(Number(raiseInput))))}
                      className="w-16 px-2 py-1.5 bg-transparent text-center font-black text-base text-white focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <div className="flex flex-col border-l border-slate-700">
                      <button
                        type="button"
                        onClick={() => adjustRaise(1)}
                        disabled={parsedRaise >= maxAddable}
                        className="px-2 py-0.5 hover:bg-slate-800 disabled:opacity-30 text-slate-300 transition"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => adjustRaise(-1)}
                        disabled={parsedRaise <= minRaise}
                        className="px-2 py-0.5 hover:bg-slate-800 disabled:opacity-30 text-slate-300 border-t border-slate-800 transition"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsRaiseOpen(false)}
                    className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold rounded-xl text-xs flex items-center gap-1 transition"
                  >
                    <X className="w-3.5 h-3.5" /> 취소
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmRaise}
                    className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-black font-extrabold rounded-xl text-xs flex items-center gap-1.5 shadow-md transition"
                  >
                    <Check className="w-4 h-4" /> 완료 ({parsedRaise}칩 레이즈)
                  </button>
                </div>
              </div>
            )
          ) : (
            <span className="text-sm text-slate-400 animate-pulse">상대방 베팅 대기 중...</span>
          )}
        </div>
      )}

      {/* HIT / STAY 액션 영역 */}
      {roomState.phase === 'ACTION' && !me.isFolded && !me.isEliminated && (
        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-800">
          {isMyTurn ? (
            <>
              <button
                onClick={() => onAction({ type: 'CARD_ACTION', action: 'HIT' })}
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 font-bold rounded-xl text-sm whitespace-nowrap"
              >
                HIT (+1장)
              </button>
              <button
                onClick={() => onAction({ type: 'CARD_ACTION', action: 'STAY' })}
                className="px-6 py-2.5 bg-slate-700 hover:bg-slate-600 font-bold rounded-xl text-sm whitespace-nowrap"
              >
                STAY (멈춤)
              </button>
            </>
          ) : (
            <span className="text-sm text-slate-400 animate-pulse">상대방 HIT / STAY 대기 중...</span>
          )}
        </div>
      )}
    </div>
  );
};