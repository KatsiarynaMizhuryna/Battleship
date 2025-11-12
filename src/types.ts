export interface Position {
  x: number;
  y: number;
}

export interface Ship {
  position: Position;
  direction: boolean;
  length: number;
  type: 'small' | 'medium' | 'large' | 'huge';
}

export type AttackStatus = 'miss' | 'shot' | 'killed';

export interface Player {
  id: number;
  name: string;
  password: string;
  index: string | number;
  wins: number;
}

export interface GameRoom {
  roomId: string | number;
  players: { name: string; index: string | number }[];
  gameStarted: boolean;
}

export interface GameSession {
  gameId: string | number;
  players: [string | number, string | number];
  ships: Map<string | number, Ship[]>;
  board: Map<string | number, Set<string>>;
  currentTurn: string | number;
  shipsReceived: Set<string | number>;
  playerMap: Map<string, string>;
}

export interface RegData {
  name: string;
  password: string;
}

export type CreateRoomData = '';

export interface AddUserToRoomData {
  indexRoom: string | number;
}

export interface AddShipsData {
  gameId: string | number;
  ships: Ship[];
  indexPlayer: string | number;
}

export interface AttackData {
  gameId: string | number;
  x: number;
  y: number;
  indexPlayer: string | number;
}

export interface RandomAttackData {
  gameId: string | number;
  indexPlayer: string | number;
}

export interface RegResponse {
  name: string;
  index: string | number;
  error: boolean;
  errorText: string;
}

export interface WinnerInfo {
  name: string;
  wins: number;
}

export interface RoomInfo {
  roomId: string | number;
  roomUsers: {
    name: string;
    index: string | number;
  }[];
}

export interface CreateGameResponse {
  idGame: string | number;
  idPlayer: string | number;
}

export interface StartGameResponse {
  ships: Ship[];
  currentPlayerIndex: string | number;
}

export interface TurnResponse {
  currentPlayer: string | number;
}

export interface AttackResponse {
  position: Position;
  currentPlayer: string | number;
  status: AttackStatus;
}

export interface FinishResponse {
  winPlayer: string | number;
}

export interface ErrorResponse {
  errorText: string;
}

export type MessageData =
  | RegData
  | RegResponse
  | RoomInfo[]
  | WinnerInfo[]
  | AddShipsData
  | AttackData
  | RandomAttackData
  | CreateRoomData
  | AddUserToRoomData
  | ErrorResponse
  | CreateGameResponse
  | TurnResponse
  | StartGameResponse
  | AttackResponse
  | FinishResponse
  | string
  | null;

export interface WSMessage<T extends MessageData = MessageData> {
  type: string;
  data: T;
  id: number;
}

export interface BroadcastMessage {
  target: string;
  data: WSMessage<MessageData> | string;
}
