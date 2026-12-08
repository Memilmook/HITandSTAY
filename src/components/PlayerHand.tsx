import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Coins, Eye, Flame, ShieldAlert } from 'lucide-react';
import type { GameSpeed, PlayerPublic, RoomPublicState } from '../types/game';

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

export const PlayerHand: React.FC<PlayerHandProps> = ({
  me,
  roomState,
  privateHand,
  isMyTurn,
  isDealingReady,
  onAction,
}) => {
  const [raiseInput, setRaiseInput] = useState<number>(1);
  const dealDelay = DEAL_DELAY_SEC[roomState.gameSpeed] || 0.2;

  const myTotalSum =
    roomState.phase === 'SELECT_OPEN'
      ? privateHand.hand.reduce((a, b) => a + b, 0)
      : [...privateHand.openCards, ...privateHand.hiddenCards].reduce((a, b) => a + b, 0);

  const isMyBust = roomState.limitNumber > 0 && myTotalSum > roomState.limitNumber;
  const callNeed = Math.max(0, roomState.highestBet - me.currentBet);
  const maxAddable = Math.min(me.chips, roomState.maxBetCap - me.roundTotalBet);
  const actualCallAmount = Math.min(callNeed, maxAddable);
  const canRaise = maxAddable > callNeed;

  return (
    <div className="max-w-3xl w-full mx-auto bg-slate-900/95 border border-slate-800 rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div className="flex items-center gap-3">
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
            className={`px-3 py-1 rounded-lg text-sm font-bold flex items-center gap-1.5 ${
              isMyBust ? 'bg-rose-950 text-rose-400 border border-rose-700' : 'bg-slate-800 text-emerald-400'
            }`}
          >
            {isMyBust && <ShieldAlert className="w-4 h-4" />}
            내 카드 합계: {myTotalSum} / 한계 {roomState.limitNumber}
          </div>
        )}
      </div>

      {/* 카드 패 영역 */}
      <div className="flex flex-wrap items-center gap-3 mb-4 min-h-[96px]">
        {roomState.phase === 'SELECT_OPEN' ? (
          isDealingReady ? (
            privateHand.hand.map((card, idx) => (
              <motion.button
                key={`deal-${roomState.round}-${idx}`}
                initial={{ y: -150, x: 80 - idx * 60, opacity: 0, scale: 0.4, rotate: -15 }}
                animate={{ y: 0, x: 0, opacity: 1, scale: 1, rotate: 0 }}
                transition={{
                  delay: idx * dealDelay,
                  type: 'spring',
                  stiffness: roomState.gameSpeed === 'SLOW' ? 140 : 220,
                  damping: 18,
                }}
                whileHover={!me.hasSelectedOpen ? { y: -8, scale: 1.05 } : {}}
                disabled={me.hasSelectedOpen}
                onClick={() => onAction({ type: 'SELECT_OPEN', cardIndex: idx })}
                className="relative w-16 h-24 bg-white hover:bg-amber-100 disabled:opacity-50 text-slate-900 rounded-xl flex flex-col items-center justify-center font-black text-2xl shadow-lg cursor-pointer"
              >
                <span>{card > 0 ? `+${card}` : card}</span>
                {!me.hasSelectedOpen && (
                  <span className="text-[10px] font-bold text-indigo-600 mt-1 flex items-center gap-0.5">
                    <Eye className="w-3 h-3" /> 공개선택
                  </span>
                )}
              </motion.button>
            ))
          ) : (
            <div className="text-sm text-amber-400/80 animate-pulse flex items-center gap-2 h-24">
              🎲 딜러가 주사위를 굴려 한계 숫자를 정하는 중...
            </div>
          )
        ) : (
          <>
            {privateHand.openCards.map((card, idx) => (
              <motion.div
                key={`o-${roomState.round}-${idx}`}
                initial={{ y: -40, opacity: 0, scale: 0.8 }}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                transition={{ type: 'spring', stiffness: 200, damping: 20 }}
                className="relative w-16 h-24 bg-white text-slate-900 rounded-xl flex flex-col items-center justify-center font-black text-2xl shadow-lg"
              >
                <span>{card > 0 ? `+${card}` : card}</span>
                <span className="text-[10px] font-bold text-emerald-600 mt-1">공개됨</span>
              </motion.div>
            ))}
            {privateHand.hiddenCards.map((card, idx) => (
              <motion.div
                key={`h-${roomState.round}-${idx}`}
                layout
                className="relative w-16 h-24 bg-slate-800 border-2 border-indigo-500/60 text-white rounded-xl flex flex-col items-center justify-center font-black text-2xl shadow-lg"
              >
                <span>{card > 0 ? `+${card}` : card}</span>
                <span className="text-[10px] font-semibold text-indigo-300 mt-1">비공개</span>
              </motion.div>
            ))}
          </>
        )}
      </div>

      {/* 안내 문구 및 액션 버튼 */}
      {roomState.phase === 'SELECT_OPEN' && isDealingReady && (
        <p className="text-sm text-amber-300">
          {me.hasSelectedOpen
            ? '다른 플레이어가 공개할 카드를 선택할 때까지 대기 중...'
            : '👆 분배된 3장의 카드 중 상대방에게 공개할 1장을 클릭하세요!'}
        </p>
      )}

      {(roomState.phase === 'BETTING_1' || roomState.phase === 'BETTING_2') && !me.isFolded && !me.isEliminated && (
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-800">
          {isMyTurn ? (
            <>
              <button
                onClick={() => onAction({ type: 'BET', action: 'CALL' })}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 font-bold rounded-xl text-sm"
              >
                {actualCallAmount === 0 ? '체크 (0칩)' : `콜 (${actualCallAmount}칩)`}
              </button>

              {canRaise && (
                <div className="flex items-center gap-1.5 bg-slate-800 p-1 rounded-xl border border-slate-700">
                  <input
                    type="number"
                    min={callNeed + 1}
                    max={maxAddable}
                    value={raiseInput}
                    onChange={(e) => setRaiseInput(Number(e.target.value))}
                    className="w-16 px-2 py-1.5 bg-slate-900 rounded-lg text-center font-bold text-sm"
                  />
                  <button
                    onClick={() =>
                      onAction({
                        type: 'BET',
                        action: 'RAISE',
                        raiseAmount: Math.max(callNeed + 1, Math.min(raiseInput, maxAddable)),
                      })
                    }
                    className="px-4 py-1.5 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-lg text-sm flex items-center gap-1"
                  >
                    <Flame className="w-4 h-4" /> 레이즈
                  </button>
                </div>
              )}

              <button
                onClick={() => onAction({ type: 'BET', action: 'FOLD' })}
                className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 font-bold rounded-xl text-sm ml-auto"
              >
                포기 (FOLD)
              </button>
            </>
          ) : (
            <span className="text-sm text-slate-400 animate-pulse">상대방의 베팅 결정을 기다리는 중...</span>
          )}
        </div>
      )}

 {roomState.phase === 'ACTION' && !me.isFolded && !me.isEliminated && (
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-800">
          {isMyTurn ? (
            <>
              <button
                onClick={() => onAction({ type: 'CARD_ACTION', action: 'HIT' })}
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 font-bold rounded-xl text-sm"
              >
                HIT (공개 카드 1장 더 받기)
              </button>
              <button
                onClick={() => onAction({ type: 'CARD_ACTION', action: 'STAY' })}
                className="px-6 py-2.5 bg-slate-700 hover:bg-slate-600 font-bold rounded-xl text-sm"
              >
                STAY (여기서 멈추기)
              </button>
              <span className="text-xs text-slate-400">
                ※ STAY를 누르기 전까지 계속 HIT할 수 있습니다.
              </span>
            </>
          ) : (
            <span className="text-sm text-slate-400 animate-pulse">상대방이 HIT / STAY를 선택하는 중...</span>
          )}
        </div>
      )}
    </div>
  );
};