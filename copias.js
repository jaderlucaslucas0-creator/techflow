// Backup automático: uma cópia por dia dos serviços, guardada neste aparelho (as 30 mais recentes).
// Serve para recuperar serviços excluídos por engano; a nuvem já cobre a perda do aparelho.
document.addEventListener('DOMContentLoaded', () => {
  const KEEP = 30, info = $('#copyInfo'), list = $('#copyList');
  const open = () => new Promise((ok, no) => {
    const r = indexedDB.open('techflow-copias', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('copias', { keyPath: 'chave' });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  const run = async (mode, action) => {
    const db = await open();
    try {
      return await new Promise((ok, no) => {
        const t = db.transaction('copias', mode), r = action(t.objectStore('copias'));
        t.oncomplete = () => ok(r.result);
        t.onerror = t.onabort = () => no(t.error);
      });
    } finally { db.close(); }
  };
  const all = async () => (await run('readonly', s => s.getAll())).sort((a, b) => b.feitaEm - a.feitaEm);
  const when = ms => new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

  async function show() {
    const copies = await all();
    list.replaceChildren(...copies.map(c => new Option(`${when(c.feitaEm)} · ${c.servicos.length} serviço(s)`, c.chave)));
    $('#copyBox').hidden = !copies.length;
    info.textContent = copies.length ? `Última cópia: ${when(copies[0].feitaEm)}.` : 'A primeira cópia é feita quando houver serviços cadastrados.';
  }

  // Guarda como estava na primeira sincronização do dia; não é regravada depois.
  let last = '', busy = false;
  async function daily() {
    const chave = `${localToday()}|${cloud.code}`;
    if (busy || last === chave || !state.services.length) return;
    busy = true;
    try {
      const copies = await all();
      if (!copies.some(c => c.chave === chave)) {
        const copy = { chave, feitaEm: Date.now(), servicos: state.services };
        await run('readwrite', s => {
          copies.slice(KEEP - 1).forEach(c => s.delete(c.chave));
          return s.put(copy);
        });
      }
      last = chave;
      await show();
    } catch (err) {
      console.error(err);
      info.textContent = 'Não foi possível fazer a cópia automática neste aparelho.';
    } finally { busy = false; }
  }

  $('#copyRestore').onclick = async () => {
    const copy = (await all()).find(c => c.chave === list.value);
    if (!copy) return;
    const current = new Set(state.services.map(x => x.id));
    const missing = copy.servicos.filter(x => !current.has(x.id));
    if (!missing.length) return toast('Nada para recuperar: todos os serviços dessa cópia ainda existem.');
    const names = missing.slice(0, 5).map(x => x.clientName).join(', ') + (missing.length > 5 ? '…' : '');
    if (!confirm(`Trazer de volta ${missing.length} serviço(s) excluído(s)?\n${names}`)) return;
    const { added, done } = cloud.merge(missing);
    done.catch(() => {});
    if (added) toast(`${added} serviço(s) recuperado(s).`);
  };
  window.addEventListener('techflow-sincronizado', daily);
  show().catch(err => { console.error(err); info.textContent = 'Este navegador não permite cópias automáticas.'; });
});
