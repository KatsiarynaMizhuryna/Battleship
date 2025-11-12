import { WebSocket } from 'ws';
import type { Player, RegData, WinnerInfo } from '../types.js';

export class PlayerManager {
  private players = new Map<string, Player>();
  private connections = new Map<string, WebSocket>();
  private playerCounter = 0;

  register(data: RegData): { success: boolean; player?: Player; errorText?: string } {
    if (!data.name || !data.password) {
      return { success: false, errorText: 'Invalid registration data' };
    }

    const existingPlayer = Array.from(this.players.values()).find((p) => p.name === data.name);

    if (existingPlayer) {
      if (existingPlayer.password === data.password) {
        return { success: true, player: existingPlayer };
      }
      return { success: false, errorText: 'Invalid password' };
    }

    const newPlayer: Player = {
      id: ++this.playerCounter,
      name: data.name,
      password: data.password,
      index: this.playerCounter,
      wins: 0,
    };

    this.players.set(String(newPlayer.index), newPlayer);
    return { success: true, player: newPlayer };
  }

  setConnection(playerId: string, ws: WebSocket): void {
    this.connections.set(playerId, ws);
  }

  getPlayerByConnection(ws: WebSocket): Player | undefined {
    for (const [playerId, connection] of this.connections.entries()) {
      if (connection === ws) {
        return this.players.get(playerId);
      }
    }
    return undefined;
  }

  getPlayerByIndex(index: string): Player | undefined {
    return this.players.get(index);
  }

  getPlayer(index: string): Player | undefined {
    return this.players.get(index);
  }

  incrementWins(index: string): void {
    const player = this.players.get(index);
    if (player) {
      player.wins++;
    }
  }

  getWinners(): WinnerInfo[] {
    return Array.from(this.players.values())
      .map((p) => ({ name: p.name, wins: p.wins }))
      .sort((a, b) => b.wins - a.wins);
  }
}
