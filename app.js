const $ = selector => document.querySelector(selector);
const studentStyle = document.createElement('link');
studentStyle.rel = 'stylesheet'; studentStyle.href = 'student-view.css';
const studentStylesReady = new Promise(resolve => { studentStyle.onload = resolve; studentStyle.onerror = resolve; });
document.head.append(studentStyle);
const GAME_DURATION_MS = 90_000;
const state = { room: '', teacherKey: '', playerId: '', playerKey: '', name: '', level: 1, operation: 'add', createOperation: 'add', soloOperation: 'add', poll: null, timer: null, isTeacher: false, solo: false, timed: false, endsAt: null, mode: 'timed', soloLevels: [1, 2, 3], currentStage: 1, stageCorrect: 0, score: 0, correct: 0, attempts: 0, answerBusy: false };
const operationInfo = {
  add: {
    names: { 1: 'Kümne piires', 2: 'Kahekümne piires', 3: 'Kümnelised', 4: 'Saja piires' },
    heading: 'Vali arvupiirid',
    levels: [
      { id: 1, name: 'Kümne piires', shortName: 'Kümne piires', badge: '0–10' },
      { id: 2, name: 'Kahekümne piires', shortName: 'Kahekümne piires', badge: '0–20' },
      { id: 3, name: 'Kümnelised', shortName: 'Kümnelised', badge: '10, 20 …' },
      { id: 4, name: 'Saja piires', shortName: 'Saja piires', badge: '0–100' }
    ]
  },
  multiply: {
    names: { 1: 'Kuni 5-ga korrutamine', 2: 'Korrutustabel', 3: 'Korrutustabel + jagamine' },
    heading: 'Vali korrutamise raskus',
    levels: [
      { id: 1, name: 'Kuni 5-ga korrutamine', shortName: 'Kuni 5-ga', badge: '×1–5' },
      { id: 2, name: 'Korrutustabel', shortName: 'Korrutustabel', badge: '×1–10' },
      { id: 3, name: 'Korrutustabel + jagamine', shortName: 'Korrutustabel + jagamine', badge: '× ÷' }
    ]
  }
};
const levelName = (operation, level) => operationInfo[operation]?.names[level] || `Tase ${level}`;
function levelOptionsMarkup(operation, inputName, selectedLevels) {
  const info = operationInfo[operation];
  return `<legend class="visually-hidden">${info.heading}</legend>${info.levels.map(level => `<label class="level-choice" data-level="${level.id}" data-range="${level.badge}"><input type="checkbox" name="${inputName}" value="${level.id}"${selectedLevels.includes(level.id) ? ' checked' : ''}><span><b>${level.name}</b></span></label>`).join('')}`;
}

// These fields are temporary session details; ask the browser not to remember them.
$('#join-form').setAttribute('autocomplete', 'off');
$('#join-code').setAttribute('autocomplete', 'off');
$('#join-code').setAttribute('name', 'class-session-code');
$('#student-name').setAttribute('autocomplete', 'off');
$('#student-name').setAttribute('name', 'temporary-student-name');
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

// Add the solo option and a fixed 90-second option to a teacher-created lesson.
document.querySelector('.tabs').insertAdjacentHTML('beforeend', '<button class="tab" data-tab="solo" type="button"><span class="tab-icon" aria-hidden="true">★</span><span>Harjuta</span></button>');
$('#create-form .primary').insertAdjacentHTML('beforebegin', '<label class="timed-choice"><input id="class-timed" type="checkbox"><span><b>90 sekundi ajavõistlus</b></span></label>');
$('#join-form').insertAdjacentHTML('afterend', `<form id="solo-form" class="form-panel hidden" autocomplete="off"><h2>Mängi omal käel</h2><label for="solo-name">Sinu nimi või hüüdnimi</label><input id="solo-name" name="temporary-solo-name" maxlength="24" autocomplete="off" placeholder="Näiteks Mari" required><h3 class="operation-heading">Mida soovid harjutada?</h3><div class="operation-picker" aria-label="Harjutuse tehete liik"><button class="operation-choice selected" type="button" data-operation-scope="solo" data-operation="add"><span aria-hidden="true">＋ −</span><b>Liitmine ja lahutamine</b></button><button class="operation-choice" type="button" data-operation-scope="solo" data-operation="multiply"><span aria-hidden="true">× ÷</span><b>Korrutamine ja jagamine</b></button></div><div class="solo-mode-grid"><button class="solo-mode selected" type="button" data-mode="timed"><b>Ajavõistlus</b></button><button class="solo-mode" type="button" data-mode="practice"><b>Harjutamine</b></button></div><h3 class="practice-heading" id="solo-range-heading">Vali arvupiirid</h3><fieldset class="level-grid solo-practice-grid" id="solo-level-grid"></fieldset><button class="primary" type="submit">Alusta üksinda <span>→</span></button></form>`);

function renderOperationChoices(scope, operation, selectedLevels) {
  const info = operationInfo[operation];
  const grid = scope === 'create' ? $('#create-level-grid') : $('#solo-level-grid');
  const heading = scope === 'create' ? $('#create-range-heading') : $('#solo-range-heading');
  grid.innerHTML = levelOptionsMarkup(operation, scope === 'create' ? 'level' : 'solo-level', selectedLevels);
  grid.classList.toggle('three-levels', info.levels.length === 3);
  heading.textContent = info.heading;
  document.querySelectorAll(`.operation-choice[data-operation-scope="${scope}"]`).forEach(button => button.classList.toggle('selected', button.dataset.operation === operation));
}

renderOperationChoices('create', 'add', []);
renderOperationChoices('solo', 'add', []);

async function api(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { 'Content-Type': 'application/json', ...(options.headers || {}) } });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Päring ebaõnnestus.');
  return data;
}
function showView(id) { ['home-view', 'teacher-view', 'student-view'].forEach(view => $(`#${view}`).classList.toggle('hidden', view !== id)); }
function escapeHtml(text) { return String(text).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]); }

$('#home-view .tabs').insertAdjacentHTML('beforebegin', `<div class="resume-session hidden" id="resume-session"><span>Tund <strong id="resume-room-code"></strong> on endiselt avatud.</span><button type="button" class="secondary" id="resume-session-button">Jätka tundi →</button></div>`);

$('#resume-session-button').addEventListener('click', () => {
  $('#resume-session').classList.add('hidden');
  showView('teacher-view');
  startPolling();
});

$('#home-link').addEventListener('click', async event => {
  event.preventDefault();
  if (state.isTeacher && !$('#teacher-view').classList.contains('hidden')) {
    clearInterval(state.poll);
    $('#resume-room-code').textContent = state.room;
    $('#resume-session').classList.remove('hidden');
    showView('home-view');
    return;
  }
  if (!$('#student-view').classList.contains('hidden') && !state.finished) {
    if (!state.solo) {
      try {
        await api(`/api/rooms/${state.room}/finish`, {
          method: 'POST',
          body: JSON.stringify({ playerId: state.playerId, playerKey: state.playerKey })
        });
      } catch { /* Tund võidi samal ajal lõpetada. */ }
    }
    state.finished = true;
    clearInterval(state.timer);
    clearInterval(state.poll);
    document.body.classList.remove('is-playing');
    showView('home-view');
    return;
  }
  showView('home-view');
});

document.querySelectorAll('.tab').forEach(button => button.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach(tab => tab.classList.toggle('active', tab === button));
  $('#create-form').classList.toggle('hidden', button.dataset.tab !== 'create');
  $('#join-form').classList.toggle('hidden', button.dataset.tab !== 'join');
  $('#solo-form').classList.toggle('hidden', button.dataset.tab !== 'solo');
  $('#notice').textContent = '';
}));
document.querySelectorAll('.operation-choice').forEach(button => button.addEventListener('click', () => {
  const scope = button.dataset.operationScope;
  const operation = button.dataset.operation;
  const selectedLevels = [];
  if (scope === 'create') state.createOperation = operation;
  else state.soloOperation = operation;
  renderOperationChoices(scope, operation, selectedLevels);
}));

document.querySelectorAll('.solo-mode').forEach(button => button.addEventListener('click', () => {
  state.mode = button.dataset.mode;
  document.querySelectorAll('.solo-mode').forEach(option => option.classList.toggle('selected', option === button));
  const selectedLevels = [...document.querySelectorAll('[name="solo-level"]:checked')].map(input => Number(input.value));
  renderOperationChoices('solo', state.soloOperation, selectedLevels);
}));

$('#create-form').addEventListener('submit', async event => {
  event.preventDefault();
  try {
    const levels = [...document.querySelectorAll('[name="level"]:checked')].map(input => Number(input.value));
    const data = await api('/api/rooms', { method: 'POST', body: JSON.stringify({ levels, operation: state.createOperation, timed: $('#class-timed').checked }) });
    state.room = data.room.code; state.teacherKey = data.teacherKey; state.isTeacher = true; state.operation = data.room.operation;
    sessionStorage.setItem('teacher-session', JSON.stringify({ room: state.room, key: state.teacherKey }));
    $('#teacher-view .muted').textContent = data.room.timed
      ? 'Õpilased avavad selle rakenduse, valivad „Liitu tunniga” ja sisestavad koodi. Iga õpilase aeg algab esimese vastuse esitamisel.'
      : 'Õpilased avavad selle rakenduse, valivad „Liitu tunniga” ja sisestavad koodi.';
    $('#room-code').textContent = state.room; showView('teacher-view'); renderRoom(data.room); startPolling();
  } catch (error) { $('#notice').textContent = error.message; }
});

$('#join-code').addEventListener('input', event => { event.target.value = event.target.value.replace(/\D/g, '').slice(0, 6); });
$('#join-form').addEventListener('submit', async event => {
  event.preventDefault();
  try {
    const roomCode = $('#join-code').value.trim();
    const name = $('#student-name').value.trim();
    const data = await api(`/api/rooms/${roomCode}/join`, { method: 'POST', body: JSON.stringify({ name }) });
    Object.assign(state, { room: roomCode, playerId: data.playerId, playerKey: data.playerKey, name, isTeacher: false, solo: false, finished: false, operation: data.room.operation, timed: data.room.timed, endsAt: data.playerEndsAt, roomLevels: data.room.levels });
    await studentStylesReady;
    mountStudentView();
    document.body.classList.add('is-playing');
    $('#student-room-code').textContent = roomCode;
    $('#room-badge-label').textContent = 'TUNNI KOOD';
    $('#student-room-code').parentElement.classList.remove('hidden');
    $('#game-timer-wrap').classList.toggle('hidden', !state.timed);
    if (state.timed) prepareTimer();
    showView('student-view');
    renderRoom(data.room);
    await showQuestion();
    startPolling();
  } catch (error) {
    if (!$('#student-view').classList.contains('hidden')) {
      $('#feedback').textContent = `Küsimuse laadimine ebaõnnestus: ${error.message}`;
      $('#feedback').className = 'feedback wrong';
    } else $('#notice').textContent = error.message;
  }
});

$('#solo-form').addEventListener('submit', async event => {
  event.preventDefault();
  const name = $('#solo-name').value.trim();
  if (!name) return;
  const selectedSoloLevels = [...document.querySelectorAll('[name="solo-level"]:checked')].map(input => Number(input.value));
  if (selectedSoloLevels.length === 0) {
    $('#notice').textContent = 'Vali vähemalt üks arvupiir.';
    return;
  }
  $('#notice').textContent = '';
  Object.assign(state, { solo: true, finished: false, operation: state.soloOperation, isTeacher: false, timed: state.mode === 'timed', name, room: '', playerId: '', playerKey: '', score: 0, correct: 0, attempts: 0, stageCorrect: 0, currentStage: 1, endsAt: null });
  state.soloLevels = selectedSoloLevels;
  await studentStylesReady;
  mountStudentView();
  document.body.classList.add('is-playing');
  $('#student-room-code').textContent = 'ÜKSI';
  $('#room-badge-label').textContent = '';
  $('#student-room-code').parentElement.classList.add('hidden');
  $('#game-timer-wrap').classList.toggle('hidden', !state.timed);
  if (state.timed) prepareTimer();
  $('.class-score-card').classList.add('hidden');
  showView('student-view');
  renderSolo();
  showQuestion();
});

function mountStudentView() {
  // Keep the familiar single-player game layout; only the question source and score storage are shared.
  $('#student-view').innerHTML = `
    <div class="game-topline">
      <button class="text-button" id="finish-game" type="button">← Lõpeta harjutamine</button>
      <div class="room-badge"><span id="room-badge-label">TUNNI KOOD</span><strong id="student-room-code"></strong></div>
    </div>
    <div class="game-layout">
      <section class="question-area" aria-label="Arvutustehe">
        <div class="rabbit-progress" id="rabbit-progress" role="progressbar" aria-label="Edenemine õigete vastustega" aria-valuemin="0" aria-valuemax="10" aria-valuenow="0">
          <div class="rabbit-lane" aria-hidden="true">
            <span class="rabbit-track-line"></span><span class="rabbit-track-fill"></span>
            <span class="rabbit-runner" id="rabbit-runner"><svg class="rabbit-character" viewBox="0 0 52 48" focusable="false"><ellipse cx="18" cy="12" rx="6" ry="12" fill="#fff" stroke="#d7a98f" stroke-width="2" transform="rotate(-12 18 12)"/><ellipse cx="31" cy="11" rx="6" ry="12" fill="#fff" stroke="#d7a98f" stroke-width="2" transform="rotate(12 31 11)"/><ellipse cx="18" cy="12" rx="2.5" ry="7" fill="#f4b9b0" transform="rotate(-12 18 12)"/><ellipse cx="31" cy="11" rx="2.5" ry="7" fill="#f4b9b0" transform="rotate(12 31 11)"/><ellipse cx="17" cy="36" rx="10" ry="7" fill="#fff" stroke="#d7a98f" stroke-width="2"/><circle cx="28" cy="27" r="11" fill="#fff" stroke="#d7a98f" stroke-width="2"/><circle cx="24.5" cy="26" r="1.3" fill="#33483a"/><circle cx="31.5" cy="26" r="1.3" fill="#33483a"/><ellipse cx="28" cy="30" rx="2" ry="1.5" fill="#ee8f91"/><circle cx="20" cy="30" r="2" fill="#f5c5b8"/><circle cx="36" cy="30" r="2" fill="#f5c5b8"/><ellipse cx="13" cy="42" rx="5" ry="2.5" fill="#f4b9b0"/><ellipse cx="23" cy="42" rx="5" ry="2.5" fill="#f4b9b0"/></svg></span>
            <span class="rabbit-finish" aria-hidden="true">★</span>
          </div>
          <div class="rabbit-progress-caption"><span>START</span><strong id="rabbit-count">0 / 10 õiget</strong><span>EDASI!</span></div>
        </div>
        <div class="question-timer hidden" id="game-timer-wrap" role="timer" aria-label="Järelejäänud aeg">
          <svg class="timer-ring" viewBox="0 0 100 100" aria-hidden="true"><circle class="timer-ring-track" cx="50" cy="50" r="44"></circle><circle class="timer-ring-progress" id="timer-ring-progress" cx="50" cy="50" r="44"></circle></svg>
          <div class="timer-face"><span>AEGA</span><strong id="game-timer"></strong></div>
        </div>
        <div class="equation" id="equation" aria-live="assertive">— <span>=</span></div>
        <p class="feedback hidden" id="feedback" aria-live="polite"></p>
        <form id="answer-form" class="answer-form">
          <label class="visually-hidden" for="answer-input">Sinu vastus</label>
          <input id="answer-input" type="number" inputmode="none" autocomplete="off" placeholder="?" required>
          <button class="submit-button" type="submit" aria-label="Kontrolli vastust">=</button>
        </form>
        <div class="number-pad" id="number-pad" aria-label="Numbriklahvistik">
          <button type="button" data-digit="1">1</button><button type="button" data-digit="2">2</button><button type="button" data-digit="3">3</button>
          <button type="button" data-digit="4">4</button><button type="button" data-digit="5">5</button><button type="button" data-digit="6">6</button>
          <button type="button" data-digit="7">7</button><button type="button" data-digit="8">8</button><button type="button" data-digit="9">9</button>
          <button type="button" data-action="delete" aria-label="Kustuta viimane number">⌫</button><button type="button" data-digit="0">0</button><button type="button" data-action="submit" aria-label="Kontrolli vastust">=</button>
        </div>
      </section>
      <aside class="game-sidebar" aria-label="Tunni edenemine ja sinu tulemus">
        <section class="level-progress-card">
          <div class="level-progress-head"><div class="level-title-block"><strong id="stage-title">Valmistun…</strong><span class="level-progress-count" id="stage-count">Kümne piires</span></div><div class="score-highlight" aria-label="Sinu punktisumma"><span>PUNKTE</span><strong id="my-score">0</strong></div></div>
          <div class="level-road">
            <div class="level-step" data-tier="1" aria-label="Kümne piires, lähtekoht"><span aria-hidden="true"></span><small>Kümne piires</small></div><div class="level-connector"></div>
            <div class="level-step" data-tier="2" aria-label="Kahekümne piires, punktikordaja kaks"><span aria-hidden="true">×2</span><small>Kahekümne piires</small></div><div class="level-connector"></div>
            <div class="level-step" data-tier="3" aria-label="Kümnelised, punktikordaja kolm"><span aria-hidden="true">×3</span><small>Kümnelised</small></div><div class="level-connector"></div>
            <div class="level-step" data-tier="4" aria-label="Saja piires, punktikordaja neli"><span aria-hidden="true">×4</span><small>Saja piires</small></div>
          </div>
          <p class="stage-progress" id="stage-progress">Tunnis valitud arvupiirid</p>
        </section>
        <section class="score-panel" aria-label="Sinu tulemus">
          <div class="score-details"><div><span>ÕIGEID</span><strong id="my-correct">0</strong></div><div><span>TÄPSUS</span><strong id="accuracy-live">0%</strong></div><div><span>PROOVITUD</span><strong id="attempts">0</strong></div></div>
        </section>
        <section class="class-score-card"><span>KLASSI EDETABEL</span><ol class="student-board" id="student-board"></ol></section>
      </aside>
    </div>`;
  updateProgressLabels(state.operation);
  $('#finish-game').addEventListener('click', finishStudentGame);
  $('#answer-form').addEventListener('submit', submitAnswer);
  $('#number-pad').addEventListener('click', handleNumberPad);
  // Some in-app browsers ignore inputmode="none". On touch devices, use the built-in keypad only.
  if (window.matchMedia('(pointer: coarse)').matches) $('#answer-input').readOnly = true;
  $('.class-score-card').classList.toggle('hidden', state.solo);
}

function startPolling() {
  clearInterval(state.poll);
  state.poll = setInterval(async () => {
    try { renderRoom((await api(`/api/rooms/${state.room}`)).room); }
    catch (error) {
      clearInterval(state.poll);
      if (state.isTeacher) sessionStorage.removeItem('teacher-session');
      document.body.classList.remove('is-playing');
      alert(`${error.message} Tund pole enam avatud.`);
      showView('home-view');
    }
  }, 1600);
}

function renderRoom(room) {
  const sorted = [...room.players].sort((a, b) => b.score - a.score || b.correct - a.correct || a.name.localeCompare(b.name, 'et'));
  if (state.isTeacher) {
    state.latestRoom = room;
    $('#player-count').textContent = `${room.players.length} õpilast`;
    $('#empty-results').classList.toggle('hidden', room.players.length > 0);
    $('#export-results').disabled = room.players.length === 0;
    $('#results-body').innerHTML = sorted.map((player, index) => {
      const accuracy = player.attempts ? Math.round(player.correct / player.attempts * 100) : 0;
      const status = player.finished ? 'Lõpetas' : `${levelName(room.operation, player.currentLevel)} · ${player.correctInStage}/10`;
      return `<tr><td>${index + 1}.</td><td>${escapeHtml(player.name)}</td><td><b>${player.score}</b></td><td>${player.correct}</td><td>${player.attempts}</td><td><strong class="accuracy-value">${accuracy}%</strong></td><td>${status}</td></tr>`;
    }).join('');
    return;
  }
  state.operation = room.operation;
  updateProgressLabels(room.operation);
  const me = room.players.find(player => player.id === state.playerId);
  document.querySelectorAll('.level-step').forEach(step => {
    const level = Number(step.dataset.tier);
    step.classList.toggle('available', room.levels.includes(level));
    step.classList.toggle('current', me && level === me.currentLevel);
    step.classList.toggle('complete', me && room.levels.includes(level) && level < me.currentLevel);
  });
  if (me) {
    updateRabbitProgress(me.correct, me.currentLevel);
    setLevelThermometer(me.currentLevel, me.correctInStage / 10, operationInfo[room.operation].levels.length);
    $('#stage-title').textContent = levelName(room.operation, me.currentLevel);
    $('#stage-count').textContent = me.stageIndex < room.levels.length - 1 ? `${me.correctInStage} / 10` : 'AVATUD';
    $('#stage-progress').textContent = room.levels.indexOf(me.currentLevel) < room.levels.length - 1
      ? '10 õiget vastust järgmise raskuse avamiseks'
      : 'Kõik valitud harjutused on avatud';
    $('#my-score').textContent = me.score;
    $('#my-correct').textContent = me.correct;
    $('#attempts').textContent = me.attempts;
    $('#accuracy-live').textContent = me.attempts ? `${Math.round(me.correct / me.attempts * 100)}%` : '0%';
  }
  $('#student-board').innerHTML = sorted.slice(0, 10).map(player => `<li>${escapeHtml(player.name)}${player.id === state.playerId ? ' (sina)' : ''}<span>${player.score} p</span></li>`).join('');
}

function setLevelThermometer(level, progressWithinLevel = 0, totalLevels = 4) {
  const road = document.querySelector('.level-road');
  if (!road) return;
  const fraction = Math.max(0, Math.min(1, progressWithinLevel));
  const fill = Math.max(0, Math.min(100, ((level - 1 + fraction) / Math.max(1, totalLevels - 1)) * 100));
  road.style.setProperty('--level-fill', String(fill / 100));
}

function updateProgressLabels(operation) {
  const levels = operationInfo[operation].levels;
  document.querySelectorAll('.level-step').forEach(step => {
    const tier = Number(step.dataset.tier);
    const levelInfo = levels.find(item => item.id === tier);
    step.classList.toggle('hidden', !levelInfo);
    if (!levelInfo) return;
    step.querySelector('small').textContent = levelInfo.shortName;
    step.setAttribute('aria-label', `${levelInfo.name}${tier === 1 ? ', lähtekoht' : `, punktikordaja ${tier}`}`);
    step.querySelector('span').textContent = tier === 1 ? '' : `×${tier}`;
  });
  document.querySelectorAll('.level-connector').forEach((connector, index) => {
    connector.classList.toggle('hidden', index >= levels.length - 1);
  });
  document.querySelector('.level-road')?.setAttribute('aria-label', operation === 'add' ? 'Liitmise ja lahutamise edenemine' : 'Korrutamise ja jagamise edenemine');
}

function makeSoloQuestion(operation, level) {
  const randomInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  if (operation === 'multiply') {
    if (level === 3 && Math.random() < 0.5) {
      const divisor = randomInt(1, 10);
      const quotient = randomInt(1, 10);
      return { first: divisor * quotient, second: divisor, operator: '÷', answer: quotient };
    }
    const first = randomInt(1, level === 1 ? 5 : 10);
    const second = randomInt(1, 10);
    return { first, second, operator: '×', answer: first * second };
  }

  const step = level === 3 ? 10 : 1;
  const max = level === 1 ? 10 : level === 2 ? 20 : 100;
  let first = randomInt(0, max / step) * step;
  let second = randomInt(0, max / step) * step;
  if (Math.random() < 0.5) {
    if (first + second > max) second = randomInt(0, (max - first) / step) * step;
    return { first, second, operator: '+', answer: first + second };
  }
  if (second > first) [first, second] = [second, first];
  return { first, second, operator: '−', answer: first - second };
}

async function showQuestion(nextQuestionRequest = null) {
  const input = $('#answer-input');
  input.value = '';
  if (state.solo) {
    const availableSoloLevels = state.mode === 'practice' ? state.soloLevels : state.soloLevels.slice(0, state.currentStage);
    const level = availableSoloLevels[Math.floor(Math.random() * availableSoloLevels.length)];
    const question = makeSoloQuestion(state.operation, level);
    state.level = level; state.expectedAnswer = question.answer;
    $('#equation').innerHTML = `${question.first} ${question.operator} ${question.second} <span>=</span>`;
    $('#feedback').textContent = '';
    $('#feedback').className = 'feedback hidden';
    const activeSoloLevel = state.mode === 'practice' ? level : state.soloLevels[Math.min(state.currentStage - 1, state.soloLevels.length - 1)];
    $('#stage-title').textContent = levelName(state.operation, activeSoloLevel);
    $('#stage-count').textContent = state.mode === 'practice' ? 'HARJUTUS' : state.currentStage < state.soloLevels.length ? `${state.stageCorrect} / 10` : 'AVATUD';
    updateRabbitProgress(state.correct, activeSoloLevel);
    document.querySelectorAll('.level-step').forEach(stepEl => {
      const stepLevel = Number(stepEl.dataset.tier);
      stepEl.classList.toggle('available', state.mode === 'practice' ? state.soloLevels.includes(stepLevel) : state.soloLevels.slice(0, state.currentStage).includes(stepLevel));
      stepEl.classList.toggle('current', stepLevel === activeSoloLevel);
    });
    $('#stage-progress').textContent = state.mode === 'practice'
      ? 'Harjutad valitud tehteid omas tempos'
      : state.currentStage < state.soloLevels.length ? '10 õiget vastust järgmise raskuse avamiseks' : 'Kõik valitud harjutused on avatud';
    setLevelThermometer(activeSoloLevel, state.mode === 'practice' ? 0 : state.stageCorrect / 10, operationInfo[state.operation].levels.length);
    input.focus();
    return;
  }
  let data;
  if (nextQuestionRequest) {
    const result = await nextQuestionRequest;
    if (result.error) throw result.error;
    data = result.data;
  } else {
    data = await api(`/api/rooms/${state.room}/question`, { method: 'POST', body: JSON.stringify({ playerId: state.playerId, playerKey: state.playerKey }) });
  }
  const q = data.question;
  state.operation = q.operation || state.operation;
  updateProgressLabels(state.operation);
  state.level = q.scoreLevel || q.level;
  $('#equation').innerHTML = `${q.first} ${q.operator} ${q.second} <span>=</span>`;
  $('#feedback').textContent = '';
  $('#feedback').className = 'feedback hidden';
  $('#stage-title').textContent = levelName(state.operation, state.level);
  $('#stage-count').textContent = q.stageIndex < (state.roomLevels?.length || 1) - 1 ? `${q.correctInStage} / 10` : 'AVATUD';
  document.querySelectorAll('.level-step').forEach(step => step.classList.toggle('current', Number(step.dataset.tier) === state.level));
  input.focus();
}

function renderSolo() {
  $('#my-score').textContent = state.score;
  $('#my-correct').textContent = state.correct;
  $('#attempts').textContent = state.attempts;
  $('#accuracy-live').textContent = state.attempts ? `${Math.round(state.correct / state.attempts * 100)}%` : '0%';
}

function updateRabbitProgress(correctAnswers, level) {
  const progress = $('#rabbit-progress');
  if (!progress) return;
  const remainder = correctAnswers % 10;
  const step = correctAnswers > 0 && remainder === 0 ? 10 : remainder;
  const previousStep = progress.dataset.step;
  const previousLevel = progress.dataset.level;
  progress.style.setProperty('--rabbit-progress', `${step * 10}%`);
  progress.setAttribute('aria-valuenow', String(step));
  $('#rabbit-count').textContent = `${step} / 10 õiget`;
  if (previousStep !== undefined && previousStep !== String(step)) {
    const runner = $('#rabbit-runner');
    runner.classList.remove('hop');
    void runner.offsetWidth;
    runner.classList.add('hop');
  }
  if (previousLevel !== undefined && previousLevel !== String(level)) {
    progress.classList.remove('level-arrival');
    void progress.offsetWidth;
    progress.classList.add('level-arrival');
    window.setTimeout(() => progress.classList.remove('level-arrival'), 850);
  }
  progress.dataset.step = String(step);
  progress.dataset.level = String(level);
}

function startTimer() {
  clearInterval(state.timer);
  const timer = $('#game-timer');
  $('#game-timer-wrap').classList.remove('hidden');
  const update = () => {
    const left = Math.max(0, Math.ceil((state.endsAt - Date.now()) / 1000));
    timer.textContent = `${left} sek`;
    const timerWrap = $('#game-timer-wrap');
    const ringProgress = $('#timer-ring-progress');
    const fullRing = 276.46;
    ringProgress.style.strokeDashoffset = String(fullRing * (1 - left / 90));
    timerWrap.classList.toggle('urgent', left <= 10);
    if (left <= 0) { clearInterval(state.timer); finishStudentGame(); }
  };
  update(); state.timer = setInterval(update, 200);
}

function prepareTimer() {
  $('#game-timer').textContent = '90 sek';
  $('#timer-ring-progress').style.strokeDashoffset = '0';
  $('#game-timer-wrap').classList.remove('urgent');
}

async function submitAnswer(event) {
  event.preventDefault();
  const input = $('#answer-input');
  if (!input.value.trim() || state.answerBusy) return;
  state.answerBusy = true;
  if (state.timed && !state.endsAt) {
    state.endsAt = Date.now() + GAME_DURATION_MS;
    startTimer();
  }
  if (state.solo) {
    const right = Number(input.value) === state.expectedAnswer;
    state.attempts += 1;
    const points = state.mode === 'timed' ? state.soloLevels[Math.min(state.currentStage - 1, state.soloLevels.length - 1)] : state.level;
    if (right) {
      state.correct += 1; state.score += points;
      if (state.mode === 'timed' && state.currentStage < state.soloLevels.length) {
        state.stageCorrect += 1;
        if (state.stageCorrect >= 10) { state.currentStage += 1; state.stageCorrect = 0; }
      }
    }
    await flashAnswer(right);
    renderSolo();
    await showQuestion();
    state.answerBusy = false;
    return;
  }
  try {
    const data = await api(`/api/rooms/${state.room}/answer`, { method: 'POST', body: JSON.stringify({ playerId: state.playerId, playerKey: state.playerKey, answer: Number(input.value) }) });
    const nextQuestionRequest = api(`/api/rooms/${state.room}/question`, { method: 'POST', body: JSON.stringify({ playerId: state.playerId, playerKey: state.playerKey }) })
      .then(data => ({ data }), error => ({ error }));
    if (data.playerEndsAt) state.endsAt = data.playerEndsAt;
    await flashAnswer(data.right);
    renderRoom(data.room);
    await showQuestion(nextQuestionRequest);
  } catch (error) {
    $('#feedback').textContent = error.message;
    $('#feedback').className = 'feedback wrong';
  }
  state.answerBusy = false;
}

async function flashAnswer(correct) {
  const form = $('#answer-form');
  const input = $('#answer-input');
  input.readOnly = true; // Keeps keyboard focus while briefly preventing another answer.
  form.classList.remove('flash-correct', 'flash-wrong');
  void form.offsetWidth; // Restart the animation for each submitted answer.
  form.classList.add(correct ? 'flash-correct' : 'flash-wrong');
  await wait(250);
  form.classList.remove('flash-correct', 'flash-wrong');
  input.readOnly = window.matchMedia('(pointer: coarse)').matches;
}

function handleNumberPad(event) {
  const button = event.target.closest('button');
  if (!button || state.answerBusy) return;
  const input = $('#answer-input');
  if (button.dataset.digit !== undefined) input.value += button.dataset.digit;
  else if (button.dataset.action === 'delete') input.value = input.value.slice(0, -1);
  else if (button.dataset.action === 'submit') $('#answer-form').requestSubmit();
  input.focus();
}

async function finishStudentGame() {
  if (state.finished) return;
  state.finished = true;
  clearInterval(state.timer);
  if (state.solo) {
    document.body.classList.remove('is-playing');
    $('#student-view').innerHTML = `<section class="student-finished"><div class="result-mark">✓</div><p class="eyebrow">${state.timed ? 'AJAVÕISTLUS LÄBI' : 'HARJUTUS TEHTUD'}</p><h2>Tubli töö, ${escapeHtml(state.name)}!</h2><p>Proovisid ${state.attempts} tehet ja kogusid ${state.score} punkti.</p><div class="final-points"><span>SINU PUNKTIARV</span><strong>${state.score}</strong><small>punkti</small></div><div class="solo-result-stats">Õigeid vastuseid: <b>${state.correct}</b> · Täpsus: <b>${state.attempts ? Math.round(state.correct / state.attempts * 100) : 0}%</b></div><button class="primary" onclick="location.reload()">Tagasi algusesse</button></section>`;
    return;
  }
  try {
    const data = await api(`/api/rooms/${state.room}/finish`, { method: 'POST', body: JSON.stringify({ playerId: state.playerId, playerKey: state.playerKey }) });
    clearInterval(state.poll);
    const me = data.room.players.find(player => player.id === state.playerId);
    document.body.classList.remove('is-playing');
    $('#student-view').innerHTML = `<section class="student-finished"><div class="result-mark">✓</div><p class="eyebrow">HARJUTUS TEHTUD</p><h2>Tubli töö!</h2><p>Sinu tulemus on õpetaja vaates näha kuni tunni sulgemiseni.</p><div class="final-points"><span>SINU PUNKTIARV</span><strong>${me?.score || 0}</strong><small>punkti</small></div><button class="primary" onclick="location.reload()">Tagasi algusesse</button></section>`;
  } catch (error) { alert(error.message); }
}

$('#close-room').addEventListener('click', async () => {
  if (!confirm('Kas lõpetad tunni? Selle tunni nimed ja tulemused kustutatakse kohe.')) return;
  try {
    await api(`/api/rooms/${state.room}/close`, { method: 'POST', body: JSON.stringify({ teacherKey: state.teacherKey }) });
    clearInterval(state.poll); sessionStorage.removeItem('teacher-session'); $('#resume-session').classList.add('hidden'); state.isTeacher = false; state.room = ''; alert('Tund lõpetati ja tulemused kustutati.'); showView('home-view');
  } catch (error) { $('#notice').textContent = error.message; }
});

$('#export-results').addEventListener('click', () => {
  const room = state.latestRoom;
  if (!room?.players.length) return;
  const sorted = [...room.players].sort((a, b) => b.score - a.score || b.correct - a.correct || a.name.localeCompare(b.name, 'et'));
  const csvCell = value => {
    const text = String(value ?? '');
    const safeText = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
    return `"${safeText.replace(/"/g, '""')}"`;
  };
  const rows = [
    ['Õpilase nimi', 'Punkte', 'Õigeid vastuseid', 'Proovitud tehteid', 'Õigete vastuste %', 'Hinne'],
    ...sorted.map(player => [
      player.name,
      player.score,
      player.correct,
      player.attempts,
      `${player.attempts ? Math.round(player.correct / player.attempts * 100) : 0}%`,
      ''
    ])
  ];
  const csv = `\uFEFF${rows.map(row => row.map(csvCell).join(';')).join('\r\n')}`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const now = new Date();
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  link.href = url;
  link.download = `peastarvutamise-tulemused-${room.code}-${date}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
});

(async () => {
  try {
    const saved = JSON.parse(sessionStorage.getItem('teacher-session') || 'null');
    if (!saved) return;
    const data = await api(`/api/rooms/${saved.room}`);
    state.room = saved.room; state.teacherKey = saved.key; state.isTeacher = true;
    $('#room-code').textContent = state.room; showView('teacher-view'); renderRoom(data.room); startPolling();
  } catch { sessionStorage.removeItem('teacher-session'); }
})();
