const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;

const capabilities = {
  memory: {
    tab: 'tab-memory', tag: 'YOUR PROJECT’S MEMORY', title: 'Your reasons stay attached to the work.',
    copy: 'Keep the current plan, the decision behind it and the background that shaped it together. Alfred gives every project a clear starting point, so you and your AI helper can pick up the thread without flattening the story into a task list.',
    features: [
      ['A clear starting point', 'shows what matters now and why it matters.'],
      ['Room to think', 'keeps today’s tasks separate from long-term decisions.'],
      ['From idea to plan', 'turns your rough thought into steps you can examine and build.'],
      ['Suggestions, not surprises', 'wait for your review before becoming project knowledge.']
    ],
    visual: `<div class="blueprint-title">PROJECT FILES <span>READY</span></div><div class="blueprint-tree"><div><b>01</b><span>hot.md<small>Where things stand</small></span><i>NOW</i></div><div><b>02</b><span>specs/<small>What we are building</small></span><i>PLAN</i></div><div><b>03</b><span>decisions/<small>What we agreed</small></span><i>DECIDED</i></div><div><b>04</b><span>memory/<small>Why we built it this way</small></span><i>BACKGROUND</i></div></div><div class="blueprint-note">READ <span>→</span> SUGGEST <span>→</span> YOU DECIDE</div>`
  },
  notes: {
    tab: 'tab-notes', tag: 'YOUR NOTES, YOUR FILES', title: 'A record you can think with—not just a pile of notes.',
    copy: 'Capture an idea, connect it to a decision and keep the source beside the claim. Every note is an ordinary text file on your computer: open it elsewhere, work offline, or take the whole folder with you.',
    features: [
      ['A comfortable editor', 'with live preview, quick formatting and a properties panel.'],
      ['Ideas that stay connected', 'through links, backlinks, outlines and a visual graph.'],
      ['Less repeated setup', 'with daily notes and reusable templates.'],
      ['Evidence beside the claim', 'so a useful note can carry sources, confidence and validity details.']
    ],
    visual: `<div class="notes-canvas"><div class="note-paper"><span class="mono">DECISION-004.MD</span><h4>Audio belongs to the listener.</h4><p>Store recordings on the listener’s device. No account is required to listen.</p><p>Related: [[local-first-storage]] · [[privacy-boundaries]]</p><div class="note-links"><span>3 LINKS BACK</span><span>ORDINARY TEXT FILE</span></div></div></div>`
  },
  agent: {
    tab: 'tab-agent', tag: 'AI WITH THE FULL PICTURE', title: 'AI helps. You remain the creator.',
    copy: 'Alfred connects your project memory to goose, the external AI engine that carries out technical work. It can follow multi-step tasks and split bigger jobs into smaller ones, while the purpose and important decisions remain yours.',
    features: [
      ['The project comes with the task', 'so AI begins with your purpose, current plan and earlier decisions.'],
      ['Help with bigger tasks', 'breaks multi-step work into manageable pieces.'],
      ['Your choice of AI service', 'includes Ollama for running models on your own computer.'],
      ['A safety check first', 'allows only six recognised providers when AI is going to use tools.']
    ],
    visual: `<div class="agent-canvas"><div class="agent-console"><div class="console-line"><span>PROJECT NOTES</span><b>current plan loaded</b></div><div class="console-line"><span>AI SERVICE</span><b>allowed</b></div><div class="console-line"><span>TASK</span><b>checked · preview ready</b></div><div class="console-line"><span>FILE CHANGE</span><b>waiting for your approval</b></div><div class="console-line"><span>FINAL SAY</span><b>yours</b></div></div></div>`
  },
  ground: {
    tab: 'tab-ground', tag: 'CONNECT OTHER TOOLS', title: 'The right context, not the whole haystack.',
    copy: 'Alfred can share the project notes a compatible AI tool actually needs. It gives them a controlled way in, limited to the folder you choose. Reading is allowed; changes need your approval.',
    features: [
      ['The useful background', 'lets other tools find your decisions and current plan without unrelated files.'],
      ['Changes need your yes', 'and Alfred checks that nothing else changed in the meantime.'],
      ['Only your chosen folder', 'is available; other files stay out of reach.'],
      ['Your edits win', 'if you change a note while an AI tool is working.']
    ],
    visual: `<div class="ground-canvas"><div class="ground-stack"><div>YOUR AI TOOL <span>CONNECTED</span></div><i>↓ direct local link</i><div>ALFRED <span>ONLY THIS PROJECT</span></div><i>↓ read / ask to change</i><div>YOUR NOTES <span>THE SHARED STORY</span></div></div></div>`
  },
  safety: {
    tab: 'tab-safety', tag: 'CLEAR BOUNDARIES', title: 'The last word stays with you.',
    copy: 'See what AI wants to do before it happens. Alfred checks reusable instructions, asks before changes or commands, and keeps a record you can review. Initiative never becomes permission to act on its own.',
    features: [
      ['A preview first', 'shows what a reusable workflow would do.'],
      ['Permission before action', 'covers file changes and commands.'],
      ['A clear activity trail', 'helps you follow what happened across connected tools.'],
      ['Evidence with limits', 'shows what a finding is based on and what remains uncertain.']
    ],
    visual: `<div class="safety-canvas"><div class="safety-ledger"><div><i></i><span>Instructions checked</span><small>DONE</small></div><div><i></i><span>Project notes read</span><small>ALLOWED</small></div><div><i></i><span>File change</span><small>YOUR YES NEEDED</small></div><div><i></i><span>New AI suggestion</span><small>REVIEW</small></div><div><i></i><span>Activity sharing</span><small>OFF BY DEFAULT</small></div></div></div>`
  },
  sync: {
    tab: 'tab-sync', tag: 'SYNC IS YOUR CHOICE', title: 'Take your project with you. Share it only by choice.',
    copy: 'Alfred works on your computer without online sync. If you choose to sync through Nostr, private notes are encrypted before they leave. Your private keys stay in Windows’ credential store, and no sync service owns the project.',
    features: [
      ['Off unless you turn it on', 'so no sync service is required.'],
      ['Private notes stay private', 'with encryption before they leave your computer.'],
      ['Windows holds your keys', 'keeping them out of logs and note files.'],
      ['Public writing stays public', 'including published and draft articles, which are not encrypted.']
    ],
    visual: `<div class="sync-canvas"><div class="sync-orbit"><div class="sync-core">YOUR KEYS<br>STAY HERE</div><span class="sync-node one">PRIVATE NOTE<br>ENCRYPTED</span><span class="sync-node two">YOUR SYNC SERVICE</span><span class="sync-node three">YOUR OTHER DEVICE</span></div></div>`
  }
};

function selectCapability(key, focus = false) {
  const data = capabilities[key];
  if (!data) return;
  $$('.capability-tabs [role="tab"]').forEach((tab) => {
    const active = tab.dataset.capability === key;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    if (active && focus) tab.focus();
  });
  const panel = $('#panel-capability');
  panel.setAttribute('aria-labelledby', data.tab);
  panel.innerHTML = `<div class="capability-panel-copy"><span class="tag capability-tag">${data.tag}</span><h3>${data.title}</h3><p>${data.copy}</p><ul class="feature-list">${data.features.map(([title, body]) => `<li>${icon('check')}<span><strong>${title}</strong> ${body}</span></li>`).join('')}</ul></div><div class="capability-visual ${key}-visual" aria-hidden="true">${data.visual}</div>`;
}

$$('.capability-tabs [role="tab"]').forEach((tab, index, tabs) => {
  tab.addEventListener('click', () => selectCapability(tab.dataset.capability));
  tab.addEventListener('keydown', (event) => {
    let next;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % tabs.length;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + tabs.length) % tabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;
    if (next !== undefined) {
      event.preventDefault();
      selectCapability(tabs[next].dataset.capability, true);
      tabs[next].scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    }
  });
});

const componentTabs = $$('.component-tabs [role="tab"]');
const componentPanels = $$('.component-panel[role="tabpanel"]');
function selectComponent(key, focus = false) {
  const selected = componentTabs.find((tab) => tab.dataset.component === key);
  if (!selected) return;
  componentTabs.forEach((tab) => {
    const active = tab === selected;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    if (active && focus) tab.focus();
  });
  componentPanels.forEach((panel) => { panel.hidden = panel.id !== `panel-${key}`; });
}
if (componentTabs.length) {
  // Without JavaScript every source-rich panel remains visible and the tablist stays hidden.
  $('.component-tabs').hidden = false;
  selectComponent('core');
  componentTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectComponent(tab.dataset.component));
    tab.addEventListener('keydown', (event) => {
      let next;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % componentTabs.length;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + componentTabs.length) % componentTabs.length;
      if (event.key === 'Home') next = 0;
      if (event.key === 'End') next = componentTabs.length - 1;
      if (next !== undefined) {
        event.preventDefault();
        selectComponent(componentTabs[next].dataset.component, true);
        componentTabs[next].scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
      }
    });
  });
}

const menuButton = $('.menu-toggle');
const mobileNav = $('#mobile-nav');
function closeMenu() {
  menuButton.setAttribute('aria-expanded', 'false');
  menuButton.setAttribute('aria-label', 'Open menu');
  mobileNav.hidden = true;
}
menuButton.addEventListener('click', () => {
  const open = menuButton.getAttribute('aria-expanded') === 'true';
  menuButton.setAttribute('aria-expanded', String(!open));
  menuButton.setAttribute('aria-label', open ? 'Open menu' : 'Close menu');
  mobileNav.hidden = open;
});
$$('a', mobileNav).forEach((link) => link.addEventListener('click', closeMenu));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && menuButton.getAttribute('aria-expanded') === 'true') {
    closeMenu(); menuButton.focus();
  }
});
matchMedia('(min-width: 901px)').addEventListener('change', (event) => { if (event.matches) closeMenu(); });

$$('.theme-toggle').forEach((button) => {
  const syncLabel = () => {
    const dark = document.documentElement.dataset.theme === 'dark';
    button.setAttribute('aria-label', `Switch to ${dark ? 'light' : 'dark'} theme`);
  };
  syncLabel();
  button.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    $('meta[name="theme-color"]').content = next === 'dark' ? '#24272a' : '#f3efe5';
    try { localStorage.setItem('alfred-site-theme', next); } catch (_) {}
    syncLabel();
  });
});

let toastTimer;
function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 2800);
}

const permissionResult = $('#permission-result');
function resolvePermission(approved) {
  permissionResult.textContent = approved
    ? 'Approved for this example. No real file was changed.'
    : 'Denied for this example. No real file was changed.';
  permissionResult.className = `permission-result ${approved ? 'approved' : 'denied'}`;
  $('#approve-action').disabled = true;
  $('#deny-action').disabled = true;
  setTimeout(() => {
    $('#approve-action').disabled = false;
    $('#deny-action').disabled = false;
    permissionResult.textContent = 'Example reset. No action has been taken.';
    permissionResult.className = 'permission-result';
  }, 5000);
}
$('#approve-action').addEventListener('click', () => resolvePermission(true));
$('#deny-action').addEventListener('click', () => resolvePermission(false));

let setupUrl = $('[data-installer="exe"]').href;
async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
  const area = document.createElement('textarea');
  area.value = text; area.style.position = 'fixed'; area.style.opacity = '0';
  document.body.append(area); area.select();
  const copied = document.execCommand('copy'); area.remove();
  if (!copied) throw new Error('Copy unavailable');
}
$('#copy-download').addEventListener('click', async () => {
  try { await copyText(setupUrl); showToast('Setup download link copied.'); }
  catch (_) { showToast('Copy was unavailable. Use the setup.exe download instead.'); }
});

// Installer targets are intentionally static: no API call, tracking request or rate-limit
// failure can interrupt the primary download path. Update them from the official release lane.
document.documentElement.dataset.release = 'verified-static';
