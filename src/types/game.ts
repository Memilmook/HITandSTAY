export type GamePhase = 'WAITING' | 'SELECT_OPEN' | 'BETTING_1' | 'ACTION' | 'BETTING_2' | 'SHOWDOWN' | 'GAME_OVER';
export type GameSpeed = 'SLOW' | 'NORMAL' | 'FAST';

export interface PlayerActionFeedback {
  id: string;
  text: string;
  tone: 'neutral' | 'call' | 'raise' | 'fold' | 'hit';
  persistent?: 'TURN' | 'ROUND'; // TURN: 내 차례가 다시 올 때까지 유지, ROUND: 라운드 끝날 때까지 유지
}

export interface PlayerInternal {
  userId: string;
  peerId: string;
  nickname: string;
  isBot?: boolean;
  chips: number;
  hand: number[];
  openCards: number[];
  hiddenCards: number[];
  currentBet: number;
  roundTotalBet: number;
  isFolded: boolean;
  isEliminated: boolean;
  hasSelectedOpen: boolean;
  hasActedInPhase: boolean;
  connected: boolean;
  lastAction?: PlayerActionFeedback;
}

export interface PlayerPublic {
  userId: string;
  nickname: string;
  isBot?: boolean;
  chips: number;
  openCards: number[];
  hiddenCardCount: number;
  revealedCards?: number[];
  currentBet: number;
  roundTotalBet: number;
  isFolded: boolean;
  isEliminated: boolean;
  hasSelectedOpen: boolean;
  connected: boolean;
  lastAction?: PlayerActionFeedback;
}

export interface RoomPublicState {
  roomId: string;
  hostId: string;
  gameSpeed: GameSpeed;
  phase: GamePhase;
  round: number;
  limitNumber: number;
  baseAnte: number;
  maxBetCap: number;
  pot: number;
  highestBet: number;
  turnUserId: string | null;
  dealerUserId: string | null;
  players: PlayerPublic[];
  lastShowdownResult: any;
  logs: string[];
}