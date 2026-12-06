const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const PORT = Number(process.env.PORT) || 3000;
const ROOT = __dirname;
const MAX_AGE = 86400000;
const rooms = new Map();
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8'
};

function send(response, status, data) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*'
  });
  response.end(JSON.stringify(data));
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let text = '';
    request.on('data', chunk => {
      text += chunk;
      if (text.length > 20000) reject(Error('Liiga suur päring'));
    });
    request.on('end', () => {
      try { resolve(JSON.parse(text || '{}')); }
      catch { reject(Error('Vigane päring')); }
    });
    request.on('error', reject);
  });
}

function safeEqual(first, second) {
  if (typeof first !== 'string' || typeof second !== 'string') return false;
  const a = Buffer.from(first);
  const b = Buffer.from(second);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function roomView(room, includeWrongAnswers = false) {
  return {
    code: room.code,
    operation: room.operation,
    levels: room.levels,
    timed: room.timed,
    durationSeconds: room.durationSeconds,
    numberLine: room.numberLine,
    multiplicationTable: room.multiplicationTable,
    players: [...room.players.values()].map(player => ({
      id: player.id,
      name: player.name,
      score: player.score,
      correct: player.correct,
      attempts: player.attempts,
      finished: player.finished,
      currentLevel: room.levels[Math.min(player.stageIndex, room.levels.length - 1)],
      correctInStage: player.correctInStage,
      stageIndex: player.stageIndex,
      ...(includeWrongAnswers ? { wrongAnswers: player.wrongAnswers } : {})
    }))
  };
}

function findRoom(code) {
  const room = rooms.get(code);
  if (!room || Date.now() >= room.expiresAt) {
    if (room) rooms.delete(code);
    return null;
  }
  return room;
}

function makeQuestion(operation, level) {
  if (operation === 'multiply') {
    const shouldDivide = level === 3 && crypto.randomInt(2) === 1;
    if (shouldDivide) {
      const divisor = crypto.randomInt(1, 11);
      const quotient = crypto.randomInt(1, 11);
      return {
        first: divisor * quotient,
        second: divisor,
        operator: '÷',
        answer: quotient
      };
    }

    const first = crypto.randomInt(1, level === 1 ? 6 : 11);
    const second = crypto.randomInt(1, 11);
    return {
      first,
      second,
      operator: '×',
      answer: first * second
    };
  }

  const step = level === 3 ? 10 : 1;
  const max = level === 1 ? 10 : level === 2 ? 20 : 100;
  let first = crypto.randomInt(Math.floor(max / step) + 1) * step;
  let second = crypto.randomInt(Math.floor(max / step) + 1) * step;

  if (crypto.randomInt(2) === 0) {
    if (first + second > max) {
      second = crypto.randomInt(Math.floor((max - first) / step) + 1) * step;
    }
    return { first, second, operator: '+', answer: first + second };
  }

  if (second > first) [first, second] = [second, first];
  return { first, second, operator: '−', answer: first - second };
}

async function route(request, response, url) {
  if (request.method === 'OPTIONS') {
    response.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Teacher-Key'
    });
    return response.end();
  }

  try {
    if (url === '/api/rooms' && request.method === 'POST') {
      const body = await readBody(request);
      const operation = body.operation === 'multiply' ? 'multiply' : 'add';
      const maxLevel = operation === 'multiply' ? 3 : 4;
      const levels = [...new Set((Array.isArray(body.levels) ? body.levels : [])
        .map(Number)
        .filter(level => Number.isInteger(level) && level >= 1 && level <= maxLevel))].sort((a, b) => a - b);
      if (!levels.length) return send(response, 400, { error: 'Vali vähemalt üks harjutus.' });
      const requestedDuration = Number(body.durationSeconds);
      const durationSeconds = body.timed === true && Number.isInteger(requestedDuration)
        ? Math.max(60, Math.min(600, requestedDuration))
        : body.timed === true ? 300 : 0;

      let code;
      do { code = String(crypto.randomInt(100000, 1000000)); }
      while (rooms.has(code));

      const teacherKey = crypto.randomBytes(24).toString('hex');
      const room = {
        code,
        teacherKey,
        operation,
        levels,
        timed: body.timed === true,
        durationSeconds,
        numberLine: body.numberLine === true && operation === 'add' && levels.some(level => level <= 2),
        multiplicationTable: body.multiplicationTable === true && operation === 'multiply',
        expiresAt: Date.now() + MAX_AGE,
        players: new Map()
      };
      rooms.set(code, room);
      return send(response, 201, { room: roomView(room), teacherKey });
    }

    const match = url.match(/^\/api\/rooms\/([0-9]{6})(?:\/(join|question|answer|finish|close|results))?$/);
    if (!match) return send(response, 404, { error: 'Aadressi ei leitud.' });

    const [, code, action] = match;
    const room = findRoom(code);
    if (!room) return send(response, 404, { error: 'Tund on lõppenud või seda ei leitud.' });
    if (request.method === 'GET' && action === 'results') {
      if (!safeEqual(request.headers['x-teacher-key'], room.teacherKey)) {
        return send(response, 403, { error: 'Tulemuste vaatamiseks puudub õpetaja ligipääs.' });
      }
      return send(response, 200, { room: roomView(room, true), expiresAt: room.expiresAt });
    }
    if (request.method === 'GET' && !action) return send(response, 200, { room: roomView(room), expiresAt: room.expiresAt });
    if (request.method !== 'POST') return send(response, 405, { error: 'Meetod pole lubatud.' });

    const body = await readBody(request);
    if (action === 'join') {
      const name = String(body.name || '').trim().slice(0, 24);
      if (!name) return send(response, 400, { error: 'Kirjuta nimi või hüüdnimi.' });
      const id = crypto.randomBytes(12).toString('hex');
      const playerKey = crypto.randomBytes(24).toString('hex');
      const playerEndsAt = null;
      room.players.set(id, {
        id, playerKey, name, score: 0, correct: 0, attempts: 0,
        finished: false, question: null, lastPrompt: null, wrongAnswers: [],
        endsAt: playerEndsAt, stageIndex: 0, correctInStage: 0
      });
      return send(response, 201, { playerId: id, playerKey, playerEndsAt, room: roomView(room) });
    }

    if (action === 'close') {
      if (!safeEqual(body.teacherKey, room.teacherKey)) {
        return send(response, 403, { error: 'Ainult tunni looja saab tunni lõpetada.' });
      }
      rooms.delete(code);
      return send(response, 200, { ok: true });
    }

    const player = room.players.get(String(body.playerId || ''));
    if (!player || !safeEqual(body.playerKey, player.playerKey)) {
      return send(response, 403, { error: 'Mängija sessioon ei kehti.' });
    }

    if (action === 'question') {
      if (player.finished) return send(response, 409, { error: 'Sinu mäng on lõpetatud.' });
      if (player.endsAt && Date.now() >= player.endsAt) {
        player.finished = true;
        return send(response, 409, { error: 'Aeg sai otsa.' });
      }

      const unlockedLevels = room.levels.slice(0, player.stageIndex + 1);
      let prompt;
      do {
        const level = unlockedLevels[crypto.randomInt(unlockedLevels.length)];
        prompt = makeQuestion(room.operation, level);
        prompt.level = level;
      } while (`${prompt.level}:${prompt.first}${prompt.operator}${prompt.second}` === player.lastPrompt);

      player.lastPrompt = `${prompt.level}:${prompt.first}${prompt.operator}${prompt.second}`;
      const scoreLevel = room.levels[player.stageIndex];
      player.question = { level: prompt.level, scoreLevel, first: prompt.first, second: prompt.second, operator: prompt.operator, answer: prompt.answer };
      return send(response, 200, {
        question: {
          operation: room.operation,
          level: prompt.level,
          scoreLevel,
          stageIndex: player.stageIndex,
          correctInStage: player.correctInStage,
          first: prompt.first,
          second: prompt.second,
          operator: prompt.operator
        }
      });
    }

    if (action === 'finish') {
      player.finished = true;
      player.question = null;
      return send(response, 200, { room: roomView(room) });
    }

    if (action === 'answer') {
      const answer = Number(body.answer);
      if (player.finished) return send(response, 409, { error: 'Mäng on lõpetatud.' });
      if (player.endsAt && Date.now() >= player.endsAt) {
        player.finished = true;
        player.question = null;
        return send(response, 409, { error: 'Aeg sai otsa.' });
      }
      if (!Number.isInteger(answer) || !player.question) {
        return send(response, 400, { error: 'Vastus või küsimus puudub.' });
      }

      // Start each player's selected run only when they submit their first answer.
      if (room.timed && !player.endsAt) player.endsAt = Date.now() + room.durationSeconds * 1000;

      const right = answer === player.question.answer;
      player.attempts += 1;
      if (right) {
        player.correct += 1;
        player.score += 1;
        if (player.stageIndex < room.levels.length - 1) {
          player.correctInStage += 1;
          if (player.correctInStage >= 10) {
            player.stageIndex += 1;
            player.correctInStage = 0;
          }
        }
        player.question = null;
      } else {
        player.wrongAnswers.push({
          first: player.question.first,
          operator: player.question.operator,
          second: player.question.second,
          submittedAnswer: answer,
          correctAnswer: player.question.answer,
          attemptedAt: Date.now()
        });
      }
      return send(response, 200, { right, playerEndsAt: player.endsAt, room: roomView(room) });
    }

    return send(response, 404, { error: 'Toimingut ei leitud.' });
  } catch (error) {
    return send(response, 400, { error: error.message || 'Päring ebaõnnestus.' });
  }
}

http.createServer((request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`).pathname;
  if (url.startsWith('/api/')) return route(request, response, url);

  const name = url === '/' ? 'index.html' : decodeURIComponent(url.slice(1));
  const file = path.resolve(ROOT, name);
  if (!file.startsWith(ROOT + path.sep) && file !== path.join(ROOT, 'index.html')) {
    response.writeHead(403);
    return response.end('Forbidden');
  }

  fs.readFile(file, (error, data) => {
    if (error) {
      response.writeHead(404);
      return response.end('Faili ei leitud.');
    }
    response.writeHead(200, {
      'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    });
    response.end(data);
  });
}).listen(PORT, '0.0.0.0', () => console.log(`Ava http://localhost:${PORT}`));

setInterval(() => {
  for (const [code, room] of rooms) {
    if (Date.now() >= room.expiresAt) rooms.delete(code);
  }
}, 60000).unref();
