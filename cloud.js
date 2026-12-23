// Sincronização entre aparelhos pelo Firestore, sem login.
// Os serviços ficam em oficinas/{código}/servicos. O código é secreto (128 bits aleatórios): quem o tem acessa os dados.
// O Firestore guarda uma cópia no aparelho: funciona sem internet e envia as mudanças quando a conexão volta.
// A configuração abaixo é pública por natureza; as regras estão em firestore.rules.
const FIREBASE_SDK = 'https://www.gstatic.com/firebasejs/13.5.1';
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyA22jyZIKOHXdmWCa5bT1Otuh8ioYDNerU',
  authDomain: 'techflow-ac03f.firebaseapp.com',
  projectId: 'techflow-ac03f',
  storageBucket: 'techflow-ac03f.firebasestorage.app',
  messagingSenderId: '353592673372',
  appId: '1:353592673372:web:2fd747a9dd401282b7d299'
};
const CODE_KEY = 'techflow-code';
const TEXT_FIELDS = ['clientName', 'equipment', 'model', 'defect', 'serviceDescription', 'parts', 'payment', 'status', 'entryDate', 'deliveryDate'];
const parseCode = text => (String(text).toLowerCase().replace(/[\s-]/g, '').match(/(?:^|codigo=)([0-9a-f]{32})$/) || [])[1];

const cloud = {
  ready: false,
  code: null,
  // As gravações não esperam o servidor: valem na hora no aparelho e sobem quando houver internet.
  save(x) {
    if (!this._check()) return false;
    this._write(b => b.set(this._doc(x.id), this._data(x))).catch(() => {});
    return true;
  },
  remove(id) {
    if (!this._check()) return false;
    this._write(b => b.delete(this._doc(id))).catch(() => {});
    return true;
  },
  // Junta registros de backup, de outro código ou do banco antigo; em caso de repetição fica o mais recente.
  merge(items, existing = state.services, code = this.code) {
    if (!this._check()) return { added: 0, updated: 0, done: Promise.reject(new Error('Sem conexão com o banco')) };
    const current = new Map(existing.map(x => [x.id, x]));
    let added = 0, updated = 0;
    const pending = items.filter(x => {
      const old = current.get(x.uid);
      if (old && old.updatedAt >= x.updatedAt) return false;
      old ? updated++ : added++;
      return true;
    });
    const commits = [];
    for (let i = 0; i < pending.length; i += 400) {
      const part = pending.slice(i, i + 400);
      commits.push(this._write(b => part.forEach(x => b.set(this._doc(x.uid, code), this._data(x)))));
    }
    return { added, updated, done: Promise.all(commits) };
  },
  // Grava só os horários recebidos, sem apagar os que outro aparelho registrou no mesmo dia.
  savePunch(day, times) {
    if (!this._check()) return false;
    this._write(b => b.set(this._punch(day), { ...times, updatedAt: Date.now() }, { merge: true })).catch(() => {});
    return true;
  },
  saveSettings(part) {
    if (!this._check()) return false;
    this._write(b => b.set(this._settings(), { ...part, updatedAt: Date.now() }, { mergeFields: [...Object.keys(part), 'updatedAt'] })).catch(() => {});
    return true;
  },
  // Junta pontos de backup ou de outro código: completa só os horários que faltam.
  mergePunches(days, existing = state.punches, code = this.code) {
    const missing = Object.entries(days || {}).filter(([day]) => /^\d{4}-\d{2}-\d{2}$/.test(day)).map(([day, p]) => {
      const now = cleanDay(existing[day]);
      return [day, Object.fromEntries(Object.entries(cleanDay(p)).filter(([k, t]) => t && !now[k]))];
    }).filter(([, times]) => Object.keys(times).length);
    const commits = [];
    for (let i = 0; i < missing.length; i += 400) {
      const part = missing.slice(i, i + 400);
      commits.push(this._write(b => part.forEach(([day, times]) => b.set(this._punch(day, code), { ...times, updatedAt: Date.now() }, { merge: true }))));
    }
    return Promise.all(commits);
  },
  _check() {
    if (!this.ready) toast('Nada foi salvo: o banco não carregou. Verifique a internet e abra o app de novo.');
    return this.ready;
  },
  _data(x) {
    return {
      ...Object.fromEntries(TEXT_FIELDS.map(k => [k, String(x[k] ?? '')])),
      ...(x.phone ? { phone: String(x.phone) } : {}),
      ...(anydeskId(x.anydesk) ? { anydesk: anydeskId(x.anydesk) } : {}),
      ...(x.dueDate ? { dueDate: String(x.dueDate) } : {}),
      ...(hasCost(x) ? { cost: Number(x.cost) } : {}),
      amount: Number(x.amount) || 0, updatedAt: Number(x.updatedAt) || 0, createdAt: Number(x.createdAt) || 0
    };
  }
};

document.addEventListener('DOMContentLoaded', async () => {
  // Restos da versão com login: as contas guardavam a senha sem proteção.
  localStorage.removeItem('techflow-accounts');
  localStorage.removeItem('techflow-auth');

  const setStatus = (text, ok) => $$('.sync-status').forEach(el => {
    el.textContent = text;
    el.parentElement.querySelector('.status-dot').classList.toggle('pending', !ok);
  });
  let F, db, stop = null, stopPunches = null, stopSettings = null, online = false;
  try {
    const [app, store] = await Promise.all(['app', 'firestore'].map(n => import(`${FIREBASE_SDK}/firebase-${n}.js`)));
    F = store;
    db = F.initializeFirestore(app.initializeApp(FIREBASE_CONFIG), { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  } catch (err) {
    console.error(err);
    setStatus('Banco não carregou: verifique a internet', false);
    return;
  }
  const services = code => F.collection(db, 'oficinas', code, 'servicos');
  const toService = d => ({ phone: '', anydesk: '', dueDate: '', ...d.data(), id: d.id, uid: d.id });
  cloud._doc = (id, code = cloud.code) => F.doc(db, 'oficinas', code, 'servicos', id);
  const punches = code => F.collection(db, 'oficinas', code, 'ponto');
  const toPunches = snap => Object.fromEntries(snap.docs.map(d => [d.id, d.data()]));
  cloud._punch = (day, code = cloud.code) => F.doc(db, 'oficinas', code, 'ponto', day);
  const settings = code => F.collection(db, 'oficinas', code, 'ajustes');
  cloud._settings = (code = cloud.code) => F.doc(db, 'oficinas', code, 'ajustes', 'loja');
  cloud._write = fill => {
    const batch = F.writeBatch(db);
    fill(batch);
    return batch.commit().catch(err => {
      console.error(err);
      toast('Não foi possível salvar na nuvem. Tente de novo.');
      throw err;
    });
  };
  cloud.ready = true;

  function connect(code) {
    stop?.();
    stopPunches?.();
    stopSettings?.();
    cloud.code = code;
    localStorage.setItem(CODE_KEY, code);
    $('#syncCode').value = code;
    state.services = [];
    state.punches = {};
    state.settings = null;
    render();
    renderPunches();
    setStatus('Conectando…', false);
    online = false;
    let first = true;
    stop = F.onSnapshot(services(code), { includeMetadataChanges: true }, snap => {
      if (first || snap.docChanges().length) {
        first = false;
        state.services = snap.docs.map(toService).sort((a, b) => b.createdAt - a.createdAt);
        render();
      }
      const { fromCache, hasPendingWrites } = snap.metadata;
      setStatus(fromCache ? 'Sem conexão: suas mudanças serão enviadas depois' : hasPendingWrites ? 'Enviando…' : 'Sincronizado', !fromCache && !hasPendingWrites);
      if (!fromCache && !online) sendOldServices().catch(console.error);
      online = !fromCache;
      if (online) window.dispatchEvent(new Event('techflow-sincronizado')); // copias.js
    }, err => {
      console.error(err);
      setStatus('Erro na sincronização', false);
    });
    stopPunches = F.onSnapshot(punches(code), { includeMetadataChanges: true }, snap => {
      state.punches = toPunches(snap);
      window.dispatchEvent(new CustomEvent('techflow-ponto', { detail: !snap.metadata.fromCache })); // ponto.js
    }, err => console.error('Ponto:', err));
    stopSettings = F.onSnapshot(settings(code), { includeMetadataChanges: true }, snap => {
      state.settings = snap.docs.find(d => d.id === 'loja')?.data() || null;
      window.dispatchEvent(new CustomEvent('techflow-ajustes', { detail: { data: state.settings, server: !snap.metadata.fromCache } })); // ajustes.js
    }, err => console.error('Ajustes:', err));
  }

  // Serviços da versão antiga, que ficavam só neste aparelho. A cópia antiga não é apagada.
  let sending = false;
  async function sendOldServices() {
    if (sending || localStorage.getItem('techflow-migrated')) return;
    sending = true;
    try {
      await ensureUids();
      const old = await legacyAll();
      if (old.length) {
        const { added, done } = cloud.merge(old.map(x => ({ ...x, createdAt: x.createdAt || x.id })));
        await done;
        toast(`${added} serviço(s) deste aparelho enviados para a nuvem.`);
      }
      localStorage.setItem('techflow-migrated', '1');
    } finally { sending = false; }
  }

  async function join(text) {
    const code = parseCode(text);
    if (!code) return toast('Código inválido. Copie o código completo do outro aparelho.');
    if (code === cloud.code) return toast('Este aparelho já usa esse código.');
    try {
      const [target, targetPunches] = await Promise.all([
        F.getDocsFromServer(services(code)).then(s => s.docs.map(toService)), F.getDocsFromServer(punches(code)).then(toPunches)]);
      if (!target.length && !confirm('Este código ainda não tem nenhum serviço. Confira se é o do outro aparelho. Conectar mesmo assim?')) return;
      const mine = state.services, myPunches = state.punches;
      if ((mine.length || Object.keys(myPunches).length) && !confirm(`Os ${mine.length} serviço(s) e o ponto deste aparelho serão juntados aos do outro. Continuar?`)) return;
      await cloud.merge(mine, target, code).done;
      await cloud.mergePunches(myPunches, targetPunches, code);
      connect(code);
      $('#joinCode').value = '';
      toast('Aparelho conectado.');
    } catch (err) {
      console.error(err);
      toast('Não foi possível conectar. Verifique a internet e tente de novo.');
    }
  }

  // Se o código vazar: move tudo para um código novo e esvazia o antigo.
  $('#newCode').onclick = async () => {
    if (!online) return toast('Conecte à internet para trocar o código.');
    if (!confirm('Criar um código novo? O atual deixa de funcionar e você terá que conectar os outros aparelhos de novo.')) return;
    const code = newUid(), old = cloud.code;
    const items = [...state.services.map(x => [id => cloud._doc(x.id, id), cloud._data(x)]), ...Object.entries(state.punches).map(([day, p]) => [id => cloud._punch(day, id), p]),
      ...(state.settings ? [[id => cloud._settings(id), state.settings]] : [])];
    try {
      for (let i = 0; i < items.length; i += 200) {
        await cloud._write(b => items.slice(i, i + 200).forEach(([ref, data]) => {
          b.set(ref(code), data);
          b.delete(ref(old));
        }));
      }
    } catch { return; }
    connect(code);
    toast('Código trocado. Conecte os outros aparelhos com o novo.');
  };
  $('#joinForm').onsubmit = e => { e.preventDefault(); join($('#joinCode').value); };
  $('#showCode').onclick = e => {
    const input = $('#syncCode'), show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    e.currentTarget.textContent = show ? 'Ocultar' : 'Mostrar';
  };
  const copy = async (text, message) => {
    if (await copyText(text)) return toast(message);
    $('#syncCode').type = 'text';
    $('#syncCode').select();
    toast('Copie o código selecionado.');
  };
  $('#copyCode').onclick = () => copy(cloud.code, 'Código copiado.');
  // O código vai depois do #, parte do endereço que o navegador não envia ao site.
  $('#copyLink').onclick = () => copy('https://jaderlucaslucas0-creator.github.io/techflow/#codigo=' + cloud.code, 'Link copiado. Abra-o no outro aparelho.');

  connect(parseCode(localStorage.getItem(CODE_KEY) || '') || newUid());
  const openLink = () => {
    if (pin.locked || !location.hash.startsWith('#codigo=')) return; // bloqueado: espera o PIN
    const link = location.hash;
    history.replaceState(null, '', location.pathname);
    if (parseCode(link) !== cloud.code && confirm('Conectar este aparelho ao código do link?')) join(link);
  };
  window.addEventListener('hashchange', openLink);
  window.addEventListener('techflow-destravado', openLink);
  openLink();
});
