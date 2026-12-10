const $ = (selector) => document.querySelector(selector);
let token = sessionStorage.getItem('radioAdminToken') || '';
$('#token').value = token;
const headers = () => ({ 'Content-Type': 'application/json', 'x-admin-token': token });
async function api(url, options = {}) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
function esc(text) { const el = document.createElement('span'); el.textContent = text; return el.innerHTML; }
function setAdminControls(enabled) { document.querySelectorAll('.controls button, #addSongForm button').forEach((button) => { button.disabled = !enabled; }); }
function adminRequest(url, method = 'POST', body) {
  return api(url, { method, headers: headers(), ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}
async function refresh() {
  try {
    const status = await api('/api/status');
    $('#nowPlaying').textContent = status.current?.title || (status.library.length ? 'Automatic playlist is standing by' : 'Waiting for the DJ');
    $('#playbackState').textContent = status.paused ? 'Paused · silence is streamed until playback resumes' : status.current?.automatic ? 'Playing automatic library rotation' : status.current ? 'Playing queued track' : 'Continuous MP3 stream is online';
    $('#liveBadge').textContent = status.current ? 'LIVE' : 'READY';
    $('#libraryCount').textContent = `${status.library.length} songs`;
    $('#queueCount').textContent = `${status.queue.length} queued`;
    $('#library').innerHTML = status.library.map((song) => `<article class="item"><div class="item-main"><strong>${esc(song.title)}</strong></div><div class="item-actions"><button data-queue="${esc(song.id)}">Queue</button><button data-edit="${esc(song.id)}">Edit</button><button class="danger" data-delete-song="${esc(song.id)}">Remove</button></div></article>`).join('') || '<p class="empty">Add licensed songs to start the automatic playlist.</p>';
    $('#queue').innerHTML = status.queue.map((song, i) => `<article class="item"><div class="item-main"><span class="number">${i + 1}</span><strong>${esc(song.title)}</strong></div><button class="danger" data-delete-queue="${esc(song.id)}">Remove</button></article>`).join('') || '<p class="empty">Queue is empty. The library playlist will play automatically.</p>';
    try {
      const admin = await api('/api/admin/state', { headers: headers() });
      setAdminControls(true);
      $('#requests').innerHTML = admin.requests.map((request) => `<article class="item"><div class="item-main"><strong>${esc(request.title)}</strong><small>Submitted ${new Date(request.requestedAt).toLocaleString()}</small></div><div class="item-actions"><button class="primary" data-approve="${esc(request.id)}">Approve</button><button class="danger" data-dismiss="${esc(request.id)}">Dismiss</button></div></article>`).join('') || '<p class="empty">No pending requests.</p>';
      $('#requestCount').textContent = `${admin.requests.length} pending`;
    } catch { setAdminControls(false); $('#requests').innerHTML = '<p class="empty">Connect with the DJ token to view requests.</p>'; }
  } catch (error) {
    $('#nowPlaying').textContent = 'Radio service unavailable'; $('#liveBadge').textContent = 'OFFLINE';
  }
}
$('#connectBtn').addEventListener('click', async () => {
  token = $('#token').value.trim(); sessionStorage.setItem('radioAdminToken', token);
  try { await api('/api/admin/state', { headers: headers() }); $('#connectBtn').textContent = 'Connected'; await refresh(); }
  catch (error) { $('#connectBtn').textContent = 'Connect'; alert(error.message); }
});
$('#addSongForm').addEventListener('submit', async (event) => {
  event.preventDefault(); const form = new FormData(event.currentTarget);
  try { await adminRequest('/api/admin/library', 'POST', Object.fromEntries(form)); event.currentTarget.reset(); await refresh(); }
  catch (error) { alert(error.message); }
});
$('#requestForm').addEventListener('submit', async (event) => {
  event.preventDefault(); const form = new FormData(event.currentTarget);
  try { const result = await api('/api/requests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(form)) }); $('#requestMessage').textContent = result.message; event.currentTarget.reset(); }
  catch (error) { $('#requestMessage').textContent = error.message; }
});
$('#playBtn').addEventListener('click', async () => { try { await adminRequest('/api/admin/play'); await refresh(); } catch (e) { alert(e.message); } });
$('#pauseBtn').addEventListener('click', async () => { try { await adminRequest('/api/admin/pause'); await refresh(); } catch (e) { alert(e.message); } });
$('#skipBtn').addEventListener('click', async () => { try { await adminRequest('/api/admin/skip'); await refresh(); } catch (e) { alert(e.message); } });
$('#queuePlayBtn').addEventListener('click', async () => { try { if (!token) throw new Error('Connect with the DJ token first.'); await adminRequest('/api/admin/play'); await refresh(); } catch (e) { alert(e.message); } });
$('#refreshBtn').addEventListener('click', refresh);
document.addEventListener('click', async (event) => {
  const button = event.target.closest('button'); if (!button) return;
  try {
    if (button.dataset.queue) await adminRequest('/api/admin/queue', 'POST', { libraryId: button.dataset.queue });
    if (button.dataset.deleteSong) await adminRequest(`/api/admin/library/${encodeURIComponent(button.dataset.deleteSong)}`, 'DELETE');
    if (button.dataset.deleteQueue) await adminRequest(`/api/admin/queue/${encodeURIComponent(button.dataset.deleteQueue)}`, 'DELETE');
    if (button.dataset.approve) await adminRequest(`/api/admin/requests/${encodeURIComponent(button.dataset.approve)}/approve`);
    if (button.dataset.dismiss) await adminRequest(`/api/admin/requests/${encodeURIComponent(button.dataset.dismiss)}`, 'DELETE');
    if (button.dataset.edit) {
      const song = (await api('/api/status')).library.find((item) => item.id === button.dataset.edit);
      const title = prompt('Song title', song?.title); if (title === null) return;
      const source = prompt('Direct licensed source (URL or MUSIC_DIR-relative file)', song?.source); if (source === null) return;
      await adminRequest(`/api/admin/library/${encodeURIComponent(button.dataset.edit)}`, 'PATCH', { title, source });
    }
    await refresh();
  } catch (error) { alert(error.message); }
});
refresh(); setInterval(refresh, 5000);
