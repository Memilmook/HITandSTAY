export type GamePhase = 'WAITING' | 'SELECT_OPEN' | 'BETTING_1' | 'ACTION' | 'BETTING_2' | 'SHOWDOWN' | 'GAME_OVER';
export type GameSpeed = 'SLOW' | 'NORMAL' | 'FAST';

export interface PlayerInternal {
  userId: string;
  peerId: string;
  nickname: string;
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
}

export interface PlayerPublic {
  userId: string;
  nickname: string;
  chips: number;
  openCards: number[];
  hiddenCardCount: number;
  revealedCards?: number[]; // 쇼다운/게임 종료 시 공개되는 전체 카드
  currentBet: number;
  roundTotalBet: number;
  isFolded: boolean;
  isEliminated: boolean;
  hasSelectedOpen: boolean;
  connected: boolean;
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