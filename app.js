const $ = selector => document.querySelector(selector);
const studentStyle = document.createElement('link');
studentStyle.rel = 'stylesheet'; studentStyle.href = 'student-view.css';
const studentStylesReady = new Promise(resolve => { studentStyle.onload = resolve; studentStyle.onerror = resolve; });
document.head.append(studentStyle);
const GAME_DURATION_MS = 90_000;
const state = { room: '', teacherKey: '', playerId: '', playerKey: '', name: '', level: 1, operation: 'add', createOperation: 'add', soloOperation: 'add', poll: null, timer: null, isTeacher: false, solo: false, timed: false, durationSeconds: GAME_DURATION_MS / 1000, numberLine: false, multiplicationTable: false, endsAt: null, mode: 'timed', soloLevels: [1, 2, 3], currentStage: 1, stageCorrect: 0, rabbitStep: 0, score: 0, correct: 0, attempts: 0, answerBusy: false, teacherRowsMarkup: null };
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

// Add the solo option and an optional teacher-selected time limit.
document.querySelector('.tabs').insertAdjacentHTML('beforeend', '<button class="tab" data-tab="solo" type="button"><span class="tab-icon" aria-hidden="true">★</span><span>Harjuta</span></button>');
$('#create-form .primary').insertAdjacentHTML('beforebegin', `<div class="timed-choice"><label class="timed-toggle" for="class-timed"><input id="class-timed" type="checkbox"><span><b>Ajapiirang</b><small>Õpilaste aeg algab esimese vastuse esitamisel.</small></span></label><label class="duration-picker" for="class-duration"><span>Kestus</span><select id="class-duration" disabled>${Array.from({ length: 10 }, (_, index) => `<option value="${(index + 1) * 60}"${index === 4 ? ' selected' : ''}>${index + 1} ${index === 0 ? 'minut' : 'minutit'}</option>`).join('')}</select></label></div>`);
$('#create-form .primary').insertAdjacentHTML('beforebegin', '<label class="number-line-choice hidden" id="number-line-option" for="class-number-line"><input id="class-number-line" type="checkbox"><span><b>Arvurida 0–20</b><small>Näita arvurida õpilase mänguvaates.</small></span></label>');
$('#create-form .primary').insertAdjacentHTML('beforebegin', '<label class="number-line-choice hidden" id="multiplication-table-option" for="class-multiplication-table"><input id="class-multiplication-table" type="checkbox"><span><b>Korrutustabel</b><small>Näita tabelit õpilase mänguvaates.</small></span></label>');
$('#join-form').insertAdjacentHTML('afterend', `<form id="solo-form" class="form-panel hidden" autocomplete="off"><h2>Mängi omal käel</h2><label for="solo-name">Sinu nimi või hüüdnimi</label><input id="solo-name" name="temporary-solo-name" maxlength="24" autocomplete="off" placeholder="Näiteks Mari" required><h3 class="operation-heading">Mida soovid harjutada?</h3><div class="operation-picker" aria-label="Harjutuse tehete liik"><button class="operation-choice selected" type="button" data-operation-scope="solo" data-operation="add"><span aria-hidden="true">＋ −</span><b>Liitmine ja lahutamine</b></button><button class="operation-choice" type="button" data-operation-scope="solo" data-operation="multiply"><span aria-hidden="true">× ÷</span><b>Korrutamine ja jagamine</b></button></div><div class="solo-mode-grid"><button class="solo-mode selected" type="button" data-mode="timed"><b>Ajavõistlus</b></button><button class="solo-mode" type="button" data-mode="practice"><b>Harjutamine</b></button></div><label class="duration-picker solo-duration-picker" id="solo-duration-picker" for="solo-duration"><span>Kestus</span><select id="solo-duration">${Array.from({ length: 10 }, (_, index) => `<option value="${(index + 1) * 60}"${index === 4 ? ' selected' : ''}>${index + 1} ${index === 0 ? 'minut' : 'minutit'}</option>`).join('')}</select></label><h3 class="practice-heading" id="solo-range-heading">Vali arvupiirid</h3><fieldset class="level-grid solo-practice-grid" id="solo-level-grid"></fieldset><label class="number-line-choice hidden" id="solo-number-line-option" for="solo-number-line"><input id="solo-number-line" type="checkbox"><span><b>Arvurida 0–20</b><small>Näita arvurida harjutamise ajal.</small></span></label><label class="number-line-choice hidden" id="solo-multiplication-table-option" for="solo-multiplication-table"><input id="solo-multiplication-table" type="checkbox"><span><b>Korrutustabel</b><small>Näita tabelit harjutamise ajal.</small></span></label><button class="primary" type="submit">Alusta üksinda <span>→</span></button></form>`);

function renderOperationChoices(scope, operation, selectedLevels) {
  const info = operationInfo[operation];
  const grid = scope === 'create' ? $('#create-level-grid') : $('#solo-level-grid');
  const heading = scope === 'create' ? $('#create-range-heading') : $('#solo-range-heading');
  grid.innerHTML = levelOptionsMarkup(operation, scope === 'create' ? 'level' : 'solo-level', selectedLevels);
  grid.classList.toggle('three-levels', info.levels.length === 3);
  heading.textContent = info.heading;
  document.querySelectorAll(`.operation-choice[data-operation-scope="${scope}"]`).forEach(button => button.classList.toggle('selected', button.dataset.operation === operation));
  if (scope === 'create') {
    updateNumberLineAvailability();
    updateMultiplicationTableAvailability();
  } else {
    updateSoloNumberLineAvailability();
    const tableOption = $('#solo-multiplication-table-option');
    tableOption.classList.toggle('hidden', operation !== 'multiply');
    if (operation !== 'multiply') $('#solo-multiplication-table').checked = false;
  }
}

function updateNumberLineAvailability() {
  const canShowNumberLine = state.createOperation === 'add'
    && [...document.querySelectorAll('[name="level"]:checked')].some(input => Number(input.value) <= 2);
  $('#number-line-option').classList.toggle('hidden', !canShowNumberLine);
  if (!canShowNumberLine) $('#class-number-line').checked = false;
}

$('#create-level-grid').addEventListener('change', updateNumberLineAvailability);

$('#solo-level-grid').addEventListener('change', updateSoloNumberLineAvailability);

function updateSoloNumberLineAvailability() {
  const canShowNumberLine = state.soloOperation === 'add'
    && [...document.querySelectorAll('[name="solo-level"]:checked')].some(input => Number(input.value) <= 2);
  $('#solo-number-line-option').classList.toggle('hidden', !canShowNumberLine);
  if (!canShowNumberLine) $('#solo-number-line').checked = false;
}

function updateMultiplicationTableAvailability() {
  const enabled = state.createOperation === 'multiply';
  $('#multiplication-table-option').classList.toggle('hidden', !enabled);
  if (!enabled) $('#class-multiplication-table').checked = false;
}

$('#class-timed').addEventListener('change', () => {
  $('#class-duration').disabled = !$('#class-timed').checked;
});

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
  $('#solo-duration-picker').classList.toggle('hidden', state.mode !== 'timed');
  const selectedLevels = [...document.querySelectorAll('[name="solo-level"]:checked')].map(input => Number(input.value));
  renderOperationChoices('solo', state.soloOperation, selectedLevels);
}));

$('#create-form').addEventListener('submit', async event => {
  event.preventDefault();
  try {
    const levels = [...document.querySelectorAll('[name="level"]:checked')].map(input => Number(input.value));
    const timed = $('#class-timed').checked;
    const durationSeconds = timed ? Number($('#class-duration').value) : 0;
    const data = await api('/api/rooms', { method: 'POST', body: JSON.stringify({ levels, operation: state.createOperation, timed, durationSeconds, numberLine: $('#class-number-line').checked, multiplicationTable: $('#class-multiplication-table').checked }) });
    state.room = data.room.code; state.teacherKey = data.teacherKey; state.isTeacher = true; state.operation = data.room.operation;
    state.teacherRowsMarkup = null;
    sessionStorage.setItem('teacher-session', JSON.stringify({ room: state.room, key: state.teacherKey }));
    $('#teacher-view .muted').textContent = data.room.timed
      ? `Õpilased avavad selle rakenduse, valivad „Liitu tunniga” ja sisestavad koodi. Ajapiirang on ${data.room.durationSeconds / 60} minutit ning iga õpilase aeg algab esimese vastuse esitamisel.`
      : 'Õpilased avavad selle rakenduse, valivad „Liitu tunniga” ja sisestavad koodi.';
    $('#room-code').textContent = state.room; showView('teacher-view'); renderRoom(data.room); startPolling();
  } catch (error) { $('#notice').textContent = error.message; }
});

$('#join-code').addEventListener('input', event => { event.target.value = event.target.value.replace(/\D/g, '').slice(0, 6); });
$('#join-code').addEventListener('focus', event => { event.target.placeholder = ''; });
$('#join-form').addEventListener('submit', async event => {
  event.preventDefault();
  try {
    const roomCode = $('#join-code').value.trim();
    const name = $('#student-name').value.trim();
    const data = await api(`/api/rooms/${roomCode}/join`, { method: 'POST', body: JSON.stringify({ name }) });
    Object.assign(state, { room: roomCode, playerId: data.playerId, playerKey: data.playerKey, name, isTeacher: false, solo: false, finished: false, operation: data.room.operation, timed: data.room.timed, durationSeconds: data.room.durationSeconds || 90, numberLine: data.room.numberLine === true, multiplicationTable: data.room.multiplicationTable === true, endsAt: data.playerEndsAt, roomLevels: data.room.levels, roomStageIndex: 0, rabbitStep: 0 });
    await studentStylesReady;
    mountStudentView();
    document.body.classList.add('is-playing');
    $('#student-room-code').textContent = roomCode;
    $('#room-badge-label').textContent = 'TUNNI KOOD';
    $('#student-room-code').parentElement.classList.remove('hidden');
    $('#game-timer-wrap').classList.toggle('hidden', !state.timed);
    updateMultiplicationTableVisibility();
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
  Object.assign(state, { solo: true, finished: false, operation: state.soloOperation, isTeacher: false, timed: state.mode === 'timed', durationSeconds: state.mode === 'timed' ? Number($('#solo-duration').value) : GAME_DURATION_MS / 1000, name, room: '', playerId: '', playerKey: '', score: 0, correct: 0, attempts: 0, stageCorrect: 0, currentStage: 1, rabbitStep: 0, numberLine: state.soloOperation === 'add' && $('#solo-number-line').checked, multiplicationTable: state.soloOperation === 'multiply' && $('#solo-multiplication-table').checked, endsAt: null });
  state.soloLevels = selectedSoloLevels;
  await studentStylesReady;
  mountStudentView();
  document.body.classList.add('is-playing');
  $('#student-room-code').textContent = 'ÜKSI';
  $('#room-badge-label').textContent = '';
  $('#student-room-code').parentElement.classList.add('hidden');
  $('#game-timer-wrap').classList.toggle('hidden', !state.timed);
  updateMultiplicationTableVisibility();
  if (state.timed) prepareTimer();
  showView('student-view');
  renderSolo();
  showQuestion();
});

function mountStudentView() {
  // Keep the familiar single-player game layout; only the question source and score storage are shared.
  $('#student-view').innerHTML = `
    <div class="game-topline">
      <button class="text-button" id="finish-game" type="button">← Lõpeta harjutamine</button>
      <div class="number-line hidden" id="number-line" role="img" aria-label="Arvurida nullist kahekümneni"><div class="number-line-track" id="number-line-track"></div></div>
      <div class="room-badge"><span id="room-badge-label">TUNNI KOOD</span><strong id="student-room-code"></strong></div>
    </div>
    <div class="game-layout">
      <section class="question-area" aria-label="Arvutustehe">
        <div class="rabbit-progress" id="rabbit-progress" role="progressbar" aria-label="Edenemine õigete vastustega" aria-valuemin="0" aria-valuemax="10" aria-valuenow="0">
          <div class="rabbit-lane" aria-hidden="true">
            <span class="rabbit-start" aria-hidden="true"><svg viewBox="0 0 42 32"><ellipse cx="20" cy="26" rx="19" ry="5" fill="#78a56e"/><circle cx="11" cy="18" r="9" fill="#9cc68d"/><circle cx="23" cy="13" r="12" fill="#8ab87b"/><circle cx="33" cy="20" r="8" fill="#6fa164"/><circle cx="17" cy="10" r="2" fill="#fff2bd"/></svg></span><span class="rabbit-track-line"></span><span class="rabbit-track-fill"></span>
            <span class="rabbit-runner" id="rabbit-runner"><svg class="rabbit-character" viewBox="0 0 52 48" focusable="false"><ellipse cx="18" cy="12" rx="6" ry="12" fill="#fff" stroke="#d7a98f" stroke-width="2" transform="rotate(-12 18 12)"/><ellipse cx="31" cy="11" rx="6" ry="12" fill="#fff" stroke="#d7a98f" stroke-width="2" transform="rotate(12 31 11)"/><ellipse cx="18" cy="12" rx="2.5" ry="7" fill="#f4b9b0" transform="rotate(-12 18 12)"/><ellipse cx="31" cy="11" rx="2.5" ry="7" fill="#f4b9b0" transform="rotate(12 31 11)"/><ellipse cx="17" cy="36" rx="10" ry="7" fill="#fff" stroke="#d7a98f" stroke-width="2"/><circle cx="28" cy="27" r="11" fill="#fff" stroke="#d7a98f" stroke-width="2"/><circle cx="24.5" cy="26" r="1.3" fill="#33483a"/><circle cx="31.5" cy="26" r="1.3" fill="#33483a"/><ellipse cx="37" cy="29" rx="2.2" ry="1.6" fill="#ee8f91"/><path d="M35 32q2 3 4 0" class="rabbit-mouth" fill="none" stroke="#8c6255" stroke-width="1.4" stroke-linecap="round"/><path d="M37 29l5-2M37 31l5 1" fill="none" stroke="#d7a98f" stroke-width="1" stroke-linecap="round"/><circle cx="20" cy="30" r="2" fill="#f5c5b8"/><circle cx="36" cy="30" r="2" fill="#f5c5b8"/><ellipse cx="13" cy="42" rx="5" ry="2.5" fill="#f4b9b0"/><ellipse cx="23" cy="42" rx="5" ry="2.5" fill="#f4b9b0"/></svg></span>
            <span class="rabbit-carrots" id="rabbit-carrots" aria-hidden="true"></span>
          </div>
          <div class="rabbit-progress-caption"><span>PÕÕSAS</span><strong id="rabbit-count">0 / 10 õiget</strong><span>PORGANDID</span></div>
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
            <div class="level-step" data-tier="2" aria-label="Kahekümne piires, 2. tase"><span aria-hidden="true"></span><small>Kahekümne piires</small></div><div class="level-connector"></div>
            <div class="level-step" data-tier="3" aria-label="Kümnelised, 3. tase"><span aria-hidden="true"></span><small>Kümnelised</small></div><div class="level-connector"></div>
            <div class="level-step" data-tier="4" aria-label="Saja piires, 4. tase"><span aria-hidden="true"></span><small>Saja piires</small></div>
          </div>
          <p class="stage-progress" id="stage-progress">Tunnis valitud arvupiirid</p>
        </section>
        <section class="score-panel" aria-label="Sinu tulemus">
          <div class="score-details"><div><span>ÕIGEID</span><strong id="my-correct">0</strong></div><div><span>TÄPSUS</span><strong id="accuracy-live">0%</strong></div><div><span>PROOVITUD</span><strong id="attempts">0</strong></div></div>
        </section>
        <section class="multiplication-table-card hidden" id="multiplication-table-card" aria-label="Korrutustabel">
          <div class="multiplication-table-heading"><strong>Korrutustabel</strong><span>1–10</span></div>
          <div class="multiplication-table-grid" id="multiplication-table-grid" role="grid" aria-label="Korrutustabel ühest kümneni"></div>
        </section>
      </aside>
    </div>`;
  updateProgressLabels(state.operation);
  $('#finish-game').addEventListener('click', finishStudentGame);
  $('#answer-form').addEventListener('submit', submitAnswer);
  $('#number-pad').addEventListener('click', handleNumberPad);
  // Some in-app browsers ignore inputmode="none". On touch devices, use the built-in keypad only.
  if (window.matchMedia('(pointer: coarse)').matches) $('#answer-input').readOnly = true;
}

function startPolling() {
  clearInterval(state.poll);
  state.poll = setInterval(async () => {
    try {
      const url = state.isTeacher ? `/api/rooms/${state.room}/results` : `/api/rooms/${state.room}`;
      const options = state.isTeacher ? { headers: { 'X-Teacher-Key': state.teacherKey } } : {};
      renderRoom((await api(url, options)).room);
    }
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
    const rowsMarkup = sorted.map((player, index) => {
      const accuracy = player.attempts ? Math.round(player.correct / player.attempts * 100) : 0;
      const reachedLevel = levelName(room.operation, player.currentLevel);
      const status = player.finished ? 'Lõpetas' : `${player.correctInStage}/10 järgmise tasemeni`;
      const wrongAnswers = player.wrongAnswers || [];
      const wrongDetails = wrongAnswers.length
        ? `<details class="wrong-answer-list" data-player-id="${escapeHtml(player.id)}"><summary>${wrongAnswers.length} viga</summary><ul>${wrongAnswers.map(item => `<li>${item.first} ${escapeHtml(item.operator)} ${item.second} = ${item.submittedAnswer} <span>(õige: ${item.correctAnswer})</span></li>`).join('')}</ul></details>`
        : '—';
      return `<tr><td>${index + 1}.</td><td>${escapeHtml(player.name)}</td><td><b>${player.score}</b></td><td>${player.correct}</td><td>${player.attempts}</td><td><strong class="accuracy-value">${accuracy}%</strong></td><td>${wrongDetails}</td><td>${escapeHtml(reachedLevel)}</td><td>${status}</td></tr>`;
    }).join('');
    if (rowsMarkup !== state.teacherRowsMarkup) {
      const openPlayerIds = new Set([...$('#results-body').querySelectorAll('details[open]')].map(details => details.dataset.playerId));
      $('#results-body').innerHTML = rowsMarkup;
      $('#results-body').querySelectorAll('details.wrong-answer-list').forEach(details => {
        details.open = openPlayerIds.has(details.dataset.playerId);
      });
      state.teacherRowsMarkup = rowsMarkup;
    }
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
    updateRabbitProgress(state.rabbitStep, me.currentLevel, me.correct);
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
    step.setAttribute('aria-label', `${levelInfo.name}${tier === 1 ? ', lähtekoht' : `, ${tier}. tase`}`);
    step.querySelector('span').textContent = '🥕'.repeat(tier);
  });
  document.querySelectorAll('.level-connector').forEach((connector, index) => {
    connector.classList.toggle('hidden', index >= levels.length - 1);
  });
  document.querySelector('.level-road')?.setAttribute('aria-label', operation === 'add' ? 'Liitmise ja lahutamise edenemine' : 'Korrutamise ja jagamise edenemine');
}

function updateNumberLine(question) {
  const ruler = $('#number-line');
  const track = $('#number-line-track');
  if (!ruler || !track) return;
  const visible = state.numberLine && state.operation === 'add' && question.level <= 2;
  ruler.classList.toggle('hidden', !visible);
  if (!visible) {
    track.textContent = '';
    return;
  }
  track.innerHTML = Array.from({ length: 21 }, (_, number) =>
    `<span class="number-line-point${number === question.first ? ' is-start' : ''}"><i aria-hidden="true"></i><b>${number}</b></span>`
  ).join('');
  ruler.setAttribute('aria-label', `Arvurida nullist kahekümneni. Alusta arvust ${question.first} ja liigu ${question.operator === '+' ? 'paremale' : 'vasakule'}.`);
}

function updateMultiplicationTableVisibility() {
  const card = $('#multiplication-table-card');
  if (card) card.classList.toggle('hidden', !state.multiplicationTable || state.operation !== 'multiply');
}

function updateMultiplicationTable(question) {
  const grid = $('#multiplication-table-grid');
  if (!grid) return;
  updateMultiplicationTableVisibility();
  if (!state.multiplicationTable || state.operation !== 'multiply') return;
  if (!grid.dataset.ready) {
    const cells = ['<span class="table-cell table-corner" role="columnheader" aria-label="Korrutustabel"></span>'];
    for (let column = 1; column <= 10; column += 1) cells.push(`<span class="table-cell table-header" role="columnheader" data-column-header="${column}">${column}</span>`);
    for (let row = 1; row <= 10; row += 1) {
      cells.push(`<span class="table-cell table-header" role="rowheader" data-row-header="${row}">${row}</span>`);
      for (let column = 1; column <= 10; column += 1) {
        cells.push(`<span class="table-cell" role="gridcell" data-row="${row}" data-column="${column}">${row * column}</span>`);
      }
    }
    grid.innerHTML = cells.join('');
    grid.dataset.ready = 'true';
  }
  const isDivision = question.operator === '÷';
  const factorRow = isDivision ? question.second : question.first;
  const factorColumn = isDivision ? question.first / question.second : question.second;
  grid.querySelectorAll('[data-row-header]').forEach(header => header.classList.toggle('active-factor', Number(header.dataset.rowHeader) === factorRow));
  grid.querySelectorAll('[data-column-header]').forEach(header => header.classList.toggle('active-factor', Number(header.dataset.columnHeader) === factorColumn));
  grid.setAttribute('aria-description', question.operator === '÷'
    ? `Otsi tabelist, mitu korda mahub ${question.second} arvu ${question.first} sisse.`
    : `Leia tabelist ${question.first} korda ${question.second}.`);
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
    const availableSoloLevels = state.soloLevels.slice(0, state.currentStage);
    const level = availableSoloLevels[Math.floor(Math.random() * availableSoloLevels.length)];
    const question = makeSoloQuestion(state.operation, level);
    state.level = level; state.expectedAnswer = question.answer;
    $('#equation').innerHTML = `${question.first} ${question.operator} ${question.second} <span>=</span>`;
    updateNumberLine({ ...question, level });
    updateMultiplicationTable(question);
    $('#feedback').textContent = '';
    $('#feedback').className = 'feedback hidden';
    const activeSoloLevel = state.soloLevels[Math.min(state.currentStage - 1, state.soloLevels.length - 1)];
    $('#stage-title').textContent = levelName(state.operation, activeSoloLevel);
    $('#stage-count').textContent = state.currentStage < state.soloLevels.length ? `${state.stageCorrect} / 10` : 'AVATUD';
    updateRabbitProgress(state.rabbitStep, activeSoloLevel, state.correct);
    document.querySelectorAll('.level-step').forEach(stepEl => {
      const stepLevel = Number(stepEl.dataset.tier);
      stepEl.classList.toggle('available', state.soloLevels.slice(0, state.currentStage).includes(stepLevel));
      stepEl.classList.toggle('current', stepLevel === activeSoloLevel);
    });
    $('#stage-progress').textContent = state.currentStage < state.soloLevels.length
      ? `${state.mode === 'practice' ? 'Harjutad omas tempos. ' : ''}10 õiget vastust järgmise raskuse avamiseks`
      : 'Kõik valitud harjutused on avatud';
    setLevelThermometer(activeSoloLevel, state.currentStage < state.soloLevels.length ? state.stageCorrect / 10 : 1, operationInfo[state.operation].levels.length);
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
  const rabbitStageLevel = state.roomLevels?.[state.roomStageIndex] || state.level;
  updateRabbitProgress(state.rabbitStep, rabbitStageLevel, state.correct);
  updateMultiplicationTable(q);
  $('#equation').innerHTML = `${q.first} ${q.operator} ${q.second} <span>=</span>`;
  updateNumberLine(q);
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

function updateRabbitProgress(positionStep, level, correctAnswers = 0, stageAdvanced = false) {
  const progress = $('#rabbit-progress');
  if (!progress) return;
  const step = Math.max(0, Math.min(10, positionStep));
  const correctRemainder = correctAnswers % 10;
  const correctStep = correctAnswers > 0 && correctRemainder === 0 ? 10 : correctRemainder;
  const previousStep = progress.dataset.step;
  progress.style.setProperty('--rabbit-progress', `${step * 10}%`);
  progress.setAttribute('aria-valuenow', String(step));
  $('#rabbit-count').textContent = `${correctStep} / 10 õiget`;
  const carrotCount = Math.max(1, Math.min(4, Number(level) || 1));
  const carrots = $('#rabbit-carrots');
  const drawCarrots = count => {
    carrots.innerHTML = Array.from({ length: count }, () => '<span>🥕</span>').join('');
    carrots.dataset.count = String(count);
    delete carrots.dataset.eating;
  };
  if (!carrots.dataset.count) drawCarrots(carrotCount);
  else if (!stageAdvanced && carrots.dataset.eating !== 'true' && carrots.dataset.count !== String(carrotCount)) drawCarrots(carrotCount);
  progress.setAttribute('aria-label', `Edenemine: ${carrotCount} porgandini`);
  if (previousStep !== undefined && previousStep !== String(step)) {
    const runner = $('#rabbit-runner');
    const movingBackwards = step < Number(previousStep);
    const turnToken = Number(runner.dataset.turnToken || 0) + 1;
    runner.dataset.turnToken = String(turnToken);
    runner.classList.toggle('moving-backwards', movingBackwards);
    runner.classList.remove('hop');
    void runner.offsetWidth;
    runner.classList.add('hop');
    if (movingBackwards) {
      window.setTimeout(() => {
        if (runner.dataset.turnToken === String(turnToken)) runner.classList.remove('moving-backwards');
      }, 520);
    }
  }
  if (stageAdvanced) {
    const runner = $('#rabbit-runner');
    const firstCarrot = carrots.querySelector('span');
    carrots.dataset.eating = 'true';
    progress.classList.remove('level-arrival');
    const finishArrival = () => {
      carrots.replaceChildren();
      carrots.dataset.count = '0';
      runner.classList.remove('eating-carrot');
      state.rabbitStep = 0;
      progress.style.setProperty('--rabbit-progress', '0%');
      progress.setAttribute('aria-valuenow', '0');
      $('#rabbit-count').textContent = '0 / 10 õiget';
      runner.classList.remove('hop');
      void runner.offsetWidth;
      runner.classList.add('hop');
      window.setTimeout(() => runner.classList.remove('hop'), 380);
      window.setTimeout(() => {
        drawCarrots(carrotCount);
        progress.classList.add('level-arrival');
        window.setTimeout(() => progress.classList.remove('level-arrival'), 850);
      }, 250);
    };
    if (firstCarrot) {
      runner.classList.remove('eating-carrot');
      firstCarrot.classList.remove('eaten');
      void progress.offsetWidth;
      runner.classList.add('eating-carrot');
      firstCarrot.classList.add('eaten');
      window.setTimeout(finishArrival, 560);
    } else {
      finishArrival();
    }
  }
  progress.dataset.step = String(step);
  progress.dataset.level = String(level);
}

function moveRabbitAfterAnswer(correct, levelAdvanced = false) {
  // The rabbit reacts to each answer. Level unlocks still depend on 10 correct answers.
  state.rabbitStep = levelAdvanced
    ? 10
    : correct
      ? (state.rabbitStep >= 10 ? 1 : Math.min(10, state.rabbitStep + 1))
      : Math.max(0, state.rabbitStep - 1);
  const stageLevel = state.solo
    ? state.soloLevels[Math.min(state.currentStage - 1, state.soloLevels.length - 1)]
    : state.roomLevels?.[state.roomStageIndex] || state.level;
  updateRabbitProgress(state.rabbitStep, stageLevel, state.correct, levelAdvanced);
}

function startTimer() {
  clearInterval(state.timer);
  const timer = $('#game-timer');
  $('#game-timer-wrap').classList.remove('hidden');
  const update = () => {
    const left = Math.max(0, Math.ceil((state.endsAt - Date.now()) / 1000));
    timer.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    const timerWrap = $('#game-timer-wrap');
    const ringProgress = $('#timer-ring-progress');
    const fullRing = 276.46;
    ringProgress.style.strokeDashoffset = String(fullRing * (1 - left / state.durationSeconds));
    timerWrap.classList.toggle('urgent', left <= 10);
    if (left <= 0) { clearInterval(state.timer); finishStudentGame(); }
  };
  update(); state.timer = setInterval(update, 200);
}

function prepareTimer() {
  $('#game-timer').textContent = `${Math.floor(state.durationSeconds / 60)}:${String(state.durationSeconds % 60).padStart(2, '0')}`;
  $('#timer-ring-progress').style.strokeDashoffset = '0';
  $('#game-timer-wrap').classList.remove('urgent');
}

async function submitAnswer(event) {
  event.preventDefault();
  const input = $('#answer-input');
  if (!input.value.trim() || state.answerBusy) return;
  state.answerBusy = true;
  if (state.timed && !state.endsAt) {
    state.endsAt = Date.now() + state.durationSeconds * 1000;
    startTimer();
  }
  if (state.solo) {
    const right = Number(input.value) === state.expectedAnswer;
    const previousStage = state.currentStage;
    state.attempts += 1;
    if (right) {
      state.correct += 1; state.score += 1;
      if (state.currentStage < state.soloLevels.length) {
        state.stageCorrect += 1;
        if (state.stageCorrect >= 10) { state.currentStage += 1; state.stageCorrect = 0; }
      }
    }
    const levelAdvanced = state.currentStage > previousStage;
    moveRabbitAfterAnswer(right, levelAdvanced);
    await flashAnswer(right);
    renderSolo();
    if (right) {
      await showQuestion();
      if (levelAdvanced) await wait(770);
    }
    else {
      input.value = '';
      input.focus();
    }
    state.answerBusy = false;
    return;
  }
  try {
    const data = await api(`/api/rooms/${state.room}/answer`, { method: 'POST', body: JSON.stringify({ playerId: state.playerId, playerKey: state.playerKey, answer: Number(input.value) }) });
    const playerAfterAnswer = data.room.players.find(player => player.id === state.playerId);
    const levelAdvanced = playerAfterAnswer && playerAfterAnswer.stageIndex > (state.roomStageIndex || 0);
    if (playerAfterAnswer) state.roomStageIndex = playerAfterAnswer.stageIndex;
    const nextQuestionRequest = data.right
      ? api(`/api/rooms/${state.room}/question`, { method: 'POST', body: JSON.stringify({ playerId: state.playerId, playerKey: state.playerKey }) })
          .then(data => ({ data }), error => ({ error }))
      : null;
    if (data.playerEndsAt) state.endsAt = data.playerEndsAt;
    moveRabbitAfterAnswer(data.right, levelAdvanced);
    await flashAnswer(data.right);
    renderRoom(data.room);
    if (data.right) {
      await showQuestion(nextQuestionRequest);
      if (levelAdvanced) await wait(770);
    }
    else {
      input.value = '';
      input.focus();
    }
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
    const finalPlayers = [...data.room.players].sort((a, b) => b.score - a.score || b.correct - a.correct || a.name.localeCompare(b.name, 'et'));
    const finalBoard = finalPlayers.map((player, index) => `<li${player.id === state.playerId ? ' class="you"' : ''}><span>${index + 1}. ${escapeHtml(player.name)}${player.id === state.playerId ? ' (sina)' : ''}</span><strong>${player.score} p</strong></li>`).join('');
    $('#student-view').innerHTML = `<section class="student-finished"><div class="result-mark">✓</div><p class="eyebrow">HARJUTUS TEHTUD</p><h2>Tubli töö!</h2><p>Sinu tulemus on õpetaja vaates näha kuni tunni sulgemiseni.</p><div class="final-points"><span>SINU PUNKTIARV</span><strong>${me?.score || 0}</strong><small>punkti</small></div><section class="final-class-results"><h3>Klassi tulemused</h3><ol>${finalBoard}</ol></section><button class="primary" onclick="location.reload()">Tagasi algusesse</button></section>`;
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
    ['Rida', 'Õpilase nimi', 'Punkte', 'Õigeid vastuseid', 'Proovitud tehteid', 'Õigete vastuste %', 'Saavutatud tase', 'Hinne', 'Vale tehe', 'Õpilase vastus', 'Õige vastus']
  ];
  sorted.forEach(player => {
    rows.push([
      'Kokkuvõte',
      player.name,
      player.score,
      player.correct,
      player.attempts,
      `${player.attempts ? Math.round(player.correct / player.attempts * 100) : 0}%`,
      levelName(room.operation, player.currentLevel),
      '', '', '', ''
    ]);
    (player.wrongAnswers || []).forEach(item => rows.push([
      'Vale vastus',
      player.name,
      '', '', '', '', '',
      `${item.first} ${item.operator} ${item.second}`,
      item.submittedAnswer,
      item.correctAnswer
    ]));
  });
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
    const data = await api(`/api/rooms/${saved.room}/results`, { headers: { 'X-Teacher-Key': saved.key } });
    state.room = saved.room; state.teacherKey = saved.key; state.isTeacher = true;
    $('#room-code').textContent = state.room; showView('teacher-view'); renderRoom(data.room); startPolling();
  } catch { sessionStorage.removeItem('teacher-session'); }
})();
