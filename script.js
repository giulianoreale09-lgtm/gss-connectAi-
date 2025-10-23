// GSS Connect (iOS 26 Edition) — Frontend + OpenAI integration
// Data keys
const LS = {
  TODOS: 'gss_todos_v1',
  PROFILE: 'gss_profile_v1',
  SCHEDULE: 'gss_schedule_v1',
  API_KEY: 'gss_api_key_v1',
  THEME: 'gss_theme_v1'
};

// Tab navigation
const tabs = document.querySelectorAll('.tabbar .tab');
const pages = document.querySelectorAll('.page');
tabs.forEach(btn => {
  btn.addEventListener('click', () => {
    tabs.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const id = btn.dataset.page;
    pages.forEach(p => p.classList.remove('active'));
    document.getElementById(id).classList.add('active');
  });
});

// Theme
const themeToggle = document.getElementById('theme-toggle');
const applyTheme = (mode) => {
  document.documentElement.setAttribute('data-theme', mode === 'dark' ? 'dark' : 'light');
  localStorage.setItem(LS.THEME, mode);
  if (themeToggle) themeToggle.checked = mode === 'dark';
};
applyTheme(localStorage.getItem(LS.THEME) || 'light');
if (themeToggle) {
  themeToggle.addEventListener('change', () => applyTheme(themeToggle.checked ? 'dark' : 'light'));
}

// PWA install
let deferredPrompt;
const installBtn = document.getElementById('installBtn');
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  installBtn.hidden = false;
});
installBtn?.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  installBtn.hidden = true;
});

// Profile
const nameInput = document.getElementById('profile-name');
const classInput = document.getElementById('profile-class');
const saveProfileBtn = document.getElementById('save-profile');
const storedProfile = JSON.parse(localStorage.getItem(LS.PROFILE) || '{}');
if (storedProfile.name) nameInput.value = storedProfile.name;
if (storedProfile.class) classInput.value = storedProfile.class;
document.getElementById('profile')?.addEventListener('change', () => {
  const data = { name: nameInput.value.trim(), class: classInput.value.trim() };
  localStorage.setItem(LS.PROFILE, JSON.stringify(data));
});

// API Key handling
const apiKeyInput = document.getElementById('api-key');
const saveKeyBtn = document.getElementById('save-key');
const checkKeyBtn = document.getElementById('check-key');
const toggleKeyBtn = document.getElementById('toggle-key');
apiKeyInput.value = localStorage.getItem(LS.API_KEY) || '';
saveKeyBtn?.addEventListener('click', () => {
  localStorage.setItem(LS.API_KEY, apiKeyInput.value.trim());
  alert('API‑Key gespeichert (nur lokal).');
});
toggleKeyBtn?.addEventListener('click', () => {
  apiKeyInput.type = apiKeyInput.type === 'password' ? 'text' : 'password';
});
checkKeyBtn?.addEventListener('click', async () => {
  const ok = await testOpenAIKey();
  alert(ok ? '✅ Verbindung ok.' : '❌ Key ungültig oder Netzwerkproblem.');
});

async function testOpenAIKey() {
  try {
    const key = localStorage.getItem(LS.API_KEY);
    if (!key) return false;
    // light ping (list models is often restricted; use a tiny completion)
    const resp = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${key}`
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [{ role: 'system', content: 'ping' }, { role: 'user', content: 'ping' }],
        max_tokens: 2
      })
    });
    return resp.ok;
  } catch (e) {
    return false;
  }
}

// Chat
const chatWindow = document.getElementById('chat-window');
const userInput = document.getElementById('userInput');
const sendBtn = document.getElementById('sendBtn');

function addMsg(text, who = 'bot') {
  const div = document.createElement('div');
  div.className = 'msg ' + (who === 'user' ? 'user' : 'bot');
  div.textContent = text;
  chatWindow.appendChild(div);
  chatWindow.scrollTop = chatWindow.scrollHeight;
}

document.querySelectorAll('.chip').forEach(chip => {
  chip.addEventListener('click', () => {
    userInput.value = chip.getAttribute('data-suggest');
    userInput.focus();
  });
});

sendBtn?.addEventListener('click', onSend);
userInput?.addEventListener('keydown', (e) => { if (e.key === 'Enter') onSend(); });

async function onSend() {
  const text = userInput.value.trim();
  if (!text) return;
  userInput.value = '';
  addMsg(text, 'user');
  const thinking = '…';
  const loaderEl = document.createElement('div');
  loaderEl.className = 'msg bot';
  loaderEl.textContent = 'Denke ' + thinking;
  chatWindow.appendChild(loaderEl);
  chatWindow.scrollTop = chatWindow.scrollHeight;

  try {
    const reply = await askOpenAI(text);
    loaderEl.remove();
    addMsg(reply || 'Ich konnte leider nichts erzeugen.', 'bot');
  } catch (err) {
    loaderEl.remove();
    addMsg('Fehler: ' + (err?.message || 'Bitte API‑Key prüfen oder später erneut versuchen.'), 'bot');
  }
}

async function askOpenAI(prompt) {
  const key = localStorage.getItem(LS.API_KEY);
  if (!key) throw new Error('Kein OpenAI‑Key gesetzt (Profil > API‑Key).');
  const profile = JSON.parse(localStorage.getItem(LS.PROFILE) || '{}');
  const system = `Du bist SmartSchool, ein hilfsbereiter Schul‑Assistent für ${profile.name || 'Schüler'} der Klasse ${profile.class || '?'}.
Antworten: deutsch, klar, kompakt, Schritt‑für‑Schritt bei Rechenwegen. Wenn möglich, gebe kurze Beispiele.
Themen: Mathe (Potenzen, Mitternachtsformel, etc.), Sprachen (Vokabeln, Grammatik), Naturwissenschaften, Geschichte, Erdkunde.
Wenn nach Zusammenfassung oder Quiz gefragt wird, liefere exakt passende Formate.`;

  const body = {
    model: 'gpt-4o',
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: prompt }
    ],
    temperature: 0.2,
    max_tokens: 800
  };

  const resp = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${key}`
    },
    body: JSON.stringify(body)
  });
  if (!resp.ok) {
    const t = await resp.text();
    throw new Error('OpenAI‑Fehler: ' + t);
  }
  const data = await resp.json();
  return data.choices?.[0]?.message?.content?.trim();
}

// Lern‑Tools
const learnInput = document.getElementById('learn-input');
const learnOutput = document.getElementById('learn-output');
document.getElementById('summarize-btn')?.addEventListener('click', async () => {
  const text = learnInput.value.trim();
  if (!text) return (learnOutput.textContent = 'Bitte Text eingeben.');
  learnOutput.textContent = 'Arbeite …';
  try {
    const res = await askOpenAI(`Fasse folgenden Text in 5–7 Bulletpoints zusammen und markiere Schlüsselbegriffe **fett**:

${text}`);
    learnOutput.innerHTML = res.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br />');
  } catch (e) {
    learnOutput.textContent = e.message;
  }
});
document.getElementById('quiz-btn')?.addEventListener('click', async () => {
  const text = learnInput.value.trim();
  learnOutput.textContent = 'Erstelle Quiz …';
  try {
    const res = await askOpenAI(`Erstelle 5 Quizfragen (Multiple Choice, A–D) mit Lösungen zu folgendem Inhalt:

${text || 'Thema: Potenzgesetze Klasse 10'}
Format:
1) Frage
A)
B)
C)
D)
Lösung: X
…`);
    learnOutput.textContent = res;
  } catch (e) {
    learnOutput.textContent = e.message;
  }
});

// Todos (Hausaufgaben)
const todoListEl = document.getElementById('todo-list');
const todoInput = document.getElementById('todo-input');
const addTodoBtn = document.getElementById('add-todo');
let todos = JSON.parse(localStorage.getItem(LS.TODOS) || '[]');
function renderTodos() {
  todoListEl.innerHTML = '';
  if (!todos.length) {
    const li = document.createElement('li');
    li.className = 'tiny';
    li.textContent = 'Keine Aufgaben. 🎉';
    todoListEl.appendChild(li);
    return;
  }
  todos.forEach((t, idx) => {
    const li = document.createElement('li');
    li.className = 'todo-item glass';
    const cb = document.createElement('input');
    cb.type = 'checkbox'; cb.checked = !!t.done;
    cb.addEventListener('change', () => { t.done = cb.checked; saveTodos(); });
    const txt = document.createElement('div');
    txt.textContent = t.text;
    if (t.done) txt.style.opacity = .55;
    const del = document.createElement('button');
    del.className = 'ghost small'; del.textContent = '✕';
    del.addEventListener('click', () => { todos.splice(idx,1); saveTodos(); });
    li.append(cb, txt, del);
    todoListEl.appendChild(li);
  });
}
function saveTodos() { localStorage.setItem(LS.TODOS, JSON.stringify(todos)); renderTodos(); }
addTodoBtn?.addEventListener('click', () => {
  const val = todoInput.value.trim();
  if (!val) return;
  todos.push({ text: val, done: false });
  todoInput.value = '';
  saveTodos();
});
renderTodos();

// Schedule grid (6x7 -> header + 8 Stunden)
const scheduleGrid = document.getElementById('schedule-grid');
const HOURS = ['1', '2', '3', '4', '5', '6', '7', '8'];
const DAYS = ['Mo','Di','Mi','Do','Fr'];
let schedule = JSON.parse(localStorage.getItem(LS.SCHEDULE) || '[]');
if (!schedule.length) {
  schedule = HOURS.map(() => Array(5).fill(''));
}
function renderSchedule() {
  scheduleGrid.innerHTML = '';
  HOURS.forEach((h, r) => {
    const row = document.createElement('div');
    row.className = 'grid-row';
    const hourCell = document.createElement('div');
    hourCell.textContent = h + '.';
    row.appendChild(hourCell);
    DAYS.forEach((_, c) => {
      const cell = document.createElement('div');
      cell.className = 'grid-cell';
      cell.contentEditable = 'true';
      cell.textContent = schedule[r][c] || '';
      cell.addEventListener('input', () => {
        schedule[r][c] = cell.textContent.trim();
        localStorage.setItem(LS.SCHEDULE, JSON.stringify(schedule));
      });
      row.appendChild(cell);
    });
    scheduleGrid.appendChild(row);
  });
}
renderSchedule();

// Basic welcome bot message
addMsg('Hi! Ich bin dein Schul‑Assistent. Frag mich z. B.:\n• Erkläre Potenzgesetze\n• Rechne: (2/3)^‑2 * 9\n• Erstelle einen Lernplan für Englisch', 'bot');
