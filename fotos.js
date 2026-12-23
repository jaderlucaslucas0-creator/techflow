// Fotos do equipamento: como chegou (antes) e como ficou (depois).
// Ficam na nuvem, em oficinas/{código}/fotos/{serviço}_{antes|depois}, e aparecem em todos os aparelhos.
// Não entram no arquivo de backup.
const PHOTO_LIMIT = 400000; // tamanho máximo do texto da imagem; o banco aceita até 1 MB por registro
// Até a versão 1.16 as fotos ficavam só no aparelho, neste IndexedDB. Hoje serve para enviar as antigas (sendOldPhotos).
const oldPhotos = {
  async _run(mode, action) {
    const db = await new Promise((ok, no) => {
      const r = indexedDB.open('techflow-fotos', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('fotos');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
    try {
      return await new Promise((ok, no) => {
        const t = db.transaction('fotos', mode), r = action(t.objectStore('fotos'));
        t.oncomplete = () => ok(r.result);
        t.onerror = t.onabort = () => no(t.error);
      });
    } finally { db.close(); }
  },
  keys() { return this._run('readonly', s => s.getAllKeys()); },
  get(key) { return this._run('readonly', s => s.get(key)); },
  remove(key) { return this._run('readwrite', s => s.delete(key)); },
  rename(key, name, image) { return this._run('readwrite', s => { s.put(image, name); return s.delete(key); }); },
  async pair(id) {
    try { return { antes: await this.get(`${id}|antes`), depois: await this.get(`${id}|depois`) }; }
    catch (err) { console.warn('Fotos deste aparelho:', err); return {}; }
  }
};

// Corrige a rotação e diminui a foto até caber no banco.
async function shrinkPhoto(file) {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' }), canvas = document.createElement('canvas');
  let image;
  for (const [size, quality] of [[1280, .78], [1280, .6], [1024, .6], [800, .5]]) {
    const scale = Math.min(1, size / Math.max(picture.width, picture.height)), paint = canvas.getContext('2d');
    canvas.width = Math.max(1, Math.round(picture.width * scale));
    canvas.height = Math.max(1, Math.round(picture.height * scale));
    paint.fillStyle = '#fff';
    paint.fillRect(0, 0, canvas.width, canvas.height);
    paint.drawImage(picture, 0, 0, canvas.width, canvas.height);
    image = canvas.toDataURL('image/jpeg', quality);
    if (image.length <= PHOTO_LIMIT) break;
  }
  picture.close();
  return image;
}
const photoError = err => {
  console.warn('Foto:', err);
  toast('Não foi possível usar esta foto. Tente outra.');
};

// Parte do detalhe e da edição do serviço. As imagens entram depois, em fillPhotos.
const photoBox = (x, place = 'photoBox') => `<div class="pay-box photo-box" id="${place}" data-photos="${esc(x.id)}"><strong>Antes e depois</strong><div class="photo-pair"></div><small class="photo-note" role="status"></small></div>`;
const photoButton = x => `<button type="button" class="icon-btn photo-btn" data-photo-open="${esc(x.id)}" title="Fotos" aria-label="Fotos de ${esc(x.clientName)}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.500"/></svg></button>`;
// Celular e tablet abrem a câmera direto; no aplicativo Android, a partir do 1.2 (número 3).
const hasCamera = () => window.TechFlowAndroid ? Number(window.TechFlowAndroid.versao?.() || 1) >= 3 : matchMedia('(pointer: coarse)').matches;
const photoPick = (when, text, camera) => `<label class="secondary-btn photo-pick">${text}<input type="file" accept="image/*"${camera ? ' capture="environment"' : ''} data-photo="${when}"></label>`;
const photoPicks = (when, camera, other) => hasCamera() ? photoPick(when, camera, true) + photoPick(when, 'Galeria') : photoPick(when, other);

// Acompanha as fotos do serviço aberto: o que outro aparelho mudar aparece aqui.
let photoView = null;
function fillPhotos(id) {
  const key = `${cloud.code}|${id}`;
  if (photoView?.key !== key) {
    photoView?.stop();
    const view = photoView = { key, id, stop() {} };
    view.first = new Promise(ok => { view.loaded = ok; });
    const show = (saved, meta) => { view.saved = saved; view.meta = meta; drawPhotos(view); };
    if (cloud.ready) view.stop = cloud.watchPhotos(id, show);
    // Internet lenta, banco fora do ar ou aparelho ocupado: não prende a tela.
    setTimeout(() => {
      view.old ||= {};
      if (view.saved) drawPhotos(view);
      else show({}, { fromCache: true });
    }, cloud.ready ? 4000 : 0);
    readOldPhotos(id);
  }
  drawPhotos(photoView);
  return photoView.first;
}
async function readOldPhotos(id) {
  const view = photoView;
  if (view?.id !== id) return;
  view.old = await oldPhotos.pair(id);
  drawPhotos(view);
}
function drawPhotos(view) {
  if (view !== photoView) return;
  const boxes = $$('.photo-box').filter(box => box.dataset.photos === view.id), note = text => boxes.forEach(box => { box.querySelector('.photo-note').textContent = text; });
  if (!view.saved || !view.old) return note('Carregando as fotos…');
  const { saved, old, meta } = view, pair = { antes: saved.antes || old.antes, depois: saved.depois || old.depois };
  const waiting = meta.hasPendingWrites || ['antes', 'depois'].some(when => old[when] && !saved[when]);
  note(waiting ? 'Enviando… Sem internet, a foto vai quando a conexão voltar.' : meta.fromCache ? 'Sem conexão: podem faltar fotos de outro aparelho.' : 'As fotos são salvas na hora e aparecem em todos os seus aparelhos.');
  const slot = (when, title) => `<figure><figcaption>${title}</figcaption>${pair[when]
    ? `<button type="button" class="photo-open" data-zoom="${when}" aria-label="Ampliar a foto: ${title}"><img src="${esc(pair[when])}" alt="${title}"></button><div class="photo-actions">${photoPicks(when, 'Tirar outra', 'Trocar')}<button type="button" class="secondary-btn" data-unphoto="${when}">Apagar</button></div>`
    : photoPicks(when, 'Tirar foto', '+ Adicionar foto')}</figure>`;
  boxes.forEach(box => {
    if (box.shown && box.shown.antes === pair.antes && box.shown.depois === pair.depois) return;
    box.shown = pair;
    box.querySelector('.photo-pair').innerHTML = slot('antes', 'Como estava') + slot('depois', 'Como ficou');
    // Direto no campo: se a tela for redesenhada com a câmera aberta, a foto ainda chega aqui.
    box.querySelectorAll('[data-photo]').forEach(field => { field.onchange = () => pickPhoto(view.id, field); });
  });
  view.loaded(pair);
}
async function pickPhoto(id, field) {
  const file = field.files[0];
  if (!file) return;
  try {
    if (await setPhoto(id, field.dataset.photo, await shrinkPhoto(file))) toast('Foto salva.');
  } catch (err) { photoError(err); }
  field.value = ''; // permite escolher a mesma foto de novo
}
async function setPhoto(id, when, image) {
  const sent = cloud.putPhoto(id, when, image);
  if (!sent) return false;
  sent.catch(() => {}); // cloud.js já avisa
  await dropOldPhoto(id, when);
  return true;
}
async function dropOldPhoto(id, when) {
  await oldPhotos.remove(`${id}|${when}`).catch(err => console.warn('Fotos deste aparelho:', err));
  await readOldPhotos(id);
}

// Fotos tiradas até a 1.16: vão para a nuvem e só saem do aparelho depois que o servidor confirma.
// As de serviços excluídos ficam onde estão. Se outro aparelho já enviou uma, a daqui é guardada sem aparecer.
let photosSentTo = null;
async function sendOldPhotos() {
  const code = cloud.code;
  if (photosSentTo === code) return;
  photosSentTo = code;
  let sent = 0;
  try {
    for (const key of await oldPhotos.keys()) {
      const [, id, when] = key.match(/^([^|]+)\|(antes|depois)$/) || [];
      if (!id || !state.services.some(x => x.id === id)) continue;
      const taken = await cloud.hasPhoto(id, when);
      let image = await oldPhotos.get(key);
      if (cloud.code !== code) return;
      if (!image) continue; // trocada ou apagada enquanto isso
      if (taken) await oldPhotos.rename(key, `repetida|${key}`, image);
      else {
        if (image.length > PHOTO_LIMIT) image = await shrinkPhoto(await (await fetch(image)).blob());
        if (cloud.code !== code || !await oldPhotos.get(key)) continue;
        await cloud.putPhoto(id, when, image);
        await oldPhotos.remove(key);
        sent++;
      }
      await readOldPhotos(id);
    }
  } catch (err) { console.warn('Fotos antigas:', err); } // tenta de novo ao abrir ou quando a internet voltar
  if (sent) toast(`${sent} foto(s) deste aparelho enviadas para a nuvem.`);
}
window.addEventListener('techflow-sincronizado', sendOldPhotos);
window.addEventListener('online', () => { photosSentTo = null; });

// Leva até o antes e depois no detalhe já aberto; ao concluir, pede a foto que falta.
async function comparePhotos(id, finished = true) {
  const pair = await fillPhotos(id);
  if ($('#photoBox')?.dataset.photos !== id) return;
  $('#photoBox').scrollIntoView({ block: 'center' });
  if (finished && pair.antes && !pair.depois) toast('Serviço concluído. Agora adicione a foto de como ficou.');
}

let newPhoto = null; // foto escolhida no formulário, enquanto o serviço não é salvo
// Chamado por app.js ao salvar o formulário, antes de ele ser limpo.
async function savePhotos(x, finished) {
  const chosen = newPhoto;
  try {
    const image = await chosen;
    if (image) await setPhoto(x.id, 'antes', image);
    if (!finished) return;
    const pair = await fillPhotos(x.id);
    if ((pair.antes || pair.depois) && $('#services').classList.contains('active')) { showSaved(x); await comparePhotos(x.id); }
  } catch (err) { photoError(err); }
}

document.addEventListener('DOMContentLoaded', () => {
  const fields = [$('#newPhoto'), $('#newPhotoCamera')], preview = $('#newPhotoPreview'), info = $('#newPhotoInfo'), zoom = $('#photoZoom');
  const clear = () => { newPhoto = null; preview.hidden = true; preview.removeAttribute('src'); info.textContent = 'Escolher foto'; };
  $('#serviceForm').addEventListener('reset', () => { clear(); $('#editPhotos').innerHTML = ''; });
  $('#newPhotoCameraRow').hidden = !hasCamera();
  fields.forEach(field => { field.onchange = async () => {
    const file = field.files[0];
    if (!file) return;
    clear();
    info.textContent = 'Preparando…';
    const mine = newPhoto = shrinkPhoto(file);
    try {
      const image = await mine;
      if (newPhoto !== mine) return;
      preview.src = image;
      preview.hidden = false;
      info.textContent = 'Foto pronta. Trocar';
    } catch (err) {
      if (newPhoto === mine) clear();
      photoError(err);
    }
    field.value = ''; // permite escolher a mesma foto de novo
  }; });

  const service = e => e.target.closest('.photo-box')?.dataset.photos;
  document.addEventListener('click', async e => {
    const listed = e.target.closest('[data-photo-open]')?.dataset.photoOpen;
    if (listed) { openModal(listed); comparePhotos(listed, false); }
    const id = service(e), when = e.target.dataset.unphoto, open = e.target.closest('[data-zoom]');
    if (open) {
      zoom.querySelector('img').src = open.querySelector('img').src;
      zoom.hidden = false;
      zoom.focus();
    }
    if (!when || !confirm('Apagar esta foto em todos os aparelhos? Não dá para recuperar.')) return;
    if (cloud.removePhoto(id, when)) dropOldPhoto(id, when);
  });
  zoom.onclick = () => { zoom.hidden = true; };
  // O botão voltar do Android fecha o detalhe ou troca de tela: a foto ampliada sai junto.
  const leaving = new MutationObserver(() => { zoom.hidden = true; });
  [$('#serviceModal'), ...$$('.view')].forEach(el => leaving.observe(el, { attributeFilter: ['class'] }));
  zoom.onkeydown = e => { if (e.key === 'Escape') zoom.hidden = true; };
});
