// Fotos do equipamento: como chegou (antes) e como ficou (depois).
// Ficam só neste aparelho, no IndexedDB: não vão para a nuvem nem para o arquivo de backup.
const PHOTO_SIZE = 1280;
const photos = {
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
  get(id, when) { return this._run('readonly', s => s.get(`${id}|${when}`)); },
  set(id, when, image) { return this._run('readwrite', s => s.put(image, `${id}|${when}`)); },
  remove(id, when) { return this._run('readwrite', s => s.delete(`${id}|${when}`)); },
  async pair(id) { return { antes: await this.get(id, 'antes'), depois: await this.get(id, 'depois') }; }
};

// Diminui a foto e corrige a rotação, para ocupar pouco espaço.
async function shrinkPhoto(file) {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, PHOTO_SIZE / Math.max(picture.width, picture.height)), canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const paint = canvas.getContext('2d');
  paint.fillStyle = '#fff';
  paint.fillRect(0, 0, canvas.width, canvas.height);
  paint.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  return canvas.toDataURL('image/jpeg', .78);
}
const photoError = err => {
  console.warn('Foto:', err);
  toast(err?.name === 'QuotaExceededError' ? 'Sem espaço neste aparelho para guardar a foto.' : 'Não foi possível usar esta foto. Tente outra.');
};

// Parte do detalhe e da edição do serviço. As imagens entram depois, em fillPhotos.
const photoBox = (x, place = 'photoBox') => `<div class="pay-box photo-box" id="${place}" data-photos="${esc(x.id)}"><strong>Antes e depois</strong><div class="photo-pair"></div><small>As fotos são salvas na hora e ficam só neste aparelho.</small></div>`;
const photoButton = x => `<button type="button" class="icon-btn photo-btn" data-photo-open="${esc(x.id)}" title="Fotos" aria-label="Fotos de ${esc(x.clientName)}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.500"/></svg></button>`;
// Celular e tablet abrem a câmera direto; no aplicativo Android, a partir do 1.2 (número 3).
const hasCamera = () => window.TechFlowAndroid ? Number(window.TechFlowAndroid.versao?.() || 1) >= 3 : matchMedia('(pointer: coarse)').matches;
const photoPick = (when, text, camera) => `<label class="secondary-btn photo-pick">${text}<input type="file" accept="image/*"${camera ? ' capture="environment"' : ''} data-photo="${when}"></label>`;
const photoPicks = (when, camera, other) => hasCamera() ? photoPick(when, camera, true) + photoPick(when, 'Galeria') : photoPick(when, other);
async function fillPhotos(id) {
  let pair;
  try { pair = await photos.pair(id); } catch (err) { console.warn('Fotos:', err); pair = {}; }
  const slot = (when, title) => `<figure><figcaption>${title}</figcaption>${pair[when]
    ? `<button type="button" class="photo-open" data-zoom="${when}" aria-label="Ampliar a foto: ${title}"><img src="${esc(pair[when])}" alt="${title}"></button><div class="photo-actions">${photoPicks(when, 'Tirar outra', 'Trocar')}<button type="button" class="secondary-btn" data-unphoto="${when}">Apagar</button></div>`
    : photoPicks(when, 'Tirar foto', '+ Adicionar foto')}</figure>`;
  // Só as caixas deste serviço: enquanto as fotos eram lidas, pode ter sido aberto outro.
  $$('.photo-box').filter(box => box.dataset.photos === id).forEach(box => {
    box.querySelector('.photo-pair').innerHTML = slot('antes', 'Como estava') + slot('depois', 'Como ficou');
  });
  return pair;
}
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
    if (image) await photos.set(x.id, 'antes', image);
    if (!finished) return;
    const pair = await photos.pair(x.id);
    if (pair.antes || pair.depois) { showSaved(x); await comparePhotos(x.id); }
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
  document.addEventListener('change', async e => {
    const when = e.target.dataset.photo, file = when && e.target.files[0], id = service(e);
    if (!file) return;
    try {
      await photos.set(id, when, await shrinkPhoto(file));
      toast('Foto salva.');
    } catch (err) { photoError(err); }
    fillPhotos(id);
  });
  document.addEventListener('click', async e => {
    const listed = e.target.closest('[data-photo-open]')?.dataset.photoOpen;
    if (listed) { openModal(listed); comparePhotos(listed, false); }
    const id = service(e), when = e.target.dataset.unphoto, open = e.target.closest('[data-zoom]');
    if (open) {
      zoom.querySelector('img').src = open.querySelector('img').src;
      zoom.hidden = false;
      zoom.focus();
    }
    if (!when || !confirm('Apagar esta foto? Não dá para recuperar.')) return;
    try { await photos.remove(id, when); } catch (err) { photoError(err); }
    fillPhotos(id);
  });
  zoom.onclick = () => { zoom.hidden = true; };
  // O botão voltar do Android fecha o detalhe ou troca de tela: a foto ampliada sai junto.
  const leaving = new MutationObserver(() => { zoom.hidden = true; });
  [$('#serviceModal'), ...$$('.view')].forEach(el => leaving.observe(el, { attributeFilter: ['class'] }));
  zoom.onkeydown = e => { if (e.key === 'Escape') zoom.hidden = true; };
});
