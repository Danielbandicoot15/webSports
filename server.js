import express from 'express';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Server } from 'socket.io';
import { randomInt } from 'node:crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: true, credentials: false },
  transports: ['websocket', 'polling'],
  pingInterval: 25000,
  pingTimeout: 20000
});

app.set('trust proxy', 1);
app.use(express.static(path.join(__dirname, 'public')));
app.use('/node_modules', express.static(path.join(__dirname, 'node_modules')));
app.get('/health', (_req, res) => res.json({ ok: true, service: 'WebSports', rooms: rooms.size }));

const PORT = Number(process.env.PORT || 3000);
const rooms = new Map();
const MAX_PLAYERS = 4;

function makeRoomCode() {
  // PIN numérico de seis cifras; como texto conserva los ceros iniciales.
  let code;
  do {
    code = String(randomInt(100000, 1000000));
  } while (rooms.has(code));
  return code;
}

function safeNumber(value, min, max, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
}

function safeVector(value, limit = 100) {
  return {
    x: safeNumber(value?.x, -limit, limit),
    y: safeNumber(value?.y, -limit, limit),
    z: safeNumber(value?.z, -limit, limit)
  };
}

function roomSummary(room) {
  return [...room.players.values()]
    .sort((a, b) => a.slot - b.slot)
    .map(({ playerId, slot, name }) => ({ playerId, slot, name, color: playerColor(slot) }));
}

function playerColor(slot) {
  return ({ 1: '#2699f5', 2: '#f05a62', 3: '#38b66b', 4: '#e8b92f' })[slot] || '#2699f5';
}

function publishPlayers(code) {
  const room = rooms.get(code);
  if (!room) return;
  io.to(room.hostSocketId).emit('room:players', roomSummary(room));
}

function removeRoom(code, reason = 'closed') {
  const room = rooms.get(code);
  if (!room) return;
  io.to(`room:${code}`).emit('room:closed', { reason });
  rooms.delete(code);
}

io.on('connection', (socket) => {
  socket.on('host:createRoom', async (payload = {}, acknowledge) => {
    // One room per host socket. Close any previous room first.
    if (socket.data.hostRoom && rooms.has(socket.data.hostRoom)) {
      removeRoom(socket.data.hostRoom, 'replaced');
    }

    const code = makeRoomCode();
    const room = {
      code,
      hostSocketId: socket.id,
      players: new Map(),
      createdAt: Date.now(),
      activeSport: 'menu'
    };
    rooms.set(code, room);
    socket.data.role = 'host';
    socket.data.hostRoom = code;
    await socket.join(`room:${code}`);

    const result = { ok: true, code };
    socket.emit('room:created', result);
    if (typeof acknowledge === 'function') acknowledge(result);
    publishPlayers(code);
  });

  socket.on('player:join', async (payload = {}) => {
    const code = String(payload.code || '').replace(/\D/g, '').slice(0, 6);
    const room = rooms.get(code);
    if (!room) {
      socket.emit('player:joinError', { message: 'No existe una sala con ese PIN. Comprueba las seis cifras.' });
      return;
    }

    // Avoid duplicate membership if the client retries after a slow connection.
    for (const [playerId, player] of room.players.entries()) {
      if (player.socketId === socket.id) {
        socket.emit('player:joined', { code, playerId, slot: player.slot, color: playerColor(player.slot), name: player.name });
        return;
      }
    }

    const occupied = new Set([...room.players.values()].map((player) => player.slot));
    const slot = Array.from({ length: MAX_PLAYERS }, (_value, index) => index + 1).find((candidate) => !occupied.has(candidate));
    if (!slot) {
      socket.emit('player:joinError', { message: 'La sala ya tiene cuatro mandos conectados.' });
      return;
    }

    const playerId = `p-${socket.id}`;
    const name = String(payload.name || `Jugador ${slot}`).trim().slice(0, 18) || `Jugador ${slot}`;
    room.players.set(playerId, { playerId, socketId: socket.id, slot, name, joinedAt: Date.now() });
    socket.data.role = 'player';
    socket.data.roomCode = code;
    socket.data.playerId = playerId;
    await socket.join(`room:${code}`);

    socket.emit('player:joined', { code, playerId, slot, color: playerColor(slot), name });
    publishPlayers(code);
    io.to(room.hostSocketId).emit('player:connected', { playerId, slot, name });
  });

  socket.on('controller:input', (payload = {}) => {
    const code = socket.data.roomCode;
    const playerId = socket.data.playerId;
    const room = code && rooms.get(code);
    const player = room?.players.get(playerId);
    if (!room || !player || player.socketId !== socket.id) return;

    const input = {
      orientation: {
        alpha: safeNumber(payload.orientation?.alpha, -360, 360),
        beta: safeNumber(payload.orientation?.beta, -180, 180),
        gamma: safeNumber(payload.orientation?.gamma, -180, 180)
      },
      tilt: {
        x: safeNumber(payload.tilt?.x, -90, 90),
        y: safeNumber(payload.tilt?.y, -90, 90)
      },
      acceleration: safeVector(payload.acceleration, 60),
      accelerationMagnitude: safeNumber(payload.accelerationMagnitude, 0, 100),
      accelerationSource: ['direct', 'derived', 'unavailable'].includes(payload.accelerationSource)
        ? payload.accelerationSource : 'unavailable',
      pointer: {
        x: safeNumber(payload.pointer?.x, 0, 1, 0.5),
        y: safeNumber(payload.pointer?.y, 0, 1, 0.5)
      },
      buttons: {
        a: Boolean(payload.buttons?.a),
        b: Boolean(payload.buttons?.b),
        up: Boolean(payload.buttons?.up),
        down: Boolean(payload.buttons?.down),
        left: Boolean(payload.buttons?.left),
        right: Boolean(payload.buttons?.right),
        home: Boolean(payload.buttons?.home)
      },
      battery: payload.battery == null ? null : safeNumber(payload.battery, 0, 100),
      sentAt: Date.now()
    };

    io.to(room.hostSocketId).emit('player:input', { playerId, slot: player.slot, name: player.name, input });
  });

  socket.on('host:vibrate', (payload = {}) => {
    const code = socket.data.hostRoom;
    const room = code && rooms.get(code);
    if (!room || room.hostSocketId !== socket.id) return;
    const player = room.players.get(String(payload.playerId || ''));
    if (!player) return;
    const duration = Math.round(safeNumber(payload.duration, 0, 500, 35));
    io.to(player.socketId).emit('controller:vibrate', { duration });
  });

  socket.on('host:setSport', (payload = {}) => {
    const code = socket.data.hostRoom;
    const room = code && rooms.get(code);
    if (!room || room.hostSocketId !== socket.id) return;
    room.activeSport = String(payload.sport || 'menu').slice(0, 32);
    io.to(`room:${code}`).emit('room:sport', { sport: room.activeSport });
  });

  socket.on('host:closeRoom', () => {
    const code = socket.data.hostRoom;
    const room = code && rooms.get(code);
    if (room?.hostSocketId === socket.id) removeRoom(code, 'host-closed');
  });

  socket.on('disconnect', () => {
    if (socket.data.role === 'player') {
      const { roomCode, playerId } = socket.data;
      const room = roomCode && rooms.get(roomCode);
      if (room?.players.delete(playerId)) {
        publishPlayers(roomCode);
        io.to(room.hostSocketId).emit('player:disconnected', { playerId });
      }
    }

    if (socket.data.role === 'host' && socket.data.hostRoom) {
      removeRoom(socket.data.hostRoom, 'host-disconnected');
    }
  });
});

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🎮 WebSports listo en http://localhost:${PORT}`);
  console.log('Abre esa dirección en el PC y escribe el PIN en el móvil.\n');
});
