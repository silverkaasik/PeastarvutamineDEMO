const $ = selector => document.querySelector(selector);
const studentStyle = document.createElement('link');
studentStyle.rel = 'stylesheet'; studentStyle.href = 'student-view.css';
const studentStylesReady = new Promise(resolve => { studentStyle.onload = resolve; studentStyle.onerror = resolve; });
document.head.append(studentStyle);
const state = { room: '', teacherKey: '', playerId: '', playerKey: '', name: '', level: 1, poll: null, timer: null, isTeacher: false, solo: false, timed: false, endsAt: null, mode: 'timed', soloLevels: [1, 2, 3], currentStage: 1, stageCorrect: 0, score: 0, correct: 0, attempts: 0, answerBusy: false };
const levelNames = { 1: 'Kuni 10', 2: 'Kuni 20', 3: 'Kümnetega', 4: 'Kuni 100' };

// These fields are temporary session details; ask the browser not to remember them.
$('#join-form').setAttribute('autocomplete', 'off');
$('#join-code').setAttribute('autocomplete', 'off');
$('#join-code').setAttribute('name', 'class-session-code');
$('#student-name').setAttribute('autocomplete', 'off');
$('#student-name').setAttribute('name', 'temporary-student-name');
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

// Add the solo option and a fixed 90-second option to a teacher-created lesson.
document.querySelector('.tabs').insertAdjacentHTML('beforeend', '<button class="tab" data-tab="solo" type="button">Mängi üksi</button>');
$('#create-form .primary').insertAdjacentHTML('beforebegin', '<label class="timed-choice"><input id="class-timed" type="checkbox"><span><b>90 sekundi ajavõistlus</b><small>Iga õpilane mängib enda 90 sekundit.</small></span></label>');
$('#join-form').insertAdjacentHTML('afterend', `<form id="solo-form" class="form-panel hidden" autocomplete="off"><h2>Mängi omal käel</h2><p class="muted">Saad harjutada ka siis, kui õpetaja pole tundi loonud.</p><label for="solo-name">Sinu nimi või hüüdnimi</label><input id="solo-name" name="temporary-solo-name" maxlength="24" autocomplete="off" placeholder="Näiteks Mari" required><div class="solo-mode-grid"><button class="solo-mode selected" type="button" data-mode="timed"><b>Ajavõistlus</b><small>90 sekundit · tasemed avanevad mängides</small></button><button class="solo-mode" type="button" data-mode="practice"><b>Harjutamine</b><small>Vali tase · aega ei võeta</small></button></div><div id="solo-practice-options" class="hidden"><label for="solo-level">Harjutuse tase</label><select id="solo-level"><option value="1">1. tase — arvud kuni 10</option><option value="2">2. tase — arvud kuni 20</option><option value="3">3. tase — kümnetega sajani</option><option value="4">4. tase — arvud kuni 100</option></select></div><button class="primary" type="submit">Alusta üksinda <span>→</span></button></form>`);

async function api(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { 'Content-Type': 'application/json', ...(options.headers || {}) } });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Päring ebaõnnestus.');
  return data;
}
function showView(id) { ['home-view', 'teacher-view', 'student-view'].forEach(view => $(`#${view}`).classList.toggle('hidden', view !== id)); }
function escapeHtml(text) { return String(text).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]); }

document.querySelectorAll('.tab').forEach(button => button.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach(tab => tab.classList.toggle('active', tab === button));
  $('#create-form').classList.toggle('hidden', button.dataset.tab !== 'create');
  $('#join-form').classList.toggle('hidden', button.dataset.tab !== 'join');
  $('#solo-form').classList.toggle('hidden', button.dataset.tab !== 'solo');
  $('#notice').textContent = '';
}));
document.querySelectorAll('.solo-mode').forEach(button => button.addEventListener('click', () => {
  state.mode = button.dataset.mode;
  document.querySelectorAll('.solo-mode').forEach(option => option.classList.toggle('selected', option === button));
  $('#solo-practice-options').classList.toggle('hidden', state.mode !== 'practice');
}));

$('#create-form').addEventListener('submit', async event => {
  event.preventDefault();
  try {
    const levels = [...document.querySelectorAll('[name="level"]:checked')].map(input => Number(input.value));
    const data = await api('/api/rooms', { method: 'POST', body: JSON.stringify({ levels, timed: $('#class-timed').checked }) });
    state.room = data.room.code; state.teacherKey = data.teacherKey; state.isTeacher = true;
    sessionStorage.setItem('teacher-session', JSON.stringify({ room: state.room, key: state.teacherKey }));
    $('#teacher-view .muted').textContent = data.room.timed
      ? 'Õpilased avavad selle rakenduse, valivad „Liitu tunniga” ja sisestavad koodi. Iga õpilase aeg algab tema liitumisel.'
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
    Object.assign(state, { room: roomCode, playerId: data.playerId, playerKey: data.playerKey, name, isTeacher: false, solo: false, timed: data.room.timed, endsAt: data.playerEndsAt, roomLevels: data.room.levels });
    await studentStylesReady;
    mountStudentView();
    document.body.classList.add('is-playing');
    $('#student-room-code').textContent = roomCode;
    $('#room-badge-label').textContent = state.timed ? 'AEGA' : 'TUNNI KOOD';
    $('#game-timer').classList.toggle('hidden', !state.timed);
    showView('student-view');
    renderRoom(data.room);
    await showQuestion();
    if (state.timed) startTimer();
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
  Object.assign(state, { solo: true, isTeacher: false, timed: state.mode === 'timed', name, room: '', playerId: '', playerKey: '', score: 0, correct: 0, attempts: 0, stageCorrect: 0, currentStage: 1, endsAt: state.mode === 'timed' ? Date.now() + 90000 : null });
  state.soloLevels = state.mode === 'practice' ? [Number($('#solo-level').value)] : [1, 2, 3];
  await studentStylesReady;
  mountStudentView();
  document.body.classList.add('is-playing');
  $('#student-room-code').textContent = 'ÜKSI';
  $('#room-badge-label').textContent = state.timed ? 'AEGA' : 'MÄNG';
  $('#game-timer').classList.toggle('hidden', !state.timed);
  $('.class-score-card').classList.add('hidden');
  showView('student-view');
  renderSolo();
  showQuestion();
  if (state.timed) startTimer();
});

function mountStudentView() {
  // Keep the familiar single-player game layout; only the question source and score storage are shared.
  $('#student-view').innerHTML = `
    <div class="game-topline">
      <button class="text-button" id="finish-game" type="button">← Lõpeta harjutamine</button>
      <div class="room-badge"><span id="room-badge-label">TUNNI KOOD</span><strong id="student-room-code"></strong><strong id="game-timer" class="hidden"></strong></div>
    </div>
    <div class="game-layout">
      <section class="question-area" aria-label="Arvutustehe">
        <p class="question-label">ARVUTA PEAST</p>
        <div class="equation" id="equation" aria-live="assertive">— <span>=</span></div>
        <p class="feedback" id="feedback" aria-live="polite">Sisesta vastus või kasuta numbriklahve</p>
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
      <aside class="game-sidebar" aria-label="Tunni tasemed ja sinu tulemus">
        <section class="level-progress-card">
          <div class="level-progress-head"><div class="level-title-block"><span class="level-progress-label">TUNNI TASED</span><strong id="stage-title">Valmistun…</strong><span class="level-progress-count" id="stage-count">1. tase</span></div><div class="score-highlight" aria-label="Sinu punktisumma"><span>PUNKTE</span><strong id="my-score">0</strong></div></div>
          <div class="level-road">
            <div class="level-step" data-tier="1"><span>1</span><small>Kuni 10</small></div><div class="level-connector"></div>
            <div class="level-step" data-tier="2"><span>2</span><small>Kuni 20</small></div><div class="level-connector"></div>
            <div class="level-step" data-tier="3"><span>3</span><small>Kümnetega</small></div><div class="level-connector"></div>
            <div class="level-step" data-tier="4"><span>4</span><small>Kuni 100</small></div>
          </div>
          <p class="stage-progress" id="stage-progress">Tunnis valitud harjutustasemed</p>
        </section>
        <section class="score-panel" aria-label="Sinu tulemus">
          <div class="score-details"><div><span>ÕIGEID</span><strong id="my-correct">0</strong></div><div><span>TÄPSUS</span><strong id="accuracy-live">0%</strong></div><div><span>PROOVITUD</span><strong id="attempts">0</strong></div></div>
        </section>
        <section class="class-score-card"><span>KLASSI EDETABEL</span><ol class="student-board" id="student-board"></ol></section>
      </aside>
    </div>`;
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
    $('#player-count').textContent = `${room.players.length} õpilast`;
    $('#empty-results').classList.toggle('hidden', room.players.length > 0);
    $('#results-body').innerHTML = sorted.map((player, index) => `<tr><td>${index + 1}.</td><td>${escapeHtml(player.name)}</td><td><b>${player.score}</b></td><td>${player.correct}</td><td>${player.finished ? 'Lõpetas' : `${player.currentLevel}. tase · ${player.correctInStage}/10`}</td></tr>`).join('');
    return;
  }
  const me = room.players.find(player => player.id === state.playerId);
  document.querySelectorAll('.level-step').forEach(step => {
    const level = Number(step.dataset.tier);
    step.classList.toggle('available', room.levels.includes(level));
    step.classList.toggle('current', me && level === me.currentLevel);
    step.classList.toggle('complete', me && room.levels.includes(level) && level < me.currentLevel);
  });
  if (me) {
    $('#stage-title').textContent = levelNames[me.currentLevel];
    $('#stage-count').textContent = me.stageIndex < room.levels.length - 1 ? `${me.correctInStage} / 10` : 'AVATUD';
    $('#stage-progress').textContent = room.levels.indexOf(me.currentLevel) < room.levels.length - 1
      ? '10 õiget vastust järgmise tasemeni'
      : 'Selle tunni viimane valitud tase';
    $('#my-score').textContent = me.score;
    $('#my-correct').textContent = me.correct;
    $('#attempts').textContent = me.attempts;
    $('#accuracy-live').textContent = me.attempts ? `${Math.round(me.correct / me.attempts * 100)}%` : '0%';
  }
  $('#student-board').innerHTML = sorted.slice(0, 10).map(player => `<li>${escapeHtml(player.name)}${player.id === state.playerId ? ' (sina)' : ''}<span>${player.score} p</span></li>`).join('');
}

async function showQuestion(nextQuestionRequest = null) {
  const input = $('#answer-input');
  input.value = '';
  if (state.solo) {
    const level = state.mode === 'practice' ? state.soloLevels[0] : 1 + Math.floor(Math.random() * state.currentStage);
    const max = level === 1 ? 10 : level === 2 ? 20 : 100;
    const step = level === 3 ? 10 : 1;
    let first = Math.floor(Math.random() * (max / step + 1)) * step;
    let second = Math.floor(Math.random() * (max / step + 1)) * step;
    let answer; let operator;
    if (Math.random() < 0.5) {
      operator = '+';
      if (first + second > max) second = Math.floor(Math.random() * ((max - first) / step + 1)) * step;
      answer = first + second;
    } else {
      operator = '−';
      if (second > first) [first, second] = [second, first];
      answer = first - second;
    }
    state.level = level; state.expectedAnswer = answer;
    $('#equation').innerHTML = `${first} ${operator} ${second} <span>=</span>`;
    $('#feedback').textContent = 'Sisesta vastus või kasuta numbriklahve';
    $('#feedback').className = 'feedback';
    $('#stage-title').textContent = state.mode === 'practice' ? levelNames[level] : `${state.currentStage}. tase`;
    $('#stage-count').textContent = state.mode === 'practice' ? 'HARJUTUS' : `${state.stageCorrect} / 10`;
    document.querySelectorAll('.level-step').forEach(stepEl => {
      const stepLevel = Number(stepEl.dataset.tier);
      stepEl.classList.toggle('available', state.mode === 'practice' ? stepLevel === level : stepLevel <= state.currentStage);
      stepEl.classList.toggle('current', stepLevel === (state.mode === 'practice' ? level : state.currentStage));
    });
    $('#stage-progress').textContent = state.mode === 'practice' ? 'Harjutad valitud tasemel omas tempos' : state.currentStage < 3 ? '10 õiget vastust järgmise tasemeni' : 'Kõik kolm taset on avatud';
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
  state.level = q.scoreLevel || q.level;
  $('#equation').innerHTML = `${q.first} ${q.operator} ${q.second} <span>=</span>`;
  $('#feedback').textContent = 'Sisesta vastus või kasuta numbriklahve';
  $('#feedback').className = 'feedback';
  $('#stage-title').textContent = levelNames[state.level];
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

function startTimer() {
  clearInterval(state.timer);
  const timer = $('#game-timer');
  timer.classList.remove('hidden');
  const update = () => {
    const left = Math.max(0, Math.ceil((state.endsAt - Date.now()) / 1000));
    timer.textContent = `${left} sek`;
    timer.classList.toggle('urgent', left <= 10);
    if (left <= 0) { clearInterval(state.timer); finishStudentGame(); }
  };
  update(); state.timer = setInterval(update, 200);
}

async function submitAnswer(event) {
  event.preventDefault();
  const input = $('#answer-input');
  if (!input.value.trim() || state.answerBusy) return;
  state.answerBusy = true;
  if (state.solo) {
    const right = Number(input.value) === state.expectedAnswer;
    state.attempts += 1;
    const points = state.mode === 'timed' ? state.currentStage : state.level;
    if (right) {
      state.correct += 1; state.score += points;
      if (state.mode === 'timed' && state.currentStage < 3) {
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
    await flashAnswer(data.right);
    renderRoom(data.room);
    await showQuestion(nextQuestionRequest);
  } catch (error) { $('#feedback').textContent = error.message; }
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
    clearInterval(state.poll); sessionStorage.removeItem('teacher-session'); alert('Tund lõpetati ja tulemused kustutati.'); showView('home-view');
  } catch (error) { $('#notice').textContent = error.message; }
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
