import { mountTastingSheet } from './tasting-sheet.js';
import { all as readNotes, save as saveNote } from './storage.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('cellarnote-entries') : null;

try {
  const wineId = params.get('wine') || '';
  const wine = window.CATALOG?.find((w) => String(w.id) === wineId);
  if (!wine) throw new Error('셀러에서 와인을 선택하면 시음 노트를 작성할 수 있습니다.');
  const destination = new URL('./', location.href);
  const back = new URLSearchParams(params.get('back') || '');
  if (wine.source === 'official') destination.searchParams.set('source', wine.source);
  for (const key of ['source', 'search', 'kind', 'stock', 'budget', 'sort', 'at'])
    if (back.has(key)) destination.searchParams.set(key, back.get(key));
  destination.searchParams.set('wine', wine.id);
  $('tasting-back').href = destination.href;
  $('tasting-back').textContent = '와인 상세로';
  $('tasting-wine').textContent = [wine.name, wine.vintage, wine.producer].filter(Boolean).join(' · ');
  document.title = wine.name + ' · 시음 노트';
  const notes = await readNotes();
  const edit = params.get('edit');
  const entry = edit ? notes.find((n) => n.id === edit && n.wine === wine.id) : null;
  if (edit && !entry) throw new Error('이 브라우저에서 해당 시음 기록을 찾을 수 없습니다.');
  const returnToDetail = () => {
    const referring = document.referrer ? new URL(document.referrer) : null;
    if (
      referring?.origin === destination.origin &&
      referring.pathname === destination.pathname &&
      referring.searchParams.get('wine') === wine.id &&
      history.length > 1
    )
      history.back();
    else location.replace(destination.href);
  };
  mountTastingSheet($('tasting-sheet'), {
    wine,
    nextNumber: notes.length + 1,
    initialNote: entry,
    onSubmit: async (data) => {
      await saveNote(data);
      channel?.postMessage('changed');
      returnToDetail();
    },
    onCancel: returnToDetail,
  });
} catch (error) {
  $('problem').hidden = false;
  $('problem').textContent = error.message;
}
