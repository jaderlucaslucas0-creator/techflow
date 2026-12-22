// Instalação do app e backup dos dados. Usa as funções de app.js.
document.addEventListener('DOMContentLoaded', () => {
  const installBtn = $('#installBtn'), iosHint = $('#iosHint');
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  let installPrompt = null;

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(err => console.error('Service worker:', err));
  }
  // Pede ao navegador para não apagar os dados quando faltar espaço.
  navigator.storage?.persist?.().catch(() => {});

  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    installPrompt = e;
    installBtn.hidden = false;
  });
  window.addEventListener('appinstalled', () => { installBtn.hidden = true; });
  installBtn.onclick = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt = null;
    installBtn.hidden = true;
  };
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  iosHint.hidden = !isIOS || standalone;

  $('#exportData').onclick = async () => {
    const data = { app: 'techflow', version: 1, exportedAt: new Date().toISOString(), services: await dbAll() };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `techflow-backup-${localToday()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  $('#importData').onclick = () => $('#importFile').click();
  $('#importFile').onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const items = readBackup(JSON.parse(await file.text()));
      const current = new Map((await dbAll()).map(x => [x.uid, x]));
      let added = 0, updated = 0;
      for (const x of items) {
        const old = current.get(x.uid);
        if (old && old.updatedAt >= x.updatedAt) continue;
        if (old) { x.id = old.id; updated++; } else added++;
        x.id = await dbPut(x);
        current.set(x.uid, x);
      }
      await refresh();
      toast(`Backup restaurado: ${added} novo(s), ${updated} atualizado(s).`);
    } catch (err) {
      console.error(err);
      toast('Não foi possível restaurar: arquivo de backup inválido.');
    }
  };

  // Aceita somente campos conhecidos; o id local é sempre descartado.
  function readBackup(data) {
    if (data?.app !== 'techflow' || !Array.isArray(data.services)) throw new Error('Formato desconhecido');
    const text = ['uid', 'clientName', 'equipment', 'model', 'defect', 'serviceDescription', 'parts',
      'payment', 'status', 'entryDate', 'deliveryDate'];
    const statuses = ['Em andamento', 'Aguardando peça', 'Concluído', 'Entregue'];
    return data.services.map(s => {
      const x = Object.fromEntries(text.map(k => [k, String(s[k] ?? '')]));
      x.amount = Number(s.amount) || 0;
      x.updatedAt = Number(s.updatedAt) || 0;
      if (!x.uid || !x.clientName || !statuses.includes(x.status)) throw new Error('Serviço inválido');
      return x;
    });
  }
});
