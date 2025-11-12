import { WebSocket } from 'ws';
import { GameManager } from './gameManager.js';
import { PlayerManager } from './playerManager.js';
import type {
  WSMessage,
  RegData,
  AddShipsData,
  AttackData,
  RandomAttackData,
  RoomInfo,
  AddUserToRoomData,
  CreateGameResponse,
  StartGameResponse,
  TurnResponse,
  AttackResponse,
  FinishResponse,
  RegResponse,
  WinnerInfo,
} from '../types.js';

export class MessageHandler {
  constructor(
    private gameManager: GameManager,
    private playerManager: PlayerManager,
  ) {}

  async handleMessage(
    message: WSMessage,
    ws: WebSocket,
  ): Promise<Array<{ target: string; data: WSMessage }>> {
    switch (message.type) {
      case 'reg':
        return this.handleRegistration(message.data as RegData, ws);

      case 'create_room':
        return this.handleCreateRoom();

      case 'add_user_to_room':
        return this.handleAddUserToRoom(message.data as AddUserToRoomData, ws);

      case 'add_ships':
        return this.handleAddShips(message.data as AddShipsData);

      case 'attack':
        return this.handleAttack(message.data as AttackData);

      case 'randomAttack':
        return this.handleRandomAttack(message.data as RandomAttackData);

      default:
        return [
          {
            target: 'self',
            data: {
              type: 'error',
              data: JSON.stringify({ errorText: 'Unknown message type' }),
              id: 0,
            },
          },
        ];
    }
  }

  private handleRegistration(
    data: RegData,
    ws: WebSocket,
  ): Array<{ target: string; data: WSMessage }> {
    const result = this.playerManager.register(data);

    const responseData: RegResponse = {
      name: data.name,
      index: result.player?.index || '',
      error: !result.success,
      errorText: result.errorText || '',
    };

    const response: WSMessage = {
      type: 'reg',
      data: JSON.stringify(responseData),
      id: 0,
    };

    if (result.success && result.player) {
      this.playerManager.setConnection(String(result.player.index), ws);
      return [
        { target: 'self', data: response },
        ...this.broadcastRoomUpdate(),
        ...this.broadcastWinnersUpdate(),
      ];
    }

    return [{ target: 'self', data: response }];
  }

  private handleCreateRoom(): Array<{ target: string; data: WSMessage }> {
    const roomId = this.gameManager.createRoom();
    const roomData: RoomInfo[] = this.gameManager.getAvailableRooms().map((room) => ({
      roomId: room.roomId,
      roomUsers: room.players.map((p) => ({ name: p.name, index: p.index })),
    }));

    return [
      {
        target: 'self',
        data: {
          type: 'create_room',
          data: JSON.stringify({ roomId }),
          id: 0,
        },
      },
      {
        target: 'all',
        data: {
          type: 'update_room',
          data: JSON.stringify(roomData),
          id: 0,
        },
      },
    ];
  }

  private handleAddUserToRoom(
    data: AddUserToRoomData,
    ws: WebSocket,
  ): Array<{ target: string; data: WSMessage }> {
    const player = this.playerManager.getPlayerByConnection(ws);
    if (!player) return this.errorResponse(ws, 'Player not found');

    const result = this.gameManager.addUserToRoom(String(data.indexRoom), {
      name: player.name,
      index: player.index,
    });

    if (!result.success) return this.errorResponse(ws, 'Cannot join room');

    if (result.gameId) {
      const game = this.gameManager.getGame(result.gameId);
      if (!game) return [];

      const responses: Array<{ target: string; data: WSMessage }> = [];

      for (const [globalIndex, idPlayer] of game.playerMap.entries()) {
        const createGameData: CreateGameResponse = {
          idGame: result.gameId,
          idPlayer: idPlayer,
        };
        responses.push({
          target: globalIndex,
          data: {
            type: 'create_game',
            data: JSON.stringify(createGameData),
            id: 0,
          },
        });
      }

      return [...responses, ...this.broadcastRoomUpdate()];
    }

    return this.broadcastRoomUpdate();
  }

  private handleAddShips(data: AddShipsData): Array<{ target: string; data: WSMessage }> {
    const game = this.gameManager.getGame(String(data.gameId));
    if (!game) {
      return [
        {
          target: String(data.indexPlayer),
          data: {
            type: 'error',
            data: JSON.stringify({ errorText: 'Game not found' }),
            id: 0,
          },
        },
      ];
    }

    const idPlayer = game.playerMap.get(String(data.indexPlayer));
    if (!idPlayer) {
      return [
        {
          target: String(data.indexPlayer),
          data: {
            type: 'error',
            data: JSON.stringify({ errorText: 'Player not in game' }),
            id: 0,
          },
        },
      ];
    }

    const success = this.gameManager.addShips(String(data.gameId), idPlayer, data.ships);

    if (!success) {
      return [
        {
          target: String(data.indexPlayer),
          data: {
            type: 'error',
            data: JSON.stringify({ errorText: 'Cannot add ships' }),
            id: 0,
          },
        },
      ];
    }

    if (this.gameManager.isGameReady(String(data.gameId))) {
      const responses: Array<{ target: string; data: WSMessage }> = [];

      for (const [globalIndex] of game.playerMap.entries()) {
        const startGameData: StartGameResponse = {
          ships: [],
          currentPlayerIndex: game.currentTurn,
        };

        responses.push({
          target: globalIndex,
          data: {
            type: 'start_game',
            data: JSON.stringify(startGameData),
            id: 0,
          },
        });
      }

      const turnData: TurnResponse = { currentPlayer: game.currentTurn };
      responses.push({
        target: 'all',
        data: {
          type: 'turn',
          data: JSON.stringify(turnData),
          id: 0,
        },
      });

      return responses;
    }

    return [];
  }

  private handleAttack(data: AttackData): Array<{ target: string; data: WSMessage }> {
    const game = this.gameManager.getGame(String(data.gameId));
    if (!game) return [];

    const idPlayer = game.playerMap.get(String(data.indexPlayer));
    if (!idPlayer) return [];

    const result = this.gameManager.attack(String(data.gameId), idPlayer, data.x, data.y);
    if (!result.success) return this.errorResponseByIndex(data.indexPlayer, 'Invalid attack');

    const responses: Array<{ target: string; data: WSMessage }> = [];

    const attackResponse: AttackResponse = {
      position: { x: data.x, y: data.y },
      currentPlayer: idPlayer,
      status: result.status!,
    };
    responses.push({
      target: 'all',
      data: { type: 'attack', data: JSON.stringify(attackResponse), id: 0 },
    });

    if (result.status === 'killed' && result.hitPositions) {
      for (const pos of result.hitPositions) {
        const missResponse: AttackResponse = {
          position: pos,
          currentPlayer: idPlayer,
          status: 'miss',
        };
        responses.push({
          target: 'all',
          data: { type: 'attack', data: JSON.stringify(missResponse), id: 0 },
        });
      }
    }

    const winnerIdPlayer = this.gameManager.checkWinner(String(data.gameId));
    if (winnerIdPlayer) {
      const winnerGlobal = [...game.playerMap.entries()].find(
        ([, id]) => id === winnerIdPlayer,
      )?.[0];
      if (winnerGlobal) this.playerManager.incrementWins(winnerGlobal);

      const finishData: FinishResponse = { winPlayer: winnerIdPlayer };
      responses.push({
        target: 'all',
        data: { type: 'finish', data: JSON.stringify(finishData), id: 0 },
      });

      responses.push(...this.broadcastWinnersUpdate());
      this.gameManager.removeGame(String(data.gameId));
    } else {
      const turnData: TurnResponse = { currentPlayer: game.currentTurn };
      responses.push({
        target: 'all',
        data: { type: 'turn', data: JSON.stringify(turnData), id: 0 },
      });
    }

    return responses;
  }
  private handleRandomAttack(data: RandomAttackData): Array<{ target: string; data: WSMessage }> {
    const game = this.gameManager.getGame(String(data.gameId));
    if (!game) return [];

    const idPlayer = game.playerMap.get(String(data.indexPlayer));
    if (!idPlayer) return [];

    const result = this.gameManager.randomAttack(String(data.gameId), idPlayer);
    if (!result.success || !result.position)
      return this.errorResponseByIndex(data.indexPlayer, 'Invalid random attack');

    return this.handleAttack({
      gameId: data.gameId,
      indexPlayer: data.indexPlayer,
      x: result.position.x,
      y: result.position.y,
    });
  }

  private broadcastRoomUpdate(): Array<{ target: string; data: WSMessage }> {
    const rooms = this.gameManager.getAvailableRooms();
    const roomsData: RoomInfo[] = rooms.map((room) => ({
      roomId: room.roomId,
      roomUsers: room.players.map((p) => ({ name: p.name, index: p.index })),
    }));

    return [
      { target: 'all', data: { type: 'update_room', data: JSON.stringify(roomsData), id: 0 } },
    ];
  }

  private broadcastWinnersUpdate(): Array<{ target: string; data: WSMessage }> {
    const winners: WinnerInfo[] = this.playerManager.getWinners();
    return [
      { target: 'all', data: { type: 'update_winners', data: JSON.stringify(winners), id: 0 } },
    ];
  }

  private errorResponse(ws: WebSocket, text: string) {
    return [
      { target: 'self', data: { type: 'error', data: JSON.stringify({ errorText: text }), id: 0 } },
    ];
  }

  private errorResponseByIndex(index: string | number, text: string) {
    return [
      {
        target: String(index),
        data: { type: 'error', data: JSON.stringify({ errorText: text }), id: 0 },
      },
    ];
  }
}
