
import express from "express";
import http from "http";
import { Server } from "socket.io";
import helmet from "helmet";
import compression from "compression";
import cors from "cors";

const app = express();
app.use(helmet({
  contentSecurityPolicy: false
}));
app.use(compression());
app.use(cors());
app.use(express.static("public"));

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*"
  }
});

// ---- Game Logic ----
const MAX_PLAYERS = 6;
const MIN_PLAYERS = 1;
const CATEGORIES = [
  "ones","twos","threes","fours","fives","sixes",
  "three_kind","four_kind","full_house","small_straight","large_straight","yahtzee","chance"
];

function emptyScorecard() {
  const s = {};
  for (const c of CATEGORIES) s[c] = null;
  return s;
}

function rollDice(held, prev) {
  const dice = prev ? prev.slice() : [0,0,0,0,0];
  for (let i = 0; i < 5; i++) {
    if (!held[i]) dice[i] = Math.floor(Math.random()*6)+1;
  }
  return dice;
}

function counts(dice) {
  const c = [0,0,0,0,0,0,0];
  for (const d of dice) c[d]++;
  return c;
}

function isStraight(vals) {
  const uniq = [...new Set(vals)].sort((a,b)=>a-b);
  const str = uniq.join("");
  // check small straight (4 in a row) or large straight (5 in a row)
  const has1234 = str.includes("1234");
  const has2345 = str.includes("2345");
  const has3456 = str.includes("3456");
  const small = has1234 || has2345 || has3456;
  const large = (str === "12345") || (str === "23456");
  return {small, large};
}

function scoreCategory(dice, cat) {
  const c = counts(dice);
  const sum = dice.reduce((a,b)=>a+b,0);
  switch(cat) {
    case "ones": return c[1]*1;
    case "twos": return c[2]*2;
    case "threes": return c[3]*3;
    case "fours": return c[4]*4;
    case "fives": return c[5]*5;
    case "sixes": return c[6]*6;
    case "three_kind": return c.some(v=>v>=3)? sum : 0;
    case "four_kind": return c.some(v=>v>=4)? sum : 0;
    case "full_house": return (c.some(v=>v===3) && c.some(v=>v===2)) ? 25 : 0;
    case "small_straight": return isStraight(dice).small ? 30 : 0;
    case "large_straight": return isStraight(dice).large ? 40 : 0;
    case "yahtzee": return c.some(v=>v===5) ? 50 : 0;
    case "chance": return sum;
    default: return 0;
  }
}

function computeTotals(scorecard) {
  const upper = (scorecard.ones??0)+(scorecard.twos??0)+(scorecard.threes??0)+
                (scorecard.fours??0)+(scorecard.fives??0)+(scorecard.sixes??0);
  const upperBonus = upper >= 63 ? 35 : 0;
  const lower = (scorecard.three_kind??0)+(scorecard.four_kind??0)+(scorecard.full_house??0)+
                (scorecard.small_straight??0)+(scorecard.large_straight??0)+(scorecard.yahtzee??0)+(scorecard.chance??0);
  const total = upper + upperBonus + lower;
  return {upper, upperBonus, lower, total};
}

function newGameState() {
  return {
    players: [], // {id, name, scorecard, ready}
    hostId: null,
    started: false,
    turnIndex: 0,
    rollsLeft: 3,
    dice: [1,1,1,1,1],
    held: [false,false,false,false,false],
    lastActionAt: Date.now()
  };
}

const rooms = new Map(); // roomCode -> state

function getOrCreateRoom(code) {
  if (!rooms.has(code)) rooms.set(code, newGameState());
  return rooms.get(code);
}

function broadcastRoom(code) {
  const state = rooms.get(code);
  if (!state) return;
  const payload = {
    players: state.players.map(p => ({
      id: p.id, name: p.name, scorecard: p.scorecard, totals: computeTotals(p.scorecard)
    })),
    hostId: state.hostId,
    started: state.started,
    turnIndex: state.turnIndex,
    rollsLeft: state.rollsLeft,
    dice: state.dice,
    held: state.held
  };
  io.to(code).emit("room_state", payload);
}

io.on("connection", (socket) => {
  let roomCode = null;

  socket.on("join_room", ({code, name}) => {
    code = (code||"").toUpperCase().slice(0,6);
    if (!/^[A-Z0-9]{4,6}$/.test(code)) {
      socket.emit("error_msg", "Codul camerei este invalid (folosește 4-6 litere/cifre).");
      return;
    }
    roomCode = code;
    socket.join(code);
    const room = getOrCreateRoom(code);
    if (room.players.length >= MAX_PLAYERS) {
      socket.emit("error_msg", "Camera este plină.");
      socket.leave(code);
      return;
    }
    room.players.push({ id: socket.id, name: (name||"Jucător"), scorecard: emptyScorecard(), ready: false });
    if (!room.hostId) room.hostId = socket.id;
    broadcastRoom(code);
  });

  socket.on("set_ready", (ready) => {
    if (!roomCode) return;
    const room = rooms.get(roomCode);
    if (!room) return;
    const p = room.players.find(p=>p.id===socket.id);
    if (p) p.ready = !!ready;
    broadcastRoom(roomCode);
  });

  socket.on("start_game", () => {
    if (!roomCode) return;
    const room = rooms.get(roomCode);
    if (!room || room.hostId !== socket.id) return;
    if (room.players.length < MIN_PLAYERS) return;
    // reset game
    room.started = true;
    room.turnIndex = 0;
    room.rollsLeft = 3;
    room.dice = [1,1,1,1,1];
    room.held = [false,false,false,false,false];
    // clear scorecards
    for (const p of room.players) p.scorecard = emptyScorecard();
    broadcastRoom(roomCode);
  });

  socket.on("roll", () => {
    if (!roomCode) return;
    const room = rooms.get(roomCode);
    if (!room || !room.started) return;
    if (room.players[room.turnIndex]?.id !== socket.id) return;
    if (room.rollsLeft <= 0) return;
    room.dice = rollDice(room.held, room.dice);
    room.rollsLeft -= 1;
    broadcastRoom(roomCode);
  });

  socket.on("toggle_hold", (idx) => {
    if (!roomCode) return;
    const room = rooms.get(roomCode);
    if (!room || !room.started) return;
    if (room.players[room.turnIndex]?.id !== socket.id) return;
    if (idx < 0 || idx > 4) return;
    room.held[idx] = !room.held[idx];
    broadcastRoom(roomCode);
  });

  socket.on("score", (cat) => {
    if (!roomCode) return;
    const room = rooms.get(roomCode);
    if (!room || !room.started) return;
    if (room.players[room.turnIndex]?.id !== socket.id) return;
    if (!CATEGORIES.includes(cat)) return;
    const player = room.players[room.turnIndex];
    if (player.scorecard[cat] !== null) return; // already filled
    // score current dice
    player.scorecard[cat] = scoreCategory(room.dice, cat);
    // turn passes
    room.turnIndex = (room.turnIndex + 1) % room.players.length;
    // reset for next player
    room.rollsLeft = 3;
    room.dice = [1,1,1,1,1];
    room.held = [false,false,false,false,false];
    broadcastRoom(roomCode);
  });

  socket.on("kick", (playerId) => {
    if (!roomCode) return;
    const room = rooms.get(roomCode);
    if (!room || room.hostId !== socket.id) return;
    room.players = room.players.filter(p=>p.id!==playerId);
    if (room.players.length === 0) {
      rooms.delete(roomCode);
    } else {
      if (!room.players.find(p=>p.id===room.hostId)) {
        room.hostId = room.players[0]?.id || null;
      }
      if (room.turnIndex >= room.players.length) room.turnIndex = 0;
    }
    io.to(playerId).socketsLeave(roomCode);
    broadcastRoom(roomCode);
  });

  socket.on("disconnect", () => {
    if (!roomCode) return;
    const room = rooms.get(roomCode);
    if (!room) return;
    const idx = room.players.findIndex(p=>p.id===socket.id);
    if (idx !== -1) {
      room.players.splice(idx,1);
      if (room.players.length === 0) {
        rooms.delete(roomCode);
      } else {
        if (room.hostId === socket.id) room.hostId = room.players[0]?.id || null;
        if (room.turnIndex >= room.players.length) room.turnIndex = 0;
      }
      broadcastRoom(roomCode);
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Yahtzee realtime running on http://localhost:${PORT}`);
});
