// Registro de ponto. Um documento por dia em oficinas/{código}/ponto/{AAAA-MM-DD}, sincronizado por cloud.js.
// Os horários são os do relógio do aparelho.
const PUNCHES = { in1: 'Chegada de manhã', out1: 'Saída para o almoço', in2: 'Chegada à tarde', out2: 'Saída à tarde' };
const PUNCH_KEYS = Object.keys(PUNCHES);
const PUNCH_ASK = 'techflow-ponto-perguntar', PUNCH_LATER = 'techflow-ponto-depois';
const minutes = t => t.slice(0, 2) * 60 + Number(t.slice(3));
const hours = m => `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;
const nowTime = () => new Date().toTimeString().slice(0, 5);

// Só os campos conhecidos e válidos de um dia.
const cleanDay = p => Object.fromEntries(PUNCH_KEYS.map(k => [k, /^([01]\d|2[0-3]):[0-5]\d$/.test(p?.[k]) ? p[k] : '']));

// Soma os pares completos. Sem almoço registrado, conta direto da chegada à saída.
function dayTotal(p) {
  const d = cleanDay(p), pair = (a, b) => d[a] && d[b] ? Math.max(0, minutes(d[b]) - minutes(d[a])) : 0;
  if (d.in1 && d.out2 && !d.out1 && !d.in2) return { minutes: pair('in1', 'out2'), complete: true };
  return { minutes: pair('in1', 'out1') + pair('in2', 'out2'), complete: !!d.in1 === !!d.out1 && !!d.in2 === !!d.out2 };
}
// Próximo horário provável, pela sequência do dia e pela hora.
function nextPunch(p, time = nowTime()) {
  const d = cleanDay(p), last = PUNCH_KEYS.findLastIndex(k => d[k]), at = minutes(time);
  if (last === 3) return null;
  if (last === -1) return at < 720 ? 'in1' : 'in2';
  if (last === 0) return at < 900 ? 'out1' : 'out2';
  return PUNCH_KEYS[last + 1];
}
// Ao abrir o app, só pergunta perto da hora de cada horário, para não incomodar o dia todo.
function shouldAsk(p, time = nowTime()) {
  const next = nextPunch(p, time), at = minutes(time), d = cleanDay(p);
  if (!next) return false;
  if (!PUNCH_KEYS.some(k => d[k])) return at >= 300 && at < 1080; // chegada: das 5h às 18h
  if (next === 'out1') return at >= 660;
  if (next === 'in2') return !d.out1 || at - minutes(d.out1) >= 20;
  if (next === 'out2') return at >= 960;
  return true;
}

function renderPunches() {
  const today = localToday(), d = cleanDay(state.punches[today]), sum = dayTotal(d), next = nextPunch(d);
  $('#punchToday').innerHTML = PUNCH_KEYS.map(k => `<div class="${d[k] ? 'done' : ''}"><span>${PUNCHES[k]}</span><strong>${d[k] || '--:--'}</strong></div>`).join('');
  $('#punchSum').textContent = sum.minutes ? `Trabalhado hoje: ${hours(sum.minutes)}${sum.complete ? '' : ' até agora'}` : 'Nenhum período completo hoje.';
  $('#punchOpen').hidden = !next;

  const month = $('#punchMonth').value || today.slice(0, 7);
  const days = Object.keys(state.punches).filter(k => k.startsWith(month) && PUNCH_KEYS.some(p => cleanDay(state.punches[k])[p])).sort().reverse();
  const totals = days.map(k => dayTotal(state.punches[k]));
  $('#punchMonthSum').textContent = hours(totals.reduce((s, t) => s + t.minutes, 0));
  const missing = totals.filter((t, i) => !t.complete && days[i] !== today).length;
  $('#punchMonthInfo').textContent = `${days.length} dia(s) com ponto` + (missing ? ` · ${missing} incompleto(s), toque em ✎ para corrigir` : '');
  $('#punchTable').innerHTML = days.map((k, i) => {
    const p = cleanDay(state.punches[k]);
    return `<div class="punch-day"><div><strong>${punchDate(k)}</strong><span>${PUNCH_KEYS.map(f => p[f] || '--:--').join(' · ')}</span></div><b class="${totals[i].complete ? '' : 'pay-due'}">${totals[i].complete ? hours(totals[i].minutes) : 'Incompleto'}</b><button type="button" class="icon-btn" data-day="${k}" title="Corrigir" aria-label="Corrigir ${fmtDate(k)}">✎</button></div>`;
  }).join('') || '<p class="data-text">Nenhum ponto neste mês.</p>';
}
const punchDate = k => new Date(k + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });

function openPunch() {
  const d = cleanDay(state.punches[localToday()]), next = nextPunch(d);
  if (!next) return toast('O ponto de hoje já está completo.');
  $('#punchClock').textContent = nowTime();
  $('#punchRows').innerHTML = PUNCH_KEYS.map(k => d[k] ? `<div class="punch-done"><span>${PUNCHES[k]}</span><strong>${d[k]}</strong></div>`
    : `<button type="button" class="${k === next ? 'primary-btn' : 'secondary-btn'}" data-punch="${k}">Registrar ${PUNCHES[k].toLowerCase()}</button>`).join('');
  $('#punchModal').classList.add('open');
}
const closePunch = () => $('#punchModal').classList.remove('open');

function askPunch() {
  if (!punchReady || pin.locked || document.hidden || localStorage.getItem(PUNCH_ASK) === 'nao' || $('.modal.open') || $('#serviceId').value || $('#clientName').value) return;
  const day = localToday(), p = state.punches[day];
  if (!shouldAsk(p)) return;
  // "Agora não" adia a mesma pergunta por 30 minutos.
  let later = {};
  try { later = JSON.parse(localStorage.getItem(PUNCH_LATER)) || {}; } catch { /* pergunta de novo */ }
  if (later.what === `${day} ${nextPunch(p)}` && Math.abs(Date.now() - later.at) < 30 * 60000) return;
  openPunch();
}
let punchReady = false;

function punchSheet(month) {
  const [year, m] = month.split('-').map(Number), count = new Date(year, m, 0).getDate();
  let sum = 0;
  const rows = Array.from({ length: count }, (_, i) => {
    const k = `${month}-${String(i + 1).padStart(2, '0')}`, p = cleanDay(state.punches[k]), t = dayTotal(p), any = PUNCH_KEYS.some(f => p[f]);
    sum += t.minutes;
    return `<tr><td>${punchDate(k)}</td>${PUNCH_KEYS.map(f => `<td>${p[f]}</td>`).join('')}<td>${!any ? '' : t.complete ? hours(t.minutes) : 'Incompleto'}</td></tr>`;
  }).join('');
  return `<header><div><h1>${esc(shopData().shopName || 'TechFlow')}</h1><p>Registro de ponto</p></div><div class="receipt-number"><h2>${String(m).padStart(2, '0')}/${year}</h2><p>Emitido em ${new Date().toLocaleDateString('pt-BR')}</p></div></header>
    <table class="punch-sheet"><tr><th>Dia</th>${PUNCH_KEYS.map(k => `<th>${PUNCHES[k]}</th>`).join('')}<th>Total</th></tr>${rows}</table>
    <div class="receipt-total"><span>Total do mês</span><strong>${hours(sum)}</strong></div>`;
}

document.addEventListener('DOMContentLoaded', () => {
  $('#punchMonth').value = localToday().slice(0, 7);
  $('#punchMonth').addEventListener('input', renderPunches);
  $('#punchOpen').onclick = openPunch;
  $('#punchRows').onclick = e => {
    const key = e.target.dataset.punch;
    if (!key) return;
    const day = localToday();
    if (cleanDay(state.punches[day])[key]) { closePunch(); return toast('Esse horário já foi registrado.'); } // batido em outro aparelho
    const time = nowTime();
    if (!cloud.savePunch(day, { [key]: time })) return;
    closePunch();
    toast(`${PUNCHES[key]}: ${time}.`);
  };
  $('#punchLater').onclick = () => {
    const day = localToday();
    localStorage.setItem(PUNCH_LATER, JSON.stringify({ what: `${day} ${nextPunch(state.punches[day])}`, at: Date.now() }));
    closePunch();
  };

  // Corrigir ou lançar um dia esquecido.
  const form = $('#punchForm'), fields = PUNCH_KEYS.map(k => $('#edit-' + k));
  const load = day => {
    const d = cleanDay(state.punches[day]);
    $('#punchDay').value = day;
    PUNCH_KEYS.forEach((k, i) => { fields[i].value = d[k]; });
  };
  const close = () => { form.hidden = true; form.reset(); };
  const show = day => { load(day); form.hidden = false; form.scrollIntoView({ block: 'center' }); };
  $('#punchDay').max = localToday();
  $('#punchDay').onchange = e => { if (e.target.value) load(e.target.value); };
  $('#punchEdit').onclick = () => show(localToday());
  $('#punchCancel').onclick = close;
  $('#punchTable').onclick = e => { if (e.target.dataset.day) show(e.target.dataset.day); };
  form.onsubmit = e => {
    e.preventDefault();
    const filled = fields.map(f => f.value).filter(Boolean);
    if (filled.some((t, i) => i && t <= filled[i - 1])) return toast('Confira os horários: cada um precisa ser depois do anterior.');
    if (!cloud.savePunch($('#punchDay').value, Object.fromEntries(PUNCH_KEYS.map((k, i) => [k, fields[i].value])))) return;
    close();
    toast('Ponto corrigido.');
  };
  $('#punchPrint').onclick = () => {
    const month = $('#punchMonth').value || localToday().slice(0, 7);
    printPaper(punchSheet(month), `Ponto ${month}`);
  };

  const ask = $('#punchAsk');
  ask.checked = localStorage.getItem(PUNCH_ASK) !== 'nao';
  ask.onchange = () => localStorage.setItem(PUNCH_ASK, ask.checked ? 'sim' : 'nao');

  // Espera a nuvem dizer o que já foi batido em outro aparelho; sem internet, pergunta depois de alguns segundos.
  const ready = () => { if (!punchReady && cloud.ready) { punchReady = true; askPunch(); } };
  window.addEventListener('techflow-ponto', e => {
    renderPunches();
    if ($('#punchModal').classList.contains('open')) nextPunch(state.punches[localToday()]) ? openPunch() : closePunch();
    if (e.detail) ready();
  });
  setTimeout(ready, 6000);
  window.addEventListener('techflow-destravado', askPunch);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { $('#punchDay').max = localToday(); renderPunches(); askPunch(); } });
  renderPunches();
});
