require('dotenv').config();

const express = require('express');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const dns = require('dns').promises;
const crypto = require('crypto');
const ffmpegPath = require('ffmpeg-static');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));

const PORT = Number(process.env.PORT || 3000);
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';
const MUSIC_DIR = path.resolve(process.env.MUSIC_DIR || path.join(__dirname, 'music'));
const DATA_FILE = path.resolve(process.env.MUSIC_DATA_FILE || path.join(__dirname, 'data', 'radio.json'));
if (ADMIN_TOKEN.length < 24) {
  throw new Error('Set ADMIN_TOKEN to a secret of at least 24 characters before starting the server.');
}
if (!ffmpegPath) throw new Error('ffmpeg-static did not provide an FFmpeg binary for this platform.');
fs.mkdirSync(MUSIC_DIR, { recursive: true });
fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });

const newId = () => crypto.randomBytes(12).toString('hex');
function loadData() {
  try {
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    return {
      library: Array.isArray(parsed.library) ? parsed.library : [],
      queue: Array.isArray(parsed.queue) ? parsed.queue : [],
      requests: Array.isArray(parsed.requests) ? parsed.requests : []
    };
  } catch {
    return { library: [], queue: [], requests: [] };
  }
}
let { library, queue, requests } = loadData();
let current = null;
let trackProcess = null;
let silenceProcess = null;
let paused = false;
let playlistIndex = 0;
let advancing = false;
const listeners = new Set();

function saveData() {
  const tempFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify({ library, queue, requests }, null, 2), { mode: 0o600 });
  fs.renameSync(tempFile, DATA_FILE);
}
function isPrivateAddress(address) {
  const ip = address.toLowerCase().replace(/^::ffff:/, '');
  return ip === '::1' || ip === '0.0.0.0' || ip.startsWith('fc') || ip.startsWith('fd') ||
    /^(10\.|127\.|0\.|169\.254\.|192\.168\.)/.test(ip) || /^172\.(1[6-9]|2\d|3[01])\./.test(ip) || ip === '::';
}
async function validateSource(value) {
  if (typeof value !== 'string' || !value.trim()) throw new Error('A music source is required');
  const source = value.trim();
  if (/^https?:\/\//i.test(source)) {
    const url = new URL(source);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Only public HTTP(S) sources are supported');
    const addresses = await dns.lookup(url.hostname, { all: true, verbatim: true });
    if (!addresses.length || addresses.some(({ address }) => isPrivateAddress(address))) {
      throw new Error('Music URL must resolve only to public IP addresses');
    }
    return source;
  }
  const resolved = path.resolve(MUSIC_DIR, source);
  if (resolved !== MUSIC_DIR && !resolved.startsWith(MUSIC_DIR + path.sep)) throw new Error('Local music must be inside MUSIC_DIR');
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) throw new Error('Local audio file was not found inside MUSIC_DIR');
  return path.relative(MUSIC_DIR, resolved);
}
function playableSource(source) {
  return /^https?:\/\//i.test(source) ? source : path.resolve(MUSIC_DIR, source);
}
function broadcast(chunk) {
  for (const response of listeners) {
    if (response.destroyed || response.writableEnded) listeners.delete(response);
    else response.write(chunk);
  }
}
function startSilence() {
  if (silenceProcess) return;
  silenceProcess = spawn(ffmpegPath, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-b:a', '128k', '-f', 'mp3', 'pipe:1']);
  silenceProcess.stdout.on('data', broadcast);
  silenceProcess.stderr.on('data', (data) => console.error('FFmpeg silence:', data.toString().trim()));
  silenceProcess.on('error', (error) => console.error('Could not start silence stream:', error.message));
  silenceProcess.on('close', () => { silenceProcess = null; if (!trackProcess || paused) setTimeout(startSilence, 500); });
}
function stopSilence() {
  if (!silenceProcess) return;
  const process = silenceProcess;
  silenceProcess = null;
  process.removeAllListeners('close');
  process.kill('SIGTERM');
}
function chooseNext() {
  if (queue.length) return queue.shift();
  if (library.length) {
    if (playlistIndex >= library.length) playlistIndex = 0;
    const item = library[playlistIndex++ % library.length];
    return { ...item, automatic: true };
  }
  return null;
}
async function playNext() {
  if (advancing || trackProcess || paused) return;
  advancing = true;
  const item = chooseNext();
  if (!item) {
    current = null;
    startSilence();
    advancing = false;
    saveData();
    return;
  }
  try {
    const source = await validateSource(item.source);
    stopSilence();
    current = { id: item.id, title: item.title, startedAt: new Date().toISOString(), automatic: Boolean(item.automatic) };
    const child = spawn(ffmpegPath, ['-hide_banner', '-loglevel', 'error', '-re', '-i', playableSource(source), '-vn', '-ac', '2', '-ar', '44100', '-b:a', '128k', '-f', 'mp3', 'pipe:1']);
    trackProcess = child;
    child.stdout.on('data', broadcast);
    child.stderr.on('data', (data) => console.error('FFmpeg track:', data.toString().trim().slice(0, 500)));
    child.on('error', (error) => console.error('Could not play track:', error.message));
    child.on('close', (code) => {
      if (trackProcess !== child) return;
      trackProcess = null;
      current = null;
      paused = false;
      if (code && code !== 255) console.warn(`Track ended with FFmpeg exit code ${code}`);
      setImmediate(playNext);
    });
    saveData();
  } catch (error) {
    console.error('Skipping unavailable source:', error.message);
    current = null;
    setTimeout(playNext, 250);
  } finally {
    advancing = false;
  }
}
function stopTrack() {
  const process = trackProcess;
  trackProcess = null;
  if (process) {
    process.removeAllListeners('close');
    process.kill('SIGTERM');
  }
}
function sameSecret(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}
function requireAdmin(req, res, next) {
  const supplied = req.get('x-admin-token') || (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!sameSecret(supplied, ADMIN_TOKEN)) return res.status(401).json({ error: 'Unauthorized' });
  next();
}
function publicState() {
  return { current, paused, queue, library, queueLength: queue.length, requestCount: requests.length, listenerCount: listeners.size };
}

app.use(express.static(path.join(__dirname, 'public'), { index: 'index.html' }));
app.get('/health', (req, res) => res.json({ ok: true, uptimeSeconds: Math.floor(process.uptime()), current: current?.title || null, paused, listeners: listeners.size }));
app.get('/live.mp3', (req, res) => {
  res.status(200).set({
    'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-cache, no-store, must-revalidate',
    'Pragma': 'no-cache', 'Expires': '0', 'X-Content-Type-Options': 'nosniff',
    'Access-Control-Allow-Origin': '*', 'Connection': 'keep-alive'
  });
  res.flushHeaders();
  listeners.add(res);
  req.on('close', () => listeners.delete(res));
  res.on('close', () => listeners.delete(res));
});
app.get('/api/status', (req, res) => res.json(publicState()));

// Public requests are held for DJ approval; they never interrupt current playback.
app.post('/api/requests', async (req, res) => {
  try {
    const title = String(req.body.title || '').trim().slice(0, 160);
    if (!title) return res.status(400).json({ error: 'Song title is required' });
    const source = await validateSource(String(req.body.source || ''));
    const request = { id: newId(), title, source, requestedAt: new Date().toISOString(), status: 'pending' };
    requests.push(request);
    saveData();
    res.status(201).json({ ok: true, message: 'Request submitted for DJ review' });
  } catch (error) { res.status(400).json({ error: error.message }); }
});

app.get('/api/admin/state', requireAdmin, (req, res) => res.json({ ...publicState(), requests }));
app.post('/api/admin/library', requireAdmin, async (req, res) => {
  try {
    const title = String(req.body.title || '').trim().slice(0, 160);
    if (!title) return res.status(400).json({ error: 'Song title is required' });
    const source = await validateSource(String(req.body.source || ''));
    const item = { id: newId(), title, source };
    library.push(item); saveData(); res.status(201).json(item);
  } catch (error) { res.status(400).json({ error: error.message }); }
});
app.patch('/api/admin/library/:id', requireAdmin, async (req, res) => {
  const item = library.find((entry) => entry.id === req.params.id);
  if (!item) return res.status(404).json({ error: 'Song not found' });
  try {
    if (req.body.title !== undefined) {
      const title = String(req.body.title).trim().slice(0, 160);
      if (!title) return res.status(400).json({ error: 'Song title is required' });
      item.title = title;
    }
    if (req.body.source !== undefined) item.source = await validateSource(String(req.body.source));
    saveData(); res.json(item);
  } catch (error) { res.status(400).json({ error: error.message }); }
});
app.delete('/api/admin/library/:id', requireAdmin, (req, res) => {
  const oldLength = library.length;
  library = library.filter((item) => item.id !== req.params.id);
  queue = queue.filter((item) => item.id !== req.params.id);
  if (library.length === oldLength) return res.status(404).json({ error: 'Song not found' });
  if (!library.length) playlistIndex = 0; else playlistIndex %= library.length;
  saveData(); res.json({ ok: true });
});
app.post('/api/admin/queue', requireAdmin, async (req, res) => {
  try {
    let item;
    if (req.body.libraryId) {
      const stored = library.find((song) => song.id === req.body.libraryId);
      if (!stored) return res.status(404).json({ error: 'Library song not found' });
      item = { ...stored };
    } else {
      const title = String(req.body.title || '').trim().slice(0, 160);
      if (!title) return res.status(400).json({ error: 'Song title is required' });
      item = { id: newId(), title, source: await validateSource(String(req.body.source || '')) };
    }
    queue.push(item); saveData();
    if (!current && !paused) playNext();
    res.status(201).json({ ok: true, queue });
  } catch (error) { res.status(400).json({ error: error.message }); }
});
app.delete('/api/admin/queue/:id', requireAdmin, (req, res) => {
  const before = queue.length; queue = queue.filter((item) => item.id !== req.params.id); saveData();
  res.json({ ok: true, removed: queue.length !== before });
});
app.post('/api/admin/requests/:id/approve', requireAdmin, (req, res) => {
  const index = requests.findIndex((request) => request.id === req.params.id);
  if (index < 0) return res.status(404).json({ error: 'Request not found' });
  const [request] = requests.splice(index, 1);
  queue.push({ id: request.id, title: request.title, source: request.source });
  saveData(); if (!current && !paused) playNext(); res.json({ ok: true });
});
app.delete('/api/admin/requests/:id', requireAdmin, (req, res) => {
  const before = requests.length; requests = requests.filter((request) => request.id !== req.params.id); saveData();
  if (before === requests.length) return res.status(404).json({ error: 'Request not found' });
  res.json({ ok: true });
});
app.post('/api/admin/play', requireAdmin, (req, res) => {
  if (paused && trackProcess) {
    stopSilence(); trackProcess.kill('SIGCONT'); paused = false;
  } else if (!trackProcess) {
    paused = false; playNext();
  }
  res.json({ ok: true, paused });
});
app.post('/api/admin/pause', requireAdmin, (req, res) => {
  if (trackProcess && !paused) {
    trackProcess.kill('SIGSTOP'); paused = true; startSilence();
  }
  res.json({ ok: true, paused });
});
app.post('/api/admin/skip', requireAdmin, (req, res) => {
  stopTrack(); stopSilence(); current = null; paused = false; advancing = false;
  playNext(); res.json({ ok: true });
});

startSilence();
app.listen(PORT, '0.0.0.0', () => console.log(`Radio server listening on ${PORT}; stream endpoint /live.mp3`));
      
