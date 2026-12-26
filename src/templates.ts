import type { ProjectFileMap } from './types';

export interface StarterTemplate {
  id: string;
  name: string;
  category: string;
  summary: string;
  prompt: string;
  gameGenre?: string;
  astraRef?: string;
  files: ProjectFileMap;
}

export const PROMPT_SUGGESTIONS = [
  'Bikin game neon snake arcade dengan skor tertinggi, mode cepat, dan kontrol swipe HP',
  'Bikin aplikasi catat jajan Rupiah dengan limit bulanan, kategori, dan grafik interaktif',
  'Bikin website portofolio kreatif mode gelap dengan galeri proyek dan form kontak',
  'Bikin aplikasi timer fokus pomodoro dengan list tugas, streak harian, dan shortcut keyboard',
];

export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: 'focus-tracker',
    name: 'Fokus & Kebiasaan',
    category: 'Produktivitas',
    summary: 'Timer fokus Pomodoro plus tracker kebiasaan mingguan yang otomatis kesimpen di browser.',
    prompt: 'Buat aplikasi pelacak Fokus & Kebiasaan dengan timer Pomodoro dan daftar kebiasaan mingguan yang tersimpan di localStorage.',
    files: {
      'index.html': `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Focus & Habits</title>
  <link rel="stylesheet" href="styles.css" />
</head>
<body>
  <div class="shell">
    <header class="topbar">
      <div>
        <h1>Focus &amp; Habits</h1>
        <p class="subtitle">Daily execution rhythm, saved automatically in your browser.</p>
      </div>
      <div class="stats">
        <div class="stat">
          <span class="stat-label">Completed today</span>
          <strong id="today-count">0 / 0</strong>
        </div>
        <div class="stat">
          <span class="stat-label">Focus sessions</span>
          <strong id="session-count">0</strong>
        </div>
      </div>
    </header>

    <main class="grid">
      <section class="panel timer-panel" aria-label="Focus Timer">
        <div class="mode-tabs" role="tablist">
          <button class="mode-btn active" data-minutes="25" data-label="Deep Focus">Deep Focus</button>
          <button class="mode-btn" data-minutes="5" data-label="Short Break">Short Break</button>
          <button class="mode-btn" data-minutes="15" data-label="Long Break">Long Break</button>
        </div>

        <div class="clock-wrap">
          <svg class="ring" viewBox="0 0 220 220" aria-hidden="true">
            <circle class="ring-track" cx="110" cy="110" r="98"></circle>
            <circle id="ring-progress" class="ring-progress" cx="110" cy="110" r="98"></circle>
          </svg>
          <div class="clock-text">
            <span id="timer-label">Deep Focus</span>
            <strong id="timer-display">25:00</strong>
          </div>
        </div>

        <div class="timer-actions">
          <button id="toggle-timer" class="btn-primary">Start Timer</button>
          <button id="reset-timer" class="btn-secondary">Reset</button>
        </div>
      </section>

      <section class="panel habits-panel" aria-label="Weekly Habits">
        <div class="panel-head">
          <h2>Weekly Habits</h2>
          <form id="habit-form" class="habit-form">
            <input id="habit-input" type="text" placeholder="Add a daily habit..." maxlength="48" required />
            <button type="submit" class="btn-primary">Add</button>
          </form>
        </div>

        <div class="table-wrap">
          <table class="habit-table">
            <thead>
              <tr>
                <th>Habit</th>
                <th>Mon</th>
                <th>Tue</th>
                <th>Wed</th>
                <th>Thu</th>
                <th>Fri</th>
                <th>Sat</th>
                <th>Sun</th>
                <th></th>
              </tr>
            </thead>
            <tbody id="habit-rows"></tbody>
          </table>
        </div>
      </section>
    </main>
  </div>
  <script src="app.js"></script>
</body>
</html>`,
      'styles.css': `:root {
  --bg: #f7f8fa;
  --surface: #ffffff;
  --border: #e4e7ec;
  --text: #101828;
  --muted: #667085;
  --accent: #2563eb;
  --accent-soft: #eff6ff;
  --success: #16a34a;
}

* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: var(--bg);
  color: var(--text);
  min-height: 100vh;
  padding: 2rem;
}

.shell {
  max-width: 1120px;
  margin: 0 auto;
}

.topbar {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 1.5rem;
  flex-wrap: wrap;
  margin-bottom: 2rem;
}

h1 {
  font-size: 1.75rem;
  letter-spacing: -0.025em;
  font-weight: 700;
}

.subtitle {
  color: var(--muted);
  font-size: 0.9375rem;
  margin-top: 0.25rem;
}

.stats {
  display: flex;
  gap: 2rem;
}

.stat {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.stat-label {
  font-size: 0.75rem;
  color: var(--muted);
}

.stat strong {
  font-size: 1.25rem;
  font-variant-numeric: tabular-nums;
}

.grid {
  display: grid;
  grid-template-columns: 340px 1fr;
  gap: 1.5rem;
  align-items: start;
}

.panel {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 1.5rem;
}

.mode-tabs {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.25rem;
  background: var(--bg);
  padding: 0.25rem;
  border-radius: 10px;
  margin-bottom: 1.5rem;
}

.mode-btn {
  border: 0;
  background: transparent;
  color: var(--muted);
  font-size: 0.75rem;
  font-weight: 600;
  padding: 0.5rem 0.25rem;
  border-radius: 7px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.mode-btn.active {
  background: var(--surface);
  color: var(--text);
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.08);
}

.clock-wrap {
  position: relative;
  width: 220px;
  height: 220px;
  margin: 0 auto 1.5rem;
}

.ring {
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
}

.ring-track {
  fill: none;
  stroke: #edf0f5;
  stroke-width: 10;
}

.ring-progress {
  fill: none;
  stroke: var(--accent);
  stroke-width: 10;
  stroke-linecap: round;
  transition: stroke-dashoffset 0.3s ease;
}

.clock-text {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.25rem;
}

#timer-label {
  font-size: 0.8125rem;
  color: var(--muted);
}

#timer-display {
  font-size: 2.5rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.03em;
}

.timer-actions {
  display: flex;
  gap: 0.75rem;
}

.btn-primary,
.btn-secondary {
  flex: 1;
  padding: 0.65rem 1rem;
  border-radius: 8px;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid transparent;
  transition: background 0.15s ease, transform 0.1s ease;
}

.btn-primary {
  background: var(--accent);
  color: #fff;
}

.btn-primary:hover {
  background: #1d4ed8;
}

.btn-secondary {
  background: var(--surface);
  color: var(--text);
  border-color: var(--border);
}

.btn-secondary:hover {
  background: var(--bg);
}

.panel-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  flex-wrap: wrap;
  margin-bottom: 1.25rem;
}

.panel-head h2 {
  font-size: 1.0625rem;
  font-weight: 600;
}

.habit-form {
  display: flex;
  gap: 0.5rem;
}

.habit-form input {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 0.5rem 0.75rem;
  font-size: 0.875rem;
  width: 220px;
  color: var(--text);
}

.habit-form input:focus {
  outline: 2px solid rgba(37, 99, 235, 0.25);
  border-color: var(--accent);
}

.table-wrap {
  overflow-x: auto;
}

.habit-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.875rem;
}

.habit-table th {
  text-align: center;
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--muted);
  padding: 0.5rem 0.4rem 0.75rem;
  border-bottom: 1px solid var(--border);
}

.habit-table th:first-child,
.habit-table td:first-child {
  text-align: left;
  padding-left: 0;
}

.habit-table td {
  text-align: center;
  padding: 0.75rem 0.4rem;
  border-bottom: 1px solid #f2f4f7;
}

.habit-table tr:last-child td {
  border-bottom: 0;
}

.check-btn {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  border: 1px solid var(--border);
  background: var(--surface);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: transparent;
  font-weight: 700;
  font-size: 0.8125rem;
  transition: all 0.12s ease;
}

.check-btn.done {
  background: var(--accent);
  border-color: var(--accent);
  color: #fff;
}

.del-btn {
  border: 0;
  background: transparent;
  color: #98a2b3;
  cursor: pointer;
  font-size: 1rem;
  padding: 0.25rem;
}

.del-btn:hover {
  color: #dc2626;
}

@media (max-width: 860px) {
  body {
    padding: 1rem;
  }
  .grid {
    grid-template-columns: 1fr;
  }
  .habit-form input {
    width: 170px;
  }
}`,
      'app.js': `const STORAGE_KEY = 'builder_focus_habits_v1';
const CIRCUMFERENCE = 2 * Math.PI * 98;
const DAYS = 7;

const defaultState = {
  sessions: 2,
  habits: [
    { id: '1', name: 'Read 20 pages', days: [true, true, false, true, false, false, false] },
    { id: '2', name: 'Morning walk', days: [true, true, true, false, false, false, false] },
    { id: '3', name: 'Write daily notes', days: [true, false, true, true, false, false, false] },
    { id: '4', name: 'Zero inbox', days: [false, true, true, false, false, false, false] }
  ]
};

let state = loadState();
let totalSeconds = 25 * 60;
let remainingSeconds = totalSeconds;
let timerId = null;

const timerDisplay = document.getElementById('timer-display');
const timerLabel = document.getElementById('timer-label');
const toggleBtn = document.getElementById('toggle-timer');
const resetBtn = document.getElementById('reset-timer');
const ring = document.getElementById('ring-progress');
const habitRows = document.getElementById('habit-rows');
const habitForm = document.getElementById('habit-form');
const habitInput = document.getElementById('habit-input');
const todayCount = document.getElementById('today-count');
const sessionCount = document.getElementById('session-count');

ring.style.strokeDasharray = String(CIRCUMFERENCE);

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : structuredClone(defaultState);
  } catch {
    return structuredClone(defaultState);
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {}
}

function formatTime(sec) {
  const m = Math.floor(sec / 60).toString().padStart(2, '0');
  const s = (sec % 60).toString().padStart(2, '0');
  return m + ':' + s;
}

function renderTimer() {
  timerDisplay.textContent = formatTime(remainingSeconds);
  const progress = 1 - remainingSeconds / totalSeconds;
  ring.style.strokeDashoffset = String(CIRCUMFERENCE * progress);
  toggleBtn.textContent = timerId ? 'Pause Timer' : 'Start Timer';
  sessionCount.textContent = String(state.sessions);
}

function stopTimer() {
  if (timerId) {
    clearInterval(timerId);
    timerId = null;
  }
}

toggleBtn.addEventListener('click', () => {
  if (timerId) {
    stopTimer();
  } else {
    timerId = setInterval(() => {
      if (remainingSeconds > 0) {
        remainingSeconds -= 1;
        renderTimer();
      } else {
        stopTimer();
        if (timerLabel.textContent === 'Deep Focus') {
          state.sessions += 1;
          saveState();
        }
        remainingSeconds = totalSeconds;
        renderTimer();
      }
    }, 1000);
  }
  renderTimer();
});

resetBtn.addEventListener('click', () => {
  stopTimer();
  remainingSeconds = totalSeconds;
  renderTimer();
});

document.querySelectorAll('.mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.mode-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    stopTimer();
    totalSeconds = Number(btn.dataset.minutes) * 60;
    remainingSeconds = totalSeconds;
    timerLabel.textContent = btn.dataset.label;
    renderTimer();
  });
});

function renderHabits() {
  const jsDay = new Date().getDay();
  const todayIdx = jsDay === 0 ? 6 : jsDay - 1;
  let completedToday = 0;

  habitRows.innerHTML = '';
  state.habits.forEach((habit) => {
    if (habit.days[todayIdx]) completedToday += 1;
    const tr = document.createElement('tr');

    const nameTd = document.createElement('td');
    nameTd.textContent = habit.name;
    nameTd.style.fontWeight = '500';
    tr.appendChild(nameTd);

    for (let i = 0; i < DAYS; i += 1) {
      const td = document.createElement('td');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'check-btn' + (habit.days[i] ? ' done' : '');
      btn.textContent = '✓';
      btn.setAttribute('aria-label', habit.name + ' day ' + (i + 1));
      btn.addEventListener('click', () => {
        habit.days[i] = !habit.days[i];
        saveState();
        renderHabits();
      });
      td.appendChild(btn);
      tr.appendChild(td);
    }

    const delTd = document.createElement('td');
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'del-btn';
    delBtn.textContent = '×';
    delBtn.setAttribute('aria-label', 'Delete ' + habit.name);
    delBtn.addEventListener('click', () => {
      state.habits = state.habits.filter((h) => h.id !== habit.id);
      saveState();
      renderHabits();
    });
    delTd.appendChild(delBtn);
    tr.appendChild(delTd);

    habitRows.appendChild(tr);
  });

  todayCount.textContent = completedToday + ' / ' + state.habits.length;
}

habitForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const value = habitInput.value.trim();
  if (!value) return;
  state.habits.push({
    id: String(Date.now()),
    name: value,
    days: Array(DAYS).fill(false)
  });
  habitInput.value = '';
  saveState();
  renderHabits();
});

renderTimer();
renderHabits();`,
    },
  },
  {
    id: 'kanban-board',
    name: 'Papan Proyek',
    category: 'Produktivitas',
    summary: 'Papan tugas 3 kolom yang rapi—ada fitur cari, filter prioritas, sama tambah tugas cepat.',
    prompt: 'Buat papan proyek Kanban tiga kolom dengan pencarian, filter prioritas, tombol pindah kolom, dan penyimpanan localStorage.',
    files: {
      'index.html': `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Project Board</title>
  <link rel="stylesheet" href="styles.css" />
</head>
<body>
  <div class="app">
    <header class="header">
      <div>
        <h1>Project Board</h1>
        <p class="muted">Track milestones from backlog through shipped release.</p>
      </div>
      <div class="controls">
        <input id="search" type="search" placeholder="Search tasks..." />
        <select id="priority-filter" aria-label="Filter priority">
          <option value="all">All priorities</option>
          <option value="High">High</option>
          <option value="Medium">Medium</option>
          <option value="Low">Low</option>
        </select>
        <button id="open-modal" class="btn-primary">New Task</button>
      </div>
    </header>

    <main id="board" class="board"></main>
  </div>

  <dialog id="task-dialog" class="dialog">
    <form id="task-form" method="dialog">
      <h2>Create task</h2>
      <label>
        Title
        <input id="task-title" type="text" required maxlength="80" placeholder="Ship onboarding checklist" />
      </label>
      <label>
        Description
        <textarea id="task-desc" rows="3" placeholder="Short scope or acceptance note"></textarea>
      </label>
      <div class="row">
        <label>
          Column
          <select id="task-status">
            <option value="todo">To do</option>
            <option value="progress">In progress</option>
            <option value="done">Done</option>
          </select>
        </label>
        <label>
          Priority
          <select id="task-priority">
            <option value="Medium">Medium</option>
            <option value="High">High</option>
            <option value="Low">Low</option>
          </select>
        </label>
      </div>
      <div class="dialog-actions">
        <button type="button" id="cancel-modal" class="btn-secondary">Cancel</button>
        <button type="submit" class="btn-primary">Add task</button>
      </div>
    </form>
  </dialog>

  <script src="app.js"></script>
</body>
</html>`,
      'styles.css': `* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: #f6f7f9;
  color: #111827;
  min-height: 100vh;
  padding: 2rem;
}
.app { max-width: 1200px; margin: 0 auto; }
.header {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 1rem;
  flex-wrap: wrap;
  margin-bottom: 1.75rem;
}
h1 { font-size: 1.75rem; letter-spacing: -0.025em; }
.muted { color: #6b7280; font-size: 0.9rem; margin-top: 0.25rem; }
.controls { display: flex; gap: 0.5rem; flex-wrap: wrap; }
input, select, textarea {
  font-family: inherit;
  font-size: 0.875rem;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  padding: 0.5rem 0.75rem;
  background: #fff;
  color: #111827;
}
.btn-primary, .btn-secondary {
  border-radius: 8px;
  padding: 0.55rem 0.95rem;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid transparent;
}
.btn-primary { background: #111827; color: #fff; }
.btn-primary:hover { background: #1f2937; }
.btn-secondary { background: #fff; color: #111827; border-color: #d1d5db; }
.board {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1.25rem;
  align-items: start;
}
.col {
  background: #eef0f4;
  border-radius: 12px;
  padding: 0.9rem;
  min-height: 360px;
}
.col-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.85rem;
  padding: 0 0.25rem;
}
.col-title { font-size: 0.875rem; font-weight: 700; }
.col-count { font-size: 0.75rem; color: #6b7280; font-variant-numeric: tabular-nums; }
.cards { display: flex; flex-direction: column; gap: 0.7rem; }
.card {
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  padding: 0.9rem;
}
.card-title { font-size: 0.9375rem; font-weight: 600; margin-bottom: 0.3rem; }
.card-desc { font-size: 0.8125rem; color: #4b5563; line-height: 1.45; margin-bottom: 0.75rem; }
.card-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.75rem;
  color: #6b7280;
}
.prio-High { color: #b91c1c; font-weight: 600; }
.prio-Medium { color: #b45309; font-weight: 600; }
.prio-Low { color: #047857; font-weight: 600; }
.card-actions { display: flex; gap: 0.35rem; }
.icon-btn {
  border: 1px solid #e5e7eb;
  background: #f9fafb;
  color: #374151;
  border-radius: 6px;
  padding: 0.2rem 0.45rem;
  font-size: 0.75rem;
  cursor: pointer;
}
.icon-btn:hover { background: #eef2f7; }
.dialog {
  border: 1px solid #e5e7eb;
  border-radius: 14px;
  padding: 1.5rem;
  width: min(440px, 92vw);
  margin: auto;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.16);
}
.dialog::backdrop { background: rgba(17, 24, 39, 0.45); }
.dialog h2 { font-size: 1.125rem; margin-bottom: 1rem; }
.dialog label { display: flex; flex-direction: column; gap: 0.35rem; font-size: 0.8125rem; font-weight: 600; margin-bottom: 0.85rem; }
.row { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; }
.dialog-actions { display: flex; justify-content: flex-end; gap: 0.5rem; margin-top: 0.5rem; }
@media (max-width: 860px) {
  body { padding: 1rem; }
  .board { grid-template-columns: 1fr; }
}`,
      'app.js': `const STORAGE_KEY = 'builder_kanban_v1';
const COLUMNS = [
  { id: 'todo', label: 'To do' },
  { id: 'progress', label: 'In progress' },
  { id: 'done', label: 'Done' }
];

const initialTasks = [
  { id: '1', title: 'Audit mobile navigation', desc: 'Ensure header actions collapse cleanly under 768px.', status: 'todo', priority: 'High' },
  { id: '2', title: 'Export CSV report', desc: 'Generate monthly summary downloads for finance team.', status: 'todo', priority: 'Medium' },
  { id: '3', title: 'Keyboard shortcut guide', desc: 'Document navigation bindings in command dialog.', status: 'progress', priority: 'Low' },
  { id: '4', title: 'Design empty states', desc: 'Add helpful first-run guidance for new projects.', status: 'done', priority: 'Medium' }
];

let tasks = loadTasks();
const board = document.getElementById('board');
const searchInput = document.getElementById('search');
const priorityFilter = document.getElementById('priority-filter');
const dialog = document.getElementById('task-dialog');
const form = document.getElementById('task-form');

function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : structuredClone(initialTasks);
  } catch {
    return structuredClone(initialTasks);
  }
}

function saveTasks() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks)); } catch {}
}

function render() {
  const q = searchInput.value.trim().toLowerCase();
  const pf = priorityFilter.value;
  board.innerHTML = '';

  COLUMNS.forEach((col, colIndex) => {
    const colTasks = tasks.filter((t) => {
      if (t.status !== col.id) return false;
      if (pf !== 'all' && t.priority !== pf) return false;
      if (q && !(t.title + ' ' + t.desc).toLowerCase().includes(q)) return false;
      return true;
    });

    const el = document.createElement('section');
    el.className = 'col';
    el.innerHTML = '<div class="col-head"><span class="col-title">' + col.label + '</span><span class="col-count">' + colTasks.length + '</span></div>';

    const list = document.createElement('div');
    list.className = 'cards';

    colTasks.forEach((task) => {
      const card = document.createElement('article');
      card.className = 'card';

      const title = document.createElement('div');
      title.className = 'card-title';
      title.textContent = task.title;
      card.appendChild(title);

      if (task.desc) {
        const desc = document.createElement('p');
        desc.className = 'card-desc';
        desc.textContent = task.desc;
        card.appendChild(desc);
      }

      const meta = document.createElement('div');
      meta.className = 'card-meta';

      const prio = document.createElement('span');
      prio.className = 'prio-' + task.priority;
      prio.textContent = task.priority;
      meta.appendChild(prio);

      const actions = document.createElement('div');
      actions.className = 'card-actions';

      if (colIndex > 0) {
        const prev = document.createElement('button');
        prev.className = 'icon-btn';
        prev.textContent = '←';
        prev.title = 'Move left';
        prev.addEventListener('click', () => {
          task.status = COLUMNS[colIndex - 1].id;
          saveTasks();
          render();
        });
        actions.appendChild(prev);
      }
      if (colIndex < COLUMNS.length - 1) {
        const next = document.createElement('button');
        next.className = 'icon-btn';
        next.textContent = '→';
        next.title = 'Move right';
        next.addEventListener('click', () => {
          task.status = COLUMNS[colIndex + 1].id;
          saveTasks();
          render();
        });
        actions.appendChild(next);
      }
      const del = document.createElement('button');
      del.className = 'icon-btn';
      del.textContent = '×';
      del.title = 'Delete';
      del.addEventListener('click', () => {
        tasks = tasks.filter((item) => item.id !== task.id);
        saveTasks();
        render();
      });
      actions.appendChild(del);

      meta.appendChild(actions);
      card.appendChild(meta);
      list.appendChild(card);
    });

    el.appendChild(list);
    board.appendChild(el);
  });
}

document.getElementById('open-modal').addEventListener('click', () => dialog.showModal());
document.getElementById('cancel-modal').addEventListener('click', () => dialog.close());
searchInput.addEventListener('input', render);
priorityFilter.addEventListener('change', render);

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const title = document.getElementById('task-title').value.trim();
  if (!title) return;
  tasks.unshift({
    id: String(Date.now()),
    title,
    desc: document.getElementById('task-desc').value.trim(),
    status: document.getElementById('task-status').value,
    priority: document.getElementById('task-priority').value
  });
  form.reset();
  dialog.close();
  saveTasks();
  render();
});

render();`,
    },
  },
  {
    id: 'invoice-studio',
    name: 'Studio Faktur',
    category: 'Bisnis',
    summary: 'Bikin tagihan klien yang gampang diedit—total & pajak keitung otomatis, tinggal print atau simpan PDF.',
    prompt: 'Buat pembuat faktur yang dapat diedit dengan item dinamis, perhitungan pajak, pilihan mata uang, dan tombol cetak.',
    files: {
      'index.html': `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Invoice Studio</title>
  <link rel="stylesheet" href="styles.css" />
</head>
<body>
  <div class="page">
    <div class="toolbar no-print">
      <h1>Studio Faktur</h1>
      <div class="toolbar-actions">
        <select id="currency">
          <option value="Rp ">IDR (Rp)</option>
          <option value="$">USD ($)</option>
          <option value="€">EUR (€)</option>
        </select>
        <label class="tax-field">
          Pajak %
          <input id="tax-rate" type="number" min="0" max="50" step="0.5" value="11" />
        </label>
        <button id="print-btn" class="btn-primary">Cetak PDF</button>
      </div>
    </div>

    <section class="sheet">
      <header class="sheet-head">
        <div>
          <input class="inline-title" value="Studio Desain Nusantara" aria-label="Nama perusahaan" />
          <p class="muted">Jl. Sudirman No. 142 · halo@nusantaradesain.id</p>
        </div>
        <div class="inv-meta">
          <span class="label">Faktur</span>
          <input class="inline-num" value="#INV-2026-014" aria-label="Nomor faktur" />
          <span class="muted">Terbit 24 Des 2026</span>
        </div>
      </header>

      <div class="bill-to">
        <span class="label">Tagihan kepada</span>
        <input class="inline-client" value="PT Analitik Cakrawala" aria-label="Nama klien" />
        <input class="inline-sub" value="keuangan@cakrawala.co.id" aria-label="Email klien" />
      </div>

      <table class="items">
        <thead>
          <tr>
            <th>Deskripsi</th>
            <th class="num">Jml</th>
            <th class="num">Tarif</th>
            <th class="num">Jumlah</th>
            <th class="no-print"></th>
          </tr>
        </thead>
        <tbody id="line-items"></tbody>
      </table>

      <button id="add-item" class="add-btn no-print">+ Tambah item</button>

      <div class="totals">
        <div class="tot-row"><span>Subtotal</span><strong id="subtotal">Rp 0</strong></div>
        <div class="tot-row"><span id="tax-label">Pajak (11%)</span><strong id="tax-amount">Rp 0</strong></div>
        <div class="tot-row grand"><span>Total tagihan</span><strong id="grand-total">Rp 0</strong></div>
      </div>
    </section>
  </div>
  <script src="app.js"></script>
</body>
</html>`,
      'styles.css': `* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: #f3f4f6;
  color: #111827;
  padding: 2rem;
}
.page { max-width: 820px; margin: 0 auto; }
.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1.25rem;
  gap: 1rem;
  flex-wrap: wrap;
}
.toolbar h1 { font-size: 1.25rem; font-weight: 700; }
.toolbar-actions { display: flex; align-items: center; gap: 0.65rem; }
.toolbar select, .tax-field input {
  border: 1px solid #d1d5db;
  background: #fff;
  border-radius: 7px;
  padding: 0.45rem 0.6rem;
  font-size: 0.875rem;
}
.tax-field { display: flex; align-items: center; gap: 0.4rem; font-size: 0.8125rem; color: #4b5563; }
.tax-field input { width: 68px; text-align: right; }
.btn-primary {
  border: 0;
  background: #111827;
  color: #fff;
  border-radius: 7px;
  padding: 0.5rem 1rem;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
}
.sheet {
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  padding: 2.5rem;
}
.sheet-head {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  padding-bottom: 1.75rem;
  border-bottom: 1px solid #e5e7eb;
  margin-bottom: 1.75rem;
}
.inline-title, .inline-num, .inline-client, .inline-sub {
  border: 1px solid transparent;
  border-radius: 6px;
  padding: 0.15rem 0.25rem;
  margin-left: -0.25rem;
  background: transparent;
  color: #111827;
  font-family: inherit;
}
.inline-title:hover, .inline-num:hover, .inline-client:hover, .inline-sub:hover {
  border-color: #e5e7eb;
}
.inline-title { font-size: 1.375rem; font-weight: 700; display: block; width: 320px; }
.inline-num { font-size: 1.05rem; font-weight: 700; text-align: right; font-variant-numeric: tabular-nums; width: 150px; }
.inv-meta { display: flex; flex-direction: column; align-items: flex-end; gap: 0.25rem; }
.label { font-size: 0.75rem; color: #6b7280; font-weight: 600; }
.muted { font-size: 0.8125rem; color: #6b7280; }
.bill-to { margin-bottom: 2rem; display: flex; flex-direction: column; gap: 0.2rem; }
.inline-client { font-size: 1rem; font-weight: 600; width: 280px; }
.inline-sub { font-size: 0.875rem; color: #6b7280; width: 280px; }
.items { width: 100%; border-collapse: collapse; margin-bottom: 0.75rem; }
.items th {
  font-size: 0.75rem;
  color: #6b7280;
  text-align: left;
  padding: 0.6rem 0.4rem;
  border-bottom: 1px solid #e5e7eb;
}
.items th.num, .items td.num { text-align: right; }
.items td { padding: 0.55rem 0.4rem; border-bottom: 1px solid #f3f4f6; }
.items input {
  width: 100%;
  border: 1px solid transparent;
  padding: 0.35rem 0.4rem;
  border-radius: 6px;
  font-size: 0.875rem;
}
.items input:hover, .items input:focus { border-color: #d1d5db; outline: none; }
.items td.num input { text-align: right; font-variant-numeric: tabular-nums; }
.amount-cell { font-variant-numeric: tabular-nums; font-weight: 500; font-size: 0.875rem; white-space: nowrap; }
.del-row { border: 0; background: transparent; color: #9ca3af; cursor: pointer; font-size: 1rem; }
.del-row:hover { color: #dc2626; }
.add-btn {
  border: 1px dashed #d1d5db;
  background: transparent;
  color: #374151;
  border-radius: 8px;
  padding: 0.5rem 0.85rem;
  font-size: 0.8125rem;
  font-weight: 600;
  cursor: pointer;
  margin-bottom: 2rem;
}
.totals { margin-left: auto; width: 260px; display: flex; flex-direction: column; gap: 0.55rem; }
.tot-row { display: flex; justify-content: space-between; font-size: 0.875rem; color: #4b5563; font-variant-numeric: tabular-nums; }
.tot-row.grand {
  border-top: 1px solid #111827;
  padding-top: 0.7rem;
  margin-top: 0.2rem;
  font-size: 1.0625rem;
  color: #111827;
}
@media print {
  body { background: #fff; padding: 0; }
  .no-print { display: none !important; }
  .sheet { border: 0; padding: 0; }
}`,
      'app.js': `const STORAGE_KEY = 'nv_invoice_studio_v1';

const defaultItems = [
  { id: 1, desc: 'Arsitektur produk & desain UX', qty: 18, rate: 250000 },
  { id: 2, desc: 'Implementasi frontend interaktif', qty: 24, rate: 300000 },
  { id: 3, desc: 'Pengujian QA & serah terima peluncuran', qty: 6, rate: 200000 }
];

const tbody = document.getElementById('line-items');
const currencyEl = document.getElementById('currency');
const taxRateEl = document.getElementById('tax-rate');
const subtotalEl = document.getElementById('subtotal');
const taxLabelEl = document.getElementById('tax-label');
const taxAmountEl = document.getElementById('tax-amount');
const grandTotalEl = document.getElementById('grand-total');
const titleEl = document.querySelector('.inline-title');
const invNumEl = document.querySelector('.inline-num');
const clientEl = document.querySelector('.inline-client');
const clientSubEl = document.querySelector('.inline-sub');

function loadState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultItems;
    const saved = JSON.parse(raw);
    if (saved && typeof saved === 'object') {
      if (typeof saved.currency === 'string') currencyEl.value = saved.currency;
      if (saved.taxRate !== undefined) taxRateEl.value = String(saved.taxRate);
      if (typeof saved.title === 'string' && titleEl) titleEl.value = saved.title;
      if (typeof saved.invNum === 'string' && invNumEl) invNumEl.value = saved.invNum;
      if (typeof saved.client === 'string' && clientEl) clientEl.value = saved.client;
      if (typeof saved.clientSub === 'string' && clientSubEl) clientSubEl.value = saved.clientSub;
      if (Array.isArray(saved.items) && saved.items.length > 0) return saved.items;
    }
  } catch {
    // ignore localStorage restrictions
  }
  return defaultItems;
}

function saveState() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
      currency: currencyEl.value,
      taxRate: Number(taxRateEl.value) || 0,
      title: titleEl ? titleEl.value : '',
      invNum: invNumEl ? invNumEl.value : '',
      client: clientEl ? clientEl.value : '',
      clientSub: clientSubEl ? clientSubEl.value : '',
      items
    }));
  } catch {
    // ignore localStorage restrictions
  }
}

let items = loadState();

function money(val) {
  const isIdr = currencyEl.value.trim() === 'Rp';
  return currencyEl.value + Number(val || 0).toLocaleString(isIdr ? 'id-ID' : undefined, {
    minimumFractionDigits: isIdr ? 0 : 2,
    maximumFractionDigits: isIdr ? 0 : 2
  });
}

function updateTotals() {
  const subtotal = items.reduce((sum, row) => sum + row.qty * row.rate, 0);
  const taxRate = Math.max(0, Number(taxRateEl.value) || 0);
  const tax = subtotal * (taxRate / 100);
  subtotalEl.textContent = money(subtotal);
  taxLabelEl.textContent = 'Pajak (' + taxRate + '%)';
  taxAmountEl.textContent = money(tax);
  grandTotalEl.textContent = money(subtotal + tax);
}

function render() {
  tbody.innerHTML = '';
  items.forEach((row) => {
    const tr = document.createElement('tr');

    const descTd = document.createElement('td');
    const descIn = document.createElement('input');
    descIn.value = row.desc;
    descIn.addEventListener('input', () => { row.desc = descIn.value; saveState(); });
    descTd.appendChild(descIn);

    const qtyTd = document.createElement('td');
    qtyTd.className = 'num';
    const qtyIn = document.createElement('input');
    qtyIn.type = 'number';
    qtyIn.min = '0';
    qtyIn.value = row.qty;
    qtyTd.style.width = '78px';

    const rateTd = document.createElement('td');
    rateTd.className = 'num';
    const rateIn = document.createElement('input');
    rateIn.type = 'number';
    rateIn.min = '0';
    rateIn.value = row.rate;
    rateTd.style.width = '105px';

    const amtTd = document.createElement('td');
    amtTd.className = 'num amount-cell';
    amtTd.textContent = money(row.qty * row.rate);

    const recalc = () => {
      row.qty = Number(qtyIn.value) || 0;
      row.rate = Number(rateIn.value) || 0;
      amtTd.textContent = money(row.qty * row.rate);
      updateTotals();
      saveState();
    };
    qtyIn.addEventListener('input', recalc);
    rateIn.addEventListener('input', recalc);
    qtyTd.appendChild(qtyIn);
    rateTd.appendChild(rateIn);

    const delTd = document.createElement('td');
    delTd.className = 'no-print';
    const delBtn = document.createElement('button');
    delBtn.className = 'del-row';
    delBtn.textContent = '×';
    delBtn.addEventListener('click', () => {
      items = items.filter((item) => item.id !== row.id);
      saveState();
      render();
    });
    delTd.appendChild(delBtn);

    tr.append(descTd, qtyTd, rateTd, amtTd, delTd);
    tbody.appendChild(tr);
  });
  updateTotals();
}

document.getElementById('add-item').addEventListener('click', () => {
  items.push({ id: Date.now(), desc: 'New deliverable', qty: 1, rate: 100 });
  saveState();
  render();
});
document.getElementById('print-btn').addEventListener('click', () => window.print());
currencyEl.addEventListener('change', () => { saveState(); render(); });
taxRateEl.addEventListener('input', () => { updateTotals(); saveState(); });
[titleEl, invNumEl, clientEl, clientSubEl].forEach((el) => {
  if (el) el.addEventListener('input', saveState);
});

render();`,
    },
  },
];
