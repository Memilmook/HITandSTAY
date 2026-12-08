import React, { useEffect, useRef, useState } from 'react';
import { joinRoom } from 'trystero/mqtt';
import { Copy, Check, Dices, Wifi } from 'lucide-react';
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

  const sendActionRef = useRef<((data: any, targetPeer?: string) => void) | null>(null);
  const roomInstanceRef = useRef<any>(null);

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

  const syncAllFromHost = (
    sendState: (data: any, peer?: string) => void,
    sendHand: (data: any, peer?: string) => void
  ) => {
    const engine = hostEngineRef.current;
    if (!engine) return;

    const publicPlayers: PlayerPublic[] = engine.players.map((p) => ({
      userId: p.userId,
      nickname: p.nickname,
      chips: p.chips,
      openCards: p.openCards,
      hiddenCardCount: p.hiddenCards.length,
      currentBet: p.currentBet,
      roundTotalBet: p.roundTotalBet,
      isFolded: p.isFolded,
      isEliminated: p.isEliminated,
      hasSelectedOpen: p.hasSelectedOpen,
      connected: p.connected,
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

  const finalizeEliminations = () => {
    const engine = hostEngineRef.current!;
    engine.players.forEach((p) => {
      if (!p.isEliminated && p.chips <= 0) {
        p.isEliminated = true;
        addHostLog(`💀 ${p.nickname}님이 칩을 모두 잃어 탈락했습니다.`);
      }
    });
    const alive = engine.players.filter((p) => !p.isEliminated);
    if (alive.length <= 1) {
      engine.phase = 'GAME_OVER';
      addHostLog(`👑 최종 우승: ${alive[0]?.nickname}!`);
    }
  };

  const checkSingleSurvivor = (): boolean => {
    const engine = hostEngineRef.current!;
    const survivors = engine.players.filter((p) => !p.isEliminated && !p.isFolded);
    if (survivors.length === 1) {
      const winner = survivors[0];
      winner.chips += engine.pot;
      addHostLog(`🎉 전원 기권! ${winner.nickname}님이 팟 ${engine.pot}칩을 획득했습니다.`);
      engine.lastShowdownResult = {
        winners: [{ userId: winner.userId, nickname: winner.nickname, sum: '-', cardCount: winner.openCards.length + winner.hiddenCards.length }],
        pot: engine.pot,
        reason: '기권승',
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

    const winnerNames = winners.map((w) => `${w.nickname}(합:${w.sum}, ${w.cardCount}장)`).join(', ');
    addHostLog(`🏆 쇼다운 결과! 승자: ${winnerNames} — 팟 ${engine.pot}칩 획득!`);

    engine.lastShowdownResult = {
      winners,
      pot: engine.pot,
      reason: best.isBust ? '전원 버스트(최소 초과자 승리)' : '한계 숫자 근접 승리',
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
      addHostLog(`🃏 카드 액션(HIT / STAY) 페이즈 시작!`);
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
      addHostLog(`⚡ 모든 플레이어가 최대 베팅 한도에 도달하여 베팅을 건너뜁니다.`);
      advancePhaseAfterBetting();
      return;
    }
    addHostLog(`💰 ${phase === 'BETTING_1' ? '1차' : '2차'} 베팅 시작! (${engine.players[engine.turnIndex].nickname}님 차례)`);
  };

  const startRoundHost = () => {
    const engine = hostEngineRef.current!;
    const activePlayers = engine.players.filter((p) => !p.isEliminated);
    if (activePlayers.length <= 1) {
      engine.phase = 'GAME_OVER';
      addHostLog(`🏆 게임 종료! 최종 우승자: ${activePlayers[0]?.nickname || '없음'}`);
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
      }
    });

    engine.phase = 'SELECT_OPEN';
    addHostLog(`🎲 ${engine.round}라운드 시작! 한계 숫자: [${engine.limitNumber}], 기본 베팅: ${actualAnte}칩 (베팅 상한: ${engine.maxBetCap}칩)`);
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

    if (type === 'JOIN') {
      const existing = engine.players.find((p) => p.userId === actorId);
      if (existing) {
        existing.peerId = senderPeerId;
        existing.connected = true;
        if (payload.nickname) existing.nickname = payload.nickname;
        addHostLog(`🔄 ${existing.nickname}님이 재연결되었습니다.`);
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
        addHostLog(`👋 ${payload.nickname}님이 P2P로 입장했습니다.`);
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
      addHostLog(`👁️ ${player.nickname}님이 공개 카드를 선택했습니다.`);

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
        addHostLog(`🏳️ ${player.nickname}님이 포기(FOLD)했습니다.`);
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
        addHostLog(toCall === 0 ? `✅ ${player.nickname}님이 체크(Check)했습니다.` : `✅ ${player.nickname}님이 ${toCall}칩 콜(Call)했습니다.`);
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
        addHostLog(`🔥 ${player.nickname}님이 총 ${player.currentBet}칩으로 레이즈(Raise)했습니다!`);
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
      if (!player || player.userId !== actorId) return;

      if (payload.action === 'HIT') {
        if (engine.deck.length > 0) {
          const drawn = engine.deck.pop()!;
          player.hand.push(drawn);
          player.openCards.push(drawn);
          addHostLog(`🃏 ${player.nickname}님이 HIT! 공개 카드 [${drawn > 0 ? `+${drawn}` : drawn}] 획득. (계속 선택 가능)`);
        }

        // 덱이 바닥났으면 자동 STAY 처리, 아니면 STAY를 누를 때까지 본인 턴 유지
        if (engine.deck.length === 0) {
          player.hasActedInPhase = true;
          addHostLog(`⚠️ 덱의 카드가 모두 소진되어 ${player.nickname}님이 자동 STAY 됩니다.`);
        } else {
          player.hasActedInPhase = false;
        }
      } else {
        player.hasActedInPhase = true;
        addHostLog(`✋ ${player.nickname}님이 STAY를 선택했습니다.`);
      }

      const survivors = engine.players.filter((p) => !p.isEliminated && !p.isFolded);
      if (survivors.every((p) => p.hasActedInPhase)) {
        startBettingPhase('BETTING_2');
      } else if (player.hasActedInPhase) {
        // STAY를 눌렀을 때만 다음 사람에게 턴을 넘김
        engine.turnIndex = getNextActiveIndex(engine.turnIndex);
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

    const [sendState, getState] = room.makeAction<RoomPublicState>('state');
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
        logs: [`방(${cleanId})이 생성되었습니다. (게임 속도: ${SPEED_LABEL[speed]})`],
      };

      sendActionRef.current = (payload) => {
        processHostAction({ ...payload, userId }, 'HOST_SELF', sendState, sendHand);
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
          addHostLog(`⚠️ ${p.nickname}님과의 P2P 연결이 끊어졌습니다.`);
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

  return (
    /* 전체 화면을 h-screen overflow-hidden으로 고정하여 바깥쪽 스크롤 방지 */
    <div className="h-screen overflow-hidden bg-slate-950 text-white flex flex-col">
      {/* 상단 헤더 */}
      <header className="shrink-0 bg-slate-900/90 border-b border-slate-800 px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="font-bold text-emerald-400 flex items-center gap-1.5">
            <Dices className="w-5 h-5" /> ROOM: {roomState.roomId}
          </span>
          <span className="text-[11px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded-full flex items-center gap-1">
            <Wifi className="w-3 h-3 text-emerald-400" /> {isHost ? 'HOST' : 'P2P'} ({peerCount + 1}명)
          </span>
          <span className="text-[11px] bg-indigo-950 text-indigo-300 border border-indigo-800/60 px-2 py-0.5 rounded-full">
            속도: {SPEED_LABEL[roomState.gameSpeed]}
          </span>
          <button
            onClick={copyInviteLink}
            className="flex items-center gap-1.5 text-xs bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg border border-slate-700 transition"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? '링크 복사됨!' : '초대 URL 복사'}
          </button>
        </div>

        <div className="flex items-center gap-6 text-sm">
          <div>
            라운드: <strong className="text-amber-400">{roomState.round}R</strong>
          </div>
          <div>
            기본 베팅: <strong className="text-slate-200">{roomState.baseAnte}칩</strong>
          </div>
          <div>
            베팅 상한(Cap): <strong className="text-rose-400">{roomState.maxBetCap}칩</strong>
          </div>
        </div>
      </header>

      {/* 메인 테이블 + 우측 로그 컨테이너 (min-h-0 필수) */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <main className="flex-1 min-h-0 overflow-y-auto flex flex-col justify-between p-6 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-emerald-950/40 via-slate-950 to-slate-950">
          {/* 상대방 좌석 */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-4xl w-full mx-auto">
            {roomState.players
              .filter((p) => p.userId !== userId)
              .map((p) => (
                <OpponentSeat
                  key={p.userId}
                  player={p}
                  round={roomState.round}
                  isTurn={roomState.turnUserId === p.userId}
                  isDealer={roomState.dealerUserId === p.userId}
                />
              ))}
          </div>

          {/* 중앙 주사위 롤러 및 대기방 / 쇼다운 */}
          <div className="my-4 flex flex-col items-center justify-center">
            {roomState.phase === 'WAITING' ? (
              <div className="text-center bg-slate-900/90 border border-slate-800 p-8 rounded-3xl max-w-md">
                <h2 className="text-xl font-bold mb-2">플레이어 대기 중 ({roomState.players.length}/4명)</h2>
                <p className="text-slate-400 text-sm mb-6">
                  상단의 <strong>초대 URL 복사</strong> 버튼을 눌러 친구들에게 링크를 공유하세요.
                  {isHost && <span className="block text-amber-400/90 text-xs mt-2">※ 호스트는 게임 중 브라우저를 닫지 마세요!</span>}
                </p>
                {isHost ? (
                  <button
                    onClick={() => sendActionRef.current?.({ type: 'START_GAME' })}
                    disabled={roomState.players.length < 2}
                    className="px-8 py-3 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:text-slate-500 font-bold rounded-xl transition"
                  >
                    게임 시작하기
                  </button>
                ) : (
                  <p className="text-amber-400 text-sm animate-pulse">방장이 게임을 시작하기를 기다리고 있습니다...</p>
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

        {/* 우측 로그 사이드바 (로그 영역 내부에만 스크롤 생성) */}
        <aside className="w-full lg:w-80 h-48 lg:h-auto shrink-0 bg-slate-900 border-t lg:border-t-0 lg:border-l border-slate-800 p-4 flex flex-col overflow-hidden">
          <h3 className="shrink-0 text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">
            실시간 P2P 진행 로그
          </h3>

          {/* 로그 리스트 스크롤 영역 */}
          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-2 text-xs">
            {roomState.logs.map((log, i) => (
              <div
                key={i}
                className="p-2.5 bg-slate-950/70 rounded-lg text-slate-300 border border-slate-800/80 leading-relaxed"
              >
                {log}
              </div>
            ))}
          </div>

          <div className="shrink-0 mt-3 bg-slate-950 p-3 rounded-xl border border-slate-800 text-[11px] text-slate-400">
            <div className="font-bold text-slate-300 mb-1">📋 덱 구성 (총 35장)</div>
            <div>+7(1장), +6(2장), +5(3장), +4(4장)</div>
            <div>+3(5장), +2(6장), +1(7장), -1(7장)</div>
          </div>
        </aside>
      </div>
    </div>
  );
}