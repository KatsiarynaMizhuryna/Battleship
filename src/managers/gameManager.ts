import type { Ship, Position, AttackStatus, GameRoom, GameSession } from '../types.js';

export class GameManager {
  private rooms = new Map<string, GameRoom>();
  private games = new Map<string, GameSession>();
  private roomCounter = 0;
  private gameCounter = 0;

  createRoom(): string {
    const roomId = String(++this.roomCounter);
    const room: GameRoom = {
      roomId,
      players: [],
      gameStarted: false,
    };
    this.rooms.set(roomId, room);
    return roomId;
  }

  addUserToRoom(
    roomId: string,
    player: { name: string; index: string | number },
  ): { success: boolean; gameId?: string } {
    const room = this.rooms.get(roomId);
    if (!room || room.gameStarted || room.players.length >= 2) {
      return { success: false };
    }

    room.players.push({ ...player, index: String(player.index) });

    if (room.players.length === 2) {
      const gameId = this.createGame(room.players);
      room.gameStarted = true;
      this.rooms.delete(roomId);
      return { success: true, gameId };
    }

    return { success: true };
  }

  private createGame(players: { name: string; index: string | number }[]): string {
    if (players.length < 2) throw new Error('Need 2 players to create game');

    const gameId = String(++this.gameCounter);

    const sortedPlayers = [...players].sort((a, b) => Number(a.index) - Number(b.index));

    const idPlayerMap = new Map<string, string>();
    idPlayerMap.set(String(sortedPlayers[0]!.index), '1');
    idPlayerMap.set(String(sortedPlayers[1]!.index), '2');

    const game: GameSession = {
      gameId,
      players: ['1', '2'],
      playerMap: idPlayerMap,
      ships: new Map(),
      board: new Map(),
      currentTurn: '1',
      shipsReceived: new Set(),
    };

    this.games.set(gameId, game);
    return gameId;
  }

  addShips(gameId: string, idPlayer: string, ships: Ship[]): boolean {
    const game = this.games.get(gameId);
    if (!game) return false;

    game.ships.set(idPlayer, ships);
    game.shipsReceived.add(idPlayer);
    game.board.set(idPlayer, new Set());

    return true;
  }

  isGameReady(gameId: string): boolean {
    const game = this.games.get(gameId);
    if (!game) return false;
    return game.shipsReceived.size === 2;
  }

  attack(
    gameId: string,
    idPlayer: string,
    x: number,
    y: number,
  ): { success: boolean; status?: AttackStatus; hitPositions?: Position[] } {
    const game = this.games.get(gameId);
    if (!game || game.currentTurn !== idPlayer) {
      return { success: false };
    }

    const opponent = game.players.find((p) => p !== idPlayer);
    if (!opponent) {
      return { success: false };
    }

    const opponentShips = game.ships.get(opponent) || [];
    const opponentBoard = game.board.get(opponent) || new Set();
    const posKey = `${x},${y}`;

    if (opponentBoard.has(posKey)) return { success: false };

    opponentBoard.add(posKey);

    let hitShip: Ship | undefined;
    for (const ship of opponentShips) {
      if (this.isHit(ship, x, y)) {
        hitShip = ship;
        break;
      }
    }

    if (!hitShip) {
      game.currentTurn = opponent;
      return { success: true, status: 'miss' };
    }

    const shipPositions = this.getShipPositions(hitShip);
    const allHit = shipPositions.every((pos) => opponentBoard.has(`${pos.x},${pos.y}`));

    if (allHit) {
      const surroundingPositions = this.getSurroundingPositions(shipPositions);
      return { success: true, status: 'killed', hitPositions: surroundingPositions };
    }

    return { success: true, status: 'shot' };
  }

  randomAttack(gameId: string, idPlayer: string): { success: boolean; position?: Position } {
    const game = this.games.get(gameId);
    if (!game || game.currentTurn !== idPlayer) return { success: false };

    const opponent = game.players.find((p) => p !== idPlayer);
    if (!opponent) return { success: false };

    const opponentBoard = game.board.get(opponent) || new Set();
    const availablePositions: Position[] = [];

    for (let x = 0; x < 10; x++) {
      for (let y = 0; y < 10; y++) {
        if (!opponentBoard.has(`${x},${y}`)) availablePositions.push({ x, y });
      }
    }

    if (availablePositions.length === 0) return { success: false };

    const randomIndex = Math.floor(Math.random() * availablePositions.length);
    const randomPos = availablePositions[randomIndex];

    if (!randomPos) return { success: false };

    return { success: true, position: randomPos };
  }

  checkWinner(gameId: string): string | null {
    const game = this.games.get(gameId);
    if (!game) return null;

    for (const idPlayer of game.players) {
      const ships = game.ships.get(idPlayer) || [];
      const board = game.board.get(idPlayer) || new Set();

      const allPositions = ships.flatMap((ship) => this.getShipPositions(ship));
      const allSunk = allPositions.every((pos) => board.has(`${pos.x},${pos.y}`));

      if (allSunk) {
        const winner = game.players.find((p) => p !== idPlayer);
        return winner != null ? String(winner) : null;
      }
    }

    return null;
  }

  getAvailableRooms(): GameRoom[] {
    return Array.from(this.rooms.values()).filter((r) => !r.gameStarted);
  }

  getGame(gameId: string): GameSession | undefined {
    return this.games.get(gameId);
  }

  removeGame(gameId: string): void {
    this.games.delete(gameId);
  }

  private isHit(ship: Ship, x: number, y: number) {
    return this.getShipPositions(ship).some((pos) => pos.x === x && pos.y === y);
  }

  private getShipPositions(ship: Ship): Position[] {
    const positions: Position[] = [];
    for (let i = 0; i < ship.length; i++) {
      positions.push(
        ship.direction
          ? { x: ship.position.x, y: ship.position.y + i }
          : { x: ship.position.x + i, y: ship.position.y },
      );
    }
    return positions;
  }

  private getSurroundingPositions(shipPositions: Position[]): Position[] {
    const surrounding = new Set<string>();

    for (const pos of shipPositions) {
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const x = pos.x + dx;
          const y = pos.y + dy;
          if (x >= 0 && x < 10 && y >= 0 && y < 10) {
            const key = `${x},${y}`;
            if (!shipPositions.some((sp) => sp.x === x && sp.y === y)) surrounding.add(key);
          }
        }
      }
    }

    return Array.from(surrounding).map((key) => {
      const [xStr, yStr] = key.split(',');
      return { x: Number(xStr), y: Number(yStr) };
    });
  }
}
