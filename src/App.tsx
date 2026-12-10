import { useEffect, useRef, useState } from 'react';
import { joinRoom } from 'trystero/mqtt';
import { Bot, Check, ChevronDown, ChevronUp, Copy, Dices, Info, ScrollText, Trash2, Wifi, X } from 'lucide-react';
import type { GamePhase, GameSpeed, PlayerInternal, PlayerPublic, RoomPublicState } from './types/game';
import { calculateBaseAnte, createDeck, getOrCreateUserId, rollD8 } from './utils/gameRules';
import { Lobby } from './components/Lobby';
import { DiceRoller } from './components/DiceRoller';
import { OpponentSeat } from './components/OpponentSeat';
import { PlayerHand } from './components/PlayerHand';
import { ShowdownModal } from './components/ShowdownModal';

const SPEED_LABEL: Record<GameSpeed, string> = {
  SLOW: '느림',
  NORMAL: '보통',
  FAST: '빠름',
};

const BOT_NAMES = [
'메밀', '묵', '알파고', '딥블루', '자비스', '터미네이터', '포켓몬', '피카츄'];

export default function App() {
  const [userId] = useState(getOrCreateUserId);
  const [nickname, setNickname] = useState(() => sessionStorage.getItem('webrtc_dice_nick') || '');
  const [roomIdInput, setRoomIdInput] = useState(() => new URLSearchParams(window.location.search).get('room') || '');

  const [joinedRoomId, setJoinedRoomId] = useState<string | null>(null);
  const [isHost, setIsHost] = useState<boolean>(false);
  const [peerCount, setPeerCount] = useState<number>(0);

  const [roomState, setRoomState] = useState<RoomPublicState | null>(null);
  const [privateHand, setPrivateHand] = useState<{ hand: number[]; openCards: number[]; hiddenCards: number[] }>({
    hand: [],
    openCards: [],
    hiddenCards: [],
  });
  const [copied, setCopied] = useState(false);
  const [isDealingReady, setIsDealingReady] = useState<boolean>(false);
  const [showRoomInfo, setShowRoomInfo] = useState<boolean>(false);
  const [showLogs, setShowLogs] = useState<boolean>(false);

  const sendActionRef = useRef<((data: any, targetPeer?: string) => void) | null>(null);
  const roomInstanceRef = useRef<any>(null);
  const botActionTriggerRef = useRef<((botUserId: string, payload: any) => void) | null>(null);

  const hostEngineRef = useRef<{
    roomId: string;
    hostId: string;
    gameSpeed: GameSpeed;
    phase: GamePhase;
    round: number;
    limitNumber: number;
    baseAnte: number;
    maxBetCap: number;
    pot: number;
    deck: number[];
    players: PlayerInternal[];
    dealerIndex: number;
    turnIndex: number;
    highestBet: number;
    lastShowdownResult: any;
    logs: string[];
  } | null>(null);

  useEffect(() => {
    if (roomState?.round && roomState.round > 0) {
      setIsDealingReady(false);
    }
  }, [roomState?.round]);

  // --- AI 자동 행동 스케줄러 (호스트 전용) ---
  useEffect(() => {
    if (!isHost || !roomState || !hostEngineRef.current) return;
    const engine = hostEngineRef.current;

    const thinkDelay =
      roomState.gameSpeed === 'SLOW' ? 1400 : roomState.gameSpeed === 'NORMAL' ? 950 : 500;

    // 1. 오픈 카드 선택 단계: 아직 선택 안 한 AI 봇 처리
    if (roomState.phase === 'SELECT_OPEN' && isDealingReady) {
      const pendingBot = engine.players.find((p) => p.isBot && !p.isEliminated && !p.hasSelectedOpen);
      if (pendingBot) {
        const timer = setTimeout(() => {
          // 3장 중 중간 크기의 카드를 공개하여 전략적 블러핑
          const indexed = pendingBot.hand.map((val, idx) => ({ val, idx })).sort((a, b) => a.val - b.val);
          const chosenIdx = indexed[1]?.idx ?? 0;
          botActionTriggerRef.current?.(pendingBot.userId, { type: 'SELECT_OPEN', cardIndex: chosenIdx });
        }, thinkDelay);
        return () => clearTimeout(timer);
      }
    }

    // 2. 베팅 또는 HIT/STAY 단계: 현재 턴이 AI 봇인 경우
    if (
      (roomState.phase === 'BETTING_1' || roomState.phase === 'BETTING_2' || roomState.phase === 'ACTION') &&
      roomState.turnUserId
    ) {
      const currentBot = engine.players.find((p) => p.userId === roomState.turnUserId && p.isBot);
      if (!currentBot || currentBot.isEliminated || currentBot.isFolded) return;

      const timer = setTimeout(() => {
        const totalSum = currentBot.hand.reduce((a, b) => a + b, 0);
        const diff = engine.limitNumber - totalSum; // 0 이상이면 안전, 음수면 버스트

        if (roomState.phase === 'ACTION') {
          // HIT / STAY 판단
          if (diff >= 4) {
            botActionTriggerRef.current?.(currentBot.userId, { type: 'CARD_ACTION', action: 'HIT' });
          } else if (diff === 3 && Math.random() < 0.45) {
            botActionTriggerRef.current?.(currentBot.userId, { type: 'CARD_ACTION', action: 'HIT' });
          } else if (diff === -1 && Math.random() < 0.35) {
            // 한계 1 초과 시 -1 카드 노리기
            botActionTriggerRef.current?.(currentBot.userId, { type: 'CARD_ACTION', action: 'HIT' });
          } else {
            botActionTriggerRef.current?.(currentBot.userId, { type: 'CARD_ACTION', action: 'STAY' });
          }
        } else {
          // BETTING_1 / BETTING_2 판단
          const callNeed = Math.max(0, engine.highestBet - currentBot.currentBet);
          const maxAddable = Math.min(currentBot.chips, engine.maxBetCap - currentBot.roundTotalBet);

          // 버스트 상태면 콜 비용이 0이면 체크, 아니면 포기(단 1차 베팅에선 가끔 블러핑)
          if (diff < 0) {
            if (callNeed === 0) {
              botActionTriggerRef.current?.(currentBot.userId, { type: 'BET', action: 'CALL' });
            } else if (roomState.phase === 'BETTING_1' && Math.random() < 0.25) {
              botActionTriggerRef.current?.(currentBot.userId, { type: 'BET', action: 'CALL' });
            } else {
              botActionTriggerRef.current?.(currentBot.userId, { type: 'BET', action: 'FOLD' });
            }
            return;
          }

          // 한계 숫자에 딱 맞거나 1 차이인 강한 패 -> 레이즈 시도
          if (diff <= 1 && maxAddable > callNeed && Math.random() < 0.65) {
            const raiseTo = Math.min(maxAddable, callNeed + Math.max(1, engine.baseAnte));
            botActionTriggerRef.current?.(currentBot.userId, { type: 'BET', action: 'RAISE', raiseAmount: raiseTo });
          } else if (diff <= 4 || callNeed <= engine.baseAnte * 2) {
            botActionTriggerRef.current?.(currentBot.userId, { type: 'BET', action: 'CALL' });
          } else {
            botActionTriggerRef.current?.(currentBot.userId, { type: 'BET', action: callNeed === 0 ? 'CALL' : 'FOLD' });
          }
        }
      }, thinkDelay);

      return () => clearTimeout(timer);
    }
  }, [isHost, roomState, isDealingReady]);

  const syncAllFromHost = (
    sendState: (data: any, peer?: string) => void,
    sendHand: (data: any, peer?: string) => void
  ) => {
    const engine = hostEngineRef.current;
    if (!engine) return;

    const isShowdown = engine.phase === 'SHOWDOWN' || engine.phase === 'GAME_OVER';

    const publicPlayers: PlayerPublic[] = engine.players.map((p) => ({
      userId: p.userId,
      nickname: p.nickname,
      isBot: p.isBot,
      chips: p.chips,
      openCards: p.openCards,
      hiddenCardCount: p.hiddenCards.length,
      revealedCards: isShowdown && !p.isEliminated && !p.isFolded ? [...p.openCards, ...p.hiddenCards] : undefined,
      currentBet: p.currentBet,
      roundTotalBet: p.roundTotalBet,
      isFolded: p.isFolded,
      isEliminated: p.isEliminated,
      hasSelectedOpen: p.hasSelectedOpen,
      connected: p.connected,
      lastAction: p.lastAction,
    }));
    const turnPlayer = engine.players[engine.turnIndex];
    const publicState: RoomPublicState = {
      roomId: engine.roomId,
      hostId: engine.hostId,
      gameSpeed: engine.gameSpeed,
      phase: engine.phase,
      round: engine.round,
      limitNumber: engine.limitNumber,
      baseAnte: engine.baseAnte,
      maxBetCap: engine.maxBetCap,
      pot: engine.pot,
      highestBet: engine.highestBet,
      turnUserId: turnPlayer ? turnPlayer.userId : null,
      dealerUserId: engine.players[engine.dealerIndex]?.userId || null,
      players: publicPlayers,
      lastShowdownResult: engine.lastShowdownResult,
      logs: engine.logs,
    };

    setRoomState(publicState);
    sendState(publicState);

    engine.players.forEach((p) => {
      if (p.isBot) return;
      const handPayload = { hand: p.hand, openCards: p.openCards, hiddenCards: p.hiddenCards };
      if (p.userId === userId) {
        setPrivateHand(handPayload);
      } else if (p.connected && p.peerId) {
        sendHand(handPayload, p.peerId);
      }
    });
  };

  const addHostLog = (msg: string) => {
    if (!hostEngineRef.current) return;
    hostEngineRef.current.logs = [msg, ...hostEngineRef.current.logs].slice(0, 50);
  };

  const getNextActiveIndex = (fromIndex: number): number => {
    const engine = hostEngineRef.current!;
    const len = engine.players.length;
    for (let i = 1; i <= len; i++) {
      const idx = (fromIndex + i) % len;
      const p = engine.players[idx];
      if (!p.isEliminated && !p.isFolded) return idx;
    }
    return -1;
  };
  
// ACTION 단계 전용: 탈락/포기뿐만 아니라 이미 STAY(hasActedInPhase)한 플레이어도 건너뜀
  const getNextActionIndex = (fromIndex: number): number => {
    const engine = hostEngineRef.current!;
    const len = engine.players.length;
    for (let i = 1; i <= len; i++) {
      const idx = (fromIndex + i) % len;
      const p = engine.players[idx];
      if (!p.isEliminated && !p.isFolded && !p.hasActedInPhase) return idx;
    }
    return -1;
  };

  const finalizeEliminations = () => {
    const engine = hostEngineRef.current!;
    engine.players.forEach((p) => {
      if (!p.isEliminated && p.chips <= 0) {
        p.isEliminated = true;
        addHostLog(`💀 ${p.nickname} 탈락`);
      }
    });
    const alive = engine.players.filter((p) => !p.isEliminated);
    if (alive.length <= 1) {
      engine.phase = 'GAME_OVER';
      addHostLog(`👑 최종 우승: ${alive[0]?.nickname}`);
    }
  };

  const checkSingleSurvivor = (): boolean => {
    const engine = hostEngineRef.current!;
    const survivors = engine.players.filter((p) => !p.isEliminated && !p.isFolded);
    if (survivors.length === 1) {
      const winner = survivors[0];
      const allCards = [...winner.openCards, ...winner.hiddenCards];
      const sum = allCards.reduce((a, b) => a + b, 0);
      winner.chips += engine.pot;
      addHostLog(`🎉 기권승: ${winner.nickname} (+${engine.pot}칩)`);
      engine.lastShowdownResult = {
        winners: [{ userId: winner.userId, nickname: winner.nickname, allCards, sum, cardCount: allCards.length }],
        pot: engine.pot,
        reason: '전원 기권승',
        details: [],
      };
      engine.pot = 0;
      finalizeEliminations();
      engine.phase = 'SHOWDOWN';
      return true;
    }
    return false;
  };

  const resolveShowdown = () => {
    const engine = hostEngineRef.current!;
    engine.phase = 'SHOWDOWN';
    const survivors = engine.players.filter((p) => !p.isEliminated && !p.isFolded);

    const evaluations = survivors.map((p) => {
      const allCards = [...p.openCards, ...p.hiddenCards];
      const sum = allCards.reduce((acc, v) => acc + v, 0);
      const isBust = sum > engine.limitNumber;
      const diff = isBust ? 999 : engine.limitNumber - sum;
      return { userId: p.userId, nickname: p.nickname, allCards, sum, cardCount: allCards.length, isBust, diff };
    });

    evaluations.sort((a, b) => {
      if (a.isBust !== b.isBust) return a.isBust ? 1 : -1;
      if (a.diff !== b.diff) return a.diff - b.diff;
      return b.cardCount - a.cardCount;
    });

    const best = evaluations[0];
    const winners = evaluations.filter(
      (e) => e.isBust === best.isBust && e.diff === best.diff && e.cardCount === best.cardCount
    );

    const share = Math.floor(engine.pot / winners.length);
    const remainder = engine.pot % winners.length;

    winners.forEach((w, idx) => {
      const player = engine.players.find((p) => p.userId === w.userId)!;
      player.chips += share + (idx === 0 ? remainder : 0);
    });

    const winnerNames = winners.map((w) => `${w.nickname}(${w.sum})`).join(', ');
    addHostLog(`🏆 승리: ${winnerNames} (+${engine.pot}칩)`);

    engine.lastShowdownResult = {
      winners,
      pot: engine.pot,
      reason: best.isBust ? '전원 초과 (최소 초과 승)' : '한계 숫자 근접 승리',
      details: evaluations,
    };
    engine.pot = 0;
    finalizeEliminations();
  };

  const advancePhaseAfterBetting = () => {
    const engine = hostEngineRef.current!;
    if (engine.phase === 'BETTING_1') {
      engine.phase = 'ACTION';
      engine.players.forEach((p) => (p.hasActedInPhase = false));
      if (!engine.players[engine.dealerIndex].isEliminated && !engine.players[engine.dealerIndex].isFolded) {
        engine.turnIndex = engine.dealerIndex;
      } else {
        engine.turnIndex = getNextActiveIndex(engine.dealerIndex);
      }
      addHostLog(`🃏 HIT / STAY 시작`);
    } else if (engine.phase === 'BETTING_2') {
      resolveShowdown();
    }
  };

  const startBettingPhase = (phase: 'BETTING_1' | 'BETTING_2') => {
    const engine = hostEngineRef.current!;
    engine.phase = phase;
    engine.highestBet = 0;
    engine.players.forEach((p) => {
    p.currentBet = 0;
    p.hasActedInPhase = false;
    if (!p.isFolded) p.lastAction = undefined;
    });

    if (!engine.players[engine.dealerIndex].isEliminated && !engine.players[engine.dealerIndex].isFolded) {
      engine.turnIndex = engine.dealerIndex;
    } else {
      engine.turnIndex = getNextActiveIndex(engine.dealerIndex);
    }

    const canAnyoneBet = engine.players.some(
      (p) => !p.isEliminated && !p.isFolded && p.roundTotalBet < engine.maxBetCap && p.chips > 0
    );
    if (!canAnyoneBet) {
      addHostLog(`⚡ 베팅 한도 도달 (스킵)`);
      advancePhaseAfterBetting();
      return;
    }
    addHostLog(`💰 ${phase === 'BETTING_1' ? '1차' : '2차'} 베팅 시작`);
  };

  const startRoundHost = () => {
    const engine = hostEngineRef.current!;
    const activePlayers = engine.players.filter((p) => !p.isEliminated);
    if (activePlayers.length <= 1) {
      engine.phase = 'GAME_OVER';
      addHostLog(`👑 최종 우승: ${activePlayers[0]?.nickname || '없음'}`);
      return;
    }

    engine.round += 1;
    engine.deck = createDeck();
    engine.limitNumber = rollD8();
    engine.baseAnte = calculateBaseAnte(engine.round);
    engine.pot = 0;
    engine.lastShowdownResult = null;

    const minChips = Math.min(...activePlayers.map((p) => p.chips));
    engine.maxBetCap = minChips;
    const actualAnte = Math.min(engine.baseAnte, minChips);

    do {
      engine.dealerIndex = (engine.dealerIndex + 1) % engine.players.length;
    } while (engine.players[engine.dealerIndex].isEliminated);

    engine.players.forEach((p) => {
      p.hand = [];
      p.openCards = [];
      p.hiddenCards = [];
      p.lastAction = undefined;
      p.currentBet = 0;
      p.roundTotalBet = 0;
      p.isFolded = p.isEliminated;
      p.hasSelectedOpen = false;
      p.hasActedInPhase = false;

      if (!p.isEliminated) {
        p.chips -= actualAnte;
        p.roundTotalBet += actualAnte;
        engine.pot += actualAnte;
        p.hand = [engine.deck.pop()!, engine.deck.pop()!, engine.deck.pop()!];
        p.hiddenCards = [...p.hand]; // 오픈 카드 선택 전 뒷면 3장 표시
      }
    });

    engine.phase = 'SELECT_OPEN';
    addHostLog(`🎲 [${engine.round}R] 한계:${engine.limitNumber} / 기본:${actualAnte}칩`);
  };

  const processHostAction = (
    payload: any,
    senderPeerId: string,
    sendState: (d: any, p?: string) => void,
    sendHand: (d: any, p?: string) => void
  ) => {
    const engine = hostEngineRef.current;
    if (!engine) return;

    const { type, userId: actorId } = payload;

    if (type === 'ADD_BOT' && actorId === engine.hostId) {
        if (engine.phase !== 'WAITING' || engine.players.length >= 4) return;
        const usedNames = new Set(engine.players.map((p) => p.nickname));
        const availableNames = BOT_NAMES.filter((n) => !usedNames.has(n));
        const botName =
          availableNames.length > 0
            ? availableNames[Math.floor(Math.random() * availableNames.length)]
            : `AI_${Math.floor(100 + Math.random() * 900)}`;
      engine.players.push({
        userId: 'bot_' + Math.random().toString(36).substring(2, 8),
        peerId: 'BOT',
        nickname: botName,
        isBot: true,
        chips: 30,
        hand: [],
        openCards: [],
        hiddenCards: [],
        currentBet: 0,
        roundTotalBet: 0,
        isFolded: false,
        isEliminated: false,
        hasSelectedOpen: false,
        hasActedInPhase: false,
        connected: true,
      });
      addHostLog(`🤖 AI [${botName}] 추가됨`);
    } else if (type === 'REMOVE_BOT' && actorId === engine.hostId) {
      if (engine.phase !== 'WAITING') return;
      const lastBotIdx = [...engine.players].reverse().findIndex((p) => p.isBot);
      if (lastBotIdx !== -1) {
        const realIdx = engine.players.length - 1 - lastBotIdx;
        const removed = engine.players.splice(realIdx, 1)[0];
        addHostLog(`🗑️ AI [${removed.nickname}] 제거됨`);
      }
    } else if (type === 'JOIN') {
      const existing = engine.players.find((p) => p.userId === actorId);
      if (existing) {
        existing.peerId = senderPeerId;
        existing.connected = true;
        if (payload.nickname) existing.nickname = payload.nickname;
        addHostLog(`🔄 ${existing.nickname} 재접속`);
      } else {
        if (engine.phase !== 'WAITING' || engine.players.length >= 4) return;
        engine.players.push({
          userId: actorId,
          peerId: senderPeerId,
          nickname: payload.nickname || `플레이어${engine.players.length + 1}`,
          chips: 30,
          hand: [],
          openCards: [],
          hiddenCards: [],
          currentBet: 0,
          roundTotalBet: 0,
          isFolded: false,
          isEliminated: false,
          hasSelectedOpen: false,
          hasActedInPhase: false,
          connected: true,
        });
        addHostLog(`👋 ${payload.nickname} 입장`);
      }
    } else if (type === 'START_GAME' && actorId === engine.hostId) {
      if (engine.players.length < 2) return;
      engine.round = 0;
      engine.dealerIndex = -1;
      engine.players.forEach((p) => {
        p.chips = 30;
        p.isEliminated = false;
      });
      startRoundHost();
    } else if (type === 'NEXT_ROUND' && actorId === engine.hostId && engine.phase === 'SHOWDOWN') {
      startRoundHost();
    } else if (type === 'SELECT_OPEN' && engine.phase === 'SELECT_OPEN') {
      const player = engine.players.find((p) => p.userId === actorId);
      if (!player || player.isEliminated || player.hasSelectedOpen) return;
      const chosen = player.hand[payload.cardIndex];
      player.openCards = [chosen];
      player.hiddenCards = player.hand.filter((_, idx) => idx !== payload.cardIndex);
      player.hasSelectedOpen = true;
      addHostLog(`👁️ ${player.nickname}: [${chosen > 0 ? `+${chosen}` : chosen}] 공개`);

      if (engine.players.every((p) => p.isEliminated || p.hasSelectedOpen)) {
        startBettingPhase('BETTING_1');
      }
    } else if (type === 'BET' && (engine.phase === 'BETTING_1' || engine.phase === 'BETTING_2')) {
      const player = engine.players[engine.turnIndex];
      if (!player || player.userId !== actorId) return;

      const maxAdditionalAllowed = Math.min(player.chips, engine.maxBetCap - player.roundTotalBet);
      const { action, raiseAmount } = payload;

      if (action === 'FOLD') {
        player.isFolded = true;
        player.hasActedInPhase = true;
        player.lastAction = {
          id: String(Date.now() + Math.random()),
          text: '🏳️ 포기 (FOLD)',
          tone: 'fold',
          persistent: 'ROUND',
        };
        addHostLog(`🏳️ ${player.nickname}: 포기`);
        if (checkSingleSurvivor()) {
          syncAllFromHost(sendState, sendHand);
          return;
        }
   } else if (action === 'CALL') {
     const toCall = Math.min(engine.highestBet - player.currentBet, maxAdditionalAllowed);
     player.chips -= toCall;
     player.currentBet += toCall;
     player.roundTotalBet += toCall;
     engine.pot += toCall;
     player.hasActedInPhase = true;
     player.lastAction = {
       id: String(Date.now() + Math.random()),
       text: toCall === 0 ? '✅ 체크 (0칩)' : `✅ 콜 (+${toCall}칩)`,
       tone: toCall === 0 ? 'neutral' : 'call',
     };
     addHostLog(toCall === 0 ? `✅ ${player.nickname}: 체크` : `✅ ${player.nickname}: ${toCall}칩 콜`);
   } else if (action === 'RAISE') {
     const addChips = Math.min(raiseAmount || 1, maxAdditionalAllowed);
     if (addChips <= engine.highestBet - player.currentBet) return;
     player.chips -= addChips;
     player.currentBet += addChips;
     player.roundTotalBet += addChips;
     engine.pot += addChips;
     engine.highestBet = player.currentBet;
     engine.players.forEach((p) => {
       if (!p.isEliminated && !p.isFolded) p.hasActedInPhase = false;
     });
     player.hasActedInPhase = true;
     player.lastAction = {
       id: String(Date.now() + Math.random()),
       text: `🔥 레이즈 (+${addChips}칩)`,
       tone: 'raise',
     };
     addHostLog(`🔥 ${player.nickname}: +${addChips}칩 레이즈 (총 ${player.currentBet}칩)`);
   }

      const survivors = engine.players.filter((p) => !p.isEliminated && !p.isFolded);
      const isBettingDone = survivors.every(
        (p) => p.hasActedInPhase && (p.currentBet === engine.highestBet || p.roundTotalBet >= engine.maxBetCap || p.chips === 0)
      );

      if (isBettingDone) {
        advancePhaseAfterBetting();
      } else {
        engine.turnIndex = getNextActiveIndex(engine.turnIndex);
      }
} else if (type === 'CARD_ACTION' && engine.phase === 'ACTION') {
      const player = engine.players[engine.turnIndex];
      if (!player || player.userId !== actorId || player.hasActedInPhase) return;

      if (payload.action === 'HIT') {
          if (engine.deck.length > 0) {
            const drawn = engine.deck.pop()!;
            player.hand.push(drawn);
            player.openCards.push(drawn);
            player.lastAction = {
              id: String(Date.now() + Math.random()),
              text: `🃏 HIT (${drawn > 0 ? `+${drawn}` : drawn})`,
              tone: 'hit',
              persistent: 'TURN',
            };
            addHostLog(`🃏 ${player.nickname}: HIT [${drawn > 0 ? `+${drawn}` : drawn}]`);
          }

        // 덱이 모두 소진되었다면 전원 자동 STAY 처리 후 2차 베팅 진행
        if (engine.deck.length === 0) {
          engine.players.forEach((p) => {
            if (!p.isEliminated && !p.isFolded) p.hasActedInPhase = true;
          });
          addHostLog(`⚠️ 덱 소진 (전원 자동 STAY)`);
          startBettingPhase('BETTING_2');
          syncAllFromHost(sendState, sendHand);
          return;
        }

        // HIT 후에는 아직 STAY하지 않은 상태(false)를 유지하고 다음 사람에게 턴을 넘김
        player.hasActedInPhase = false;
      } else {
          player.hasActedInPhase = true;
          player.lastAction = {
            id: String(Date.now() + Math.random()),
            text: '✋ STAY',
            tone: 'neutral',
            persistent: 'TURN',
          };
          addHostLog(`✋ ${player.nickname}: STAY`);
        }

      const survivors = engine.players.filter((p) => !p.isEliminated && !p.isFolded);
      if (survivors.every((p) => p.hasActedInPhase)) {
        // 모든 생존자가 STAY 상태가 되면 2차 베팅으로 이동
        startBettingPhase('BETTING_2');
      } else {
        // 아직 STAY하지 않은 다음 플레이어에게 턴 이동 (본인 외 다른 사람이 다 STAY했다면 다시 본인에게 돌아옴)
        const nextIdx = getNextActionIndex(engine.turnIndex);
        if (nextIdx !== -1) {
          engine.turnIndex = nextIdx;
        }
      }
    }

    syncAllFromHost(sendState, sendHand);
  };

  const connectToWebRTCRoom = (targetRoomId: string, asHost: boolean, speed: GameSpeed = 'NORMAL') => {
    if (!nickname.trim()) return alert('닉네임을 입력해주세요!');
    const cleanId = targetRoomId.trim().toUpperCase();
    sessionStorage.setItem('webrtc_dice_nick', nickname.trim());

    const newUrl = `${window.location.origin}${window.location.pathname}?room=${cleanId}`;
    window.history.pushState({}, '', newUrl);

    const room = joinRoom({ appId: 'limit-dice-holdem-v1' }, cleanId);
    roomInstanceRef.current = room;

    const [sendState, getState] = room.makeAction<any>('state');
    const [sendHand, getHand] = room.makeAction<any>('hand');
    const [sendAction, getAction] = room.makeAction<any>('action');

    setJoinedRoomId(cleanId);
    setIsHost(asHost);

    if (asHost) {
      hostEngineRef.current = {
        roomId: cleanId,
        hostId: userId,
        gameSpeed: speed,
        phase: 'WAITING',
        round: 0,
        limitNumber: 0,
        baseAnte: 1,
        maxBetCap: 30,
        pot: 0,
        deck: [],
        players: [
          {
            userId,
            peerId: 'HOST_SELF',
            nickname: nickname.trim(),
            chips: 30,
            hand: [],
            openCards: [],
            hiddenCards: [],
            currentBet: 0,
            roundTotalBet: 0,
            isFolded: false,
            isEliminated: false,
            hasSelectedOpen: false,
            hasActedInPhase: false,
            connected: true,
          },
        ],
        dealerIndex: -1,
        turnIndex: 0,
        highestBet: 0,
        lastShowdownResult: null,
        logs: [`방 생성 (${SPEED_LABEL[speed]})`],
      };

      sendActionRef.current = (payload) => {
        processHostAction({ ...payload, userId }, 'HOST_SELF', sendState, sendHand);
      };

      botActionTriggerRef.current = (botUserId, payload) => {
        processHostAction({ ...payload, userId: botUserId }, 'BOT', sendState, sendHand);
      };

      getAction((payload, peerId) => {
        processHostAction(payload, peerId, sendState, sendHand);
      });

      room.onPeerJoin(() => {
        setPeerCount((c) => c + 1);
        syncAllFromHost(sendState, sendHand);
      });

      room.onPeerLeave((peerId) => {
        setPeerCount((c) => Math.max(0, c - 1));
        const p = hostEngineRef.current?.players.find((pl) => pl.peerId === peerId);
        if (p) {
          p.connected = false;
          addHostLog(`⚠️ ${p.nickname} 연결 끊김`);
          syncAllFromHost(sendState, sendHand);
        }
      });

      syncAllFromHost(sendState, sendHand);
    } else {
      sendActionRef.current = (payload) => {
        sendAction({ ...payload, userId });
      };

      getState((state) => setRoomState(state));
      getHand((handData) => setPrivateHand(handData));

      room.onPeerJoin(() => {
        setPeerCount((c) => c + 1);
        sendAction({ type: 'JOIN', userId, nickname: nickname.trim() });
      });

      room.onPeerLeave(() => {
        setPeerCount((c) => Math.max(0, c - 1));
      });
    }
  };

  useEffect(() => {
    return () => {
      roomInstanceRef.current?.leave();
    };
  }, []);

  const copyInviteLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!joinedRoomId) {
    return (
      <Lobby
        nickname={nickname}
        setNickname={setNickname}
        roomIdInput={roomIdInput}
        setRoomIdInput={setRoomIdInput}
        onCreateRoom={(speed) =>
          connectToWebRTCRoom(Math.random().toString(36).substring(2, 8).toUpperCase(), true, speed)
        }
        onJoinRoom={(code) => connectToWebRTCRoom(code, false)}
      />
    );
  }

  if (!roomState) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-4 text-center">
        <Wifi className="w-12 h-12 text-emerald-400 animate-ping mb-4" />
        <h2 className="text-xl font-bold mb-2">방장(Host)과 P2P 직접 연결 중...</h2>
        <p className="text-slate-400 text-sm max-w-md">
          방 코드 <strong>{joinedRoomId}</strong>의 방장 브라우저를 찾고 있습니다.
        </p>
      </div>
    );
  }

  const me = roomState.players.find((p) => p.userId === userId);
  const isMyTurn = roomState.turnUserId === userId;
  const botCount = roomState.players.filter((p) => p.isBot).length;

  return (
    <div className="h-[100dvh] overflow-hidden bg-slate-950 text-white flex flex-col">
      {/* 상단 슬림 헤더 + 토글 버튼 */}
      <header className="shrink-0 bg-slate-900/95 border-b border-slate-800 px-3 sm:px-6 py-2.5">
        <div className="flex items-center justify-between gap-2">
          {/* 좌측: 방 정보 토글 버튼 + PC용 인라인 정보 */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowRoomInfo((prev) => !prev)}
              className={`flex items-center gap-1.5 text-xs font-bold px-2.5 py-1.5 rounded-lg border transition ${
                showRoomInfo
                  ? 'bg-emerald-950/80 border-emerald-500 text-emerald-300'
                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
              }`}
            >
              <Info className="w-3.5 h-3.5 text-emerald-400" />
              <span>방 정보</span>
              {showRoomInfo ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            {/* 데스크톱(md 이상)에서는 방 코드와 초대 복사 버튼을 바로 노출 */}
            <div className="hidden md:flex items-center gap-2.5">
              <span className="font-bold text-emerald-400 flex items-center gap-1 text-sm">
                <Dices className="w-4 h-4" /> {roomState.roomId}
              </span>
              <span className="text-[11px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded-full flex items-center gap-1">
                <Wifi className="w-3 h-3 text-emerald-400" /> {isHost ? 'HOST' : 'P2P'} ({peerCount + 1}명)
              </span>
              <button
                onClick={copyInviteLink}
                className="flex items-center gap-1 text-xs bg-slate-800 hover:bg-slate-700 px-2.5 py-1 rounded-lg border border-slate-700 transition"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? '복사됨!' : '초대 URL'}
              </button>
            </div>
          </div>

          {/* 중앙: 라운드 / 기본 베팅 / 상한선 (모바일에서도 한눈에 보이도록 압축) */}
          <div className="flex items-center gap-2.5 sm:gap-5 text-xs sm:text-sm">
            <div>
              <span className="text-slate-400 hidden sm:inline">라운드: </span>
              <strong className="text-amber-400">{roomState.round}R</strong>
            </div>
            <div>
              <span className="text-slate-400">기본: </span>
              <strong className="text-slate-200">{roomState.baseAnte}칩</strong>
            </div>
            <div>
              <span className="text-slate-400">상한: </span>
              <strong className="text-rose-400">{roomState.maxBetCap}칩</strong>
            </div>
          </div>

          {/* 우측: 모바일용 진행 로그 토글 버튼 */}
          <button
            type="button"
            onClick={() => setShowLogs((prev) => !prev)}
            className={`lg:hidden flex items-center gap-1.5 text-xs font-bold px-2.5 py-1.5 rounded-lg border transition ${
              showLogs
                ? 'bg-indigo-950/90 border-indigo-400 text-indigo-200'
                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
            }`}
          >
            <ScrollText className="w-3.5 h-3.5 text-indigo-400" />
            <span>로그</span>
          </button>
        </div>

        {/* 토글 시 펼쳐지는 방 상세 정보 및 초대 URL 복사 바 */}
        {showRoomInfo && (
          <div className="mt-2.5 pt-2.5 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-emerald-400 flex items-center gap-1">
                <Dices className="w-4 h-4" /> ROOM: {roomState.roomId}
              </span>
              <span className="bg-slate-800 text-slate-300 px-2 py-0.5 rounded-full flex items-center gap-1">
                <Wifi className="w-3 h-3 text-emerald-400" /> {isHost ? 'HOST' : 'P2P'} ({peerCount + 1}명)
              </span>
              <span className="bg-indigo-950 text-indigo-300 border border-indigo-800/60 px-2 py-0.5 rounded-full">
                속도: {SPEED_LABEL[roomState.gameSpeed]}
              </span>
            </div>

            <button
              onClick={copyInviteLink}
              className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-1.5 rounded-lg transition"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? '링크 복사됨!' : '초대 URL 복사'}
            </button>
          </div>
        )}
      </header>

      {/* 메인 테이블 + 로그 영역 */}
      <div className="relative flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <main className="flex-1 min-h-0 overflow-y-auto flex flex-col justify-between p-3 sm:p-6 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-emerald-950/40 via-slate-950 to-slate-950">
         {/* 상대방 좌석: 인원수에 따라 1열 / 2열 / 3열 자동 배치 */}
          {(() => {
            const opponents = roomState.players.filter((p) => p.userId !== userId);
            const gridClass =
              opponents.length === 1
                ? 'flex justify-center'
                : opponents.length === 2
                ? 'grid grid-cols-2 gap-2 sm:gap-4'
                : 'grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-4';

            return (
              <div className={`${gridClass} max-w-5xl w-full mx-auto`}>
                {opponents.map((p) => (
                  <OpponentSeat
                    key={p.userId}
                    player={p}
                    opponentCount={opponents.length}
                    phase={roomState.phase}
                    round={roomState.round}
                    isTurn={roomState.turnUserId === p.userId}
                    isDealer={roomState.dealerUserId === p.userId}
                    isDealingReady={isDealingReady}
                  />
                ))}
              </div>
            );
          })()}

          {/* 중앙 대기방 / 주사위 롤러 / 쇼다운 */}
          <div className="my-2 sm:my-4 flex flex-col items-center justify-center">
            {roomState.phase === 'WAITING' ? (
              <div className="text-center bg-slate-900/90 border border-slate-800 p-5 sm:p-8 rounded-3xl max-w-md w-full">
                <h2 className="text-lg sm:text-xl font-bold mb-2">플레이어 대기 중 ({roomState.players.length}/4명)</h2>
                <p className="text-slate-400 text-xs sm:text-sm mb-4">
                  상단 <strong>방 정보 → 초대 URL 복사</strong>로 친구를 초대하거나 <strong>AI 봇</strong>을 추가하세요.
                </p>

                {isHost ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        onClick={() => sendActionRef.current?.({ type: 'ADD_BOT' })}
                        disabled={roomState.players.length >= 4}
                        className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-800 disabled:text-slate-500 text-xs sm:text-sm font-bold rounded-xl transition"
                      >
                        <Bot className="w-4 h-4" /> + AI 봇 추가
                      </button>
                      {botCount > 0 && (
                        <button
                          onClick={() => sendActionRef.current?.({ type: 'REMOVE_BOT' })}
                          className="flex items-center gap-1 px-3 py-2 bg-slate-800 hover:bg-rose-950 text-rose-300 border border-slate-700 text-xs font-semibold rounded-xl transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> AI 제거
                        </button>
                      )}
                    </div>

                    <button
                      onClick={() => sendActionRef.current?.({ type: 'START_GAME' })}
                      disabled={roomState.players.length < 2}
                      className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:text-slate-500 font-bold rounded-xl transition shadow-lg text-sm sm:text-base"
                    >
                      게임 시작하기 ({roomState.players.length}인)
                    </button>
                  </div>
                ) : (
                  <p className="text-amber-400 text-xs sm:text-sm animate-pulse">방장이 게임을 시작하기를 기다리고 있습니다...</p>
                )}
              </div>
            ) : (
              <DiceRoller
                round={roomState.round}
                limitNumber={roomState.limitNumber}
                pot={roomState.pot}
                gameSpeed={roomState.gameSpeed}
                onRollComplete={() => setIsDealingReady(true)}
              />
            )}

            <ShowdownModal
              phase={roomState.phase}
              result={roomState.lastShowdownResult}
              isHost={isHost}
              onNextRound={() => sendActionRef.current?.({ type: 'NEXT_ROUND' })}
              onRestartGame={() => sendActionRef.current?.({ type: 'START_GAME' })}
            />
          </div>

          {/* 내 손패 및 액션 컨트롤 */}
          {me && (
            <PlayerHand
              me={me}
              roomState={roomState}
              privateHand={privateHand}
              isMyTurn={isMyTurn}
              isDealingReady={isDealingReady}
              onAction={(payload) => sendActionRef.current?.(payload)}
            />
          )}
        </main>

        {/* 모바일용 진행 로그 팝업 드로어 (showLogs가 true일 때만 표시) */}
        {showLogs && (
          <div className="lg:hidden absolute inset-x-0 bottom-0 z-30 h-64 bg-slate-900/98 border-t-2 border-indigo-500/60 p-4 flex flex-col shadow-2xl backdrop-blur-md">
            <div className="shrink-0 flex items-center justify-between mb-2.5">
              <h3 className="text-xs font-bold text-indigo-300 uppercase tracking-wider flex items-center gap-1.5">
                <ScrollText className="w-3.5 h-3.5" /> 진행 로그 & 덱 구성
              </h3>
              <button
                type="button"
                onClick={() => setShowLogs(false)}
                className="p-1 bg-slate-800 hover:bg-slate-700 rounded-lg text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-1.5 text-xs">
              {roomState.logs.map((log, i) => (
                <div
                  key={i}
                  className="px-2.5 py-1.5 bg-slate-950/80 rounded-lg text-slate-300 border border-slate-800/70"
                >
                  {log}
                </div>
              ))}
            </div>

            <div className="shrink-0 mt-2 bg-slate-950 px-3 py-2 rounded-xl border border-slate-800 text-[11px] text-slate-400 flex items-center justify-between">
              <span className="font-bold text-slate-300">📋 덱(35장):</span>
              <span>+7(1) +6(2) +5(3) +4(4) +3(5) +2(6) +1(7) -1(7)</span>
            </div>
          </div>
        )}

        {/* 데스크톱(lg 이상) 고정 우측 로그 사이드바 */}
        <aside className="hidden lg:flex w-72 shrink-0 bg-slate-900 border-l border-slate-800 p-4 flex-col overflow-hidden">
          <h3 className="shrink-0 text-xs font-bold text-slate-400 uppercase tracking-wider mb-2.5">
            진행 로그
          </h3>

          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-1.5 text-xs">
            {roomState.logs.map((log, i) => (
              <div
                key={i}
                className="px-2.5 py-1.5 bg-slate-950/70 rounded-lg text-slate-300 border border-slate-800/70 truncate"
                title={log}
              >
                {log}
              </div>
            ))}
          </div>

          <div className="shrink-0 mt-3 bg-slate-950 p-3 rounded-xl border border-slate-800 text-[11px] text-slate-400">
            <div className="font-bold text-slate-300 mb-1">📋 덱 (35장)</div>
            <div>+7(1) +6(2) +5(3) +4(4)</div>
            <div>+3(5) +2(6) +1(7) -1(7)</div>
          </div>
        </aside>
      </div>
    </div>
  );
}