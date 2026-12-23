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

  $('#exportData').onclick = () => {
    const data = { app: 'techflow', version: 1, exportedAt: new Date().toISOString(), services: state.services, punches: state.punches, settings: localSettings() };
    const name = `techflow-backup-${localToday()}.json`, json = JSON.stringify(data, null, 2);
    if (window.TechFlowAndroid) return TechFlowAndroid.salvar(name, json); // aplicativo Android (pasta android/)
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  $('#importData').onclick = () => $('#importFile').click();
  $('#importFile').onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text()), items = readBackup(data);
      const { added, updated, done } = cloud.merge(items);
      done.catch(() => {});
      if (!cloud.ready) return;
      cloud.mergePunches(data.punches).catch(() => {});
      const extra = missingSettings(cleanSettings(data.settings), localSettings());
      if (Object.keys(extra).length) saveSettings(extra);
      toast(`Backup restaurado: ${added} novo(s), ${updated} atualizado(s).`);
    } catch (err) {
      console.error(err);
      toast('Não foi possível restaurar: arquivo de backup inválido.');
    }
  };

  // Aceita somente campos conhecidos; o identificador é o uid.
  function readBackup(data) {
    if (data?.app !== 'techflow' || !Array.isArray(data.services)) throw new Error('Formato desconhecido');
    const text = ['uid', 'clientName', 'phone', 'anydesk', 'equipment', 'model', 'defect', 'serviceDescription', 'parts',
      'payment', 'status', 'entryDate', 'deliveryDate', 'dueDate'];
    const statuses = ['Em andamento', 'Aguardando peça', 'Concluído', 'Entregue'];
    return data.services.map(s => {
      const x = Object.fromEntries(text.map(k => [k, String(s[k] ?? '')]));
      x.amount = Number(s.amount) || 0;
      if (hasCost(s)) x.cost = Number(s.cost);
      x.updatedAt = Number(s.updatedAt) || 0;
      x.createdAt = Number(s.createdAt) || Number(s.id) || 0;
      if (!/^[\w-]{1,64}$/.test(x.uid) || !x.clientName || !statuses.includes(x.status)) throw new Error('Serviço inválido');
      return x;
    });
  }
});
