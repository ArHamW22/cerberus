// ============================================
// BRAINROT RADAR SERVER — Render deployment
// npm install express ws
// One file. One deploy. Done.
// ============================================

const express = require('express');
const http    = require('http');
const WebSocket = require('ws');

const app    = express();
const server = http.createServer(app);
const wss    = new WebSocket.Server({ server });

app.use(express.json());

const PORT   = process.env.PORT    || 3000;
const API_KEY = process.env.API_KEY || 'changeme123';

// In-memory log — each entry auto-expires after 10s
let finds = [];

function broadcast(data) {
    const msg = JSON.stringify(data);
    wss.clients.forEach(c => {
        if (c.readyState === WebSocket.OPEN) c.send(msg);
    });
}

// Wipe expired entries every second
setInterval(() => {
    const before = finds.length;
    finds = finds.filter(f => Date.now() - f._ts < 10000);
    if (finds.length !== before) {
        broadcast({ type: 'clear_expired', finds });
    }
}, 1000);

// ── POST /submit — scanner sends one brainrot at a time ──
// Body matches radarFinds entries:
// { type, name, gen, mutation, tier, value, job_id, place_id, players }
app.post('/submit', (req, res) => {
    if (req.headers['x-api-key'] !== API_KEY)
        return res.status(401).json({ error: 'Unauthorized' });

    const b = req.body;
    if (!b || !b.name) return res.status(400).json({ error: 'Missing name' });

    const entry = {
        type:     'brainrot',
        name:     b.name     || 'Unknown',
        gen:      b.gen      || '?/s',
        mutation: b.mutation || 'None',
        tier:     b.tier     || 'Normal',
        value:    b.value    || 0,
        job_id:   b.job_id   || '',
        place_id: b.place_id || '',
        players:  b.players  || 0,
        _ts:      Date.now(),
    };

    finds.push(entry);
    broadcast(entry); // send directly — GUI already listens for type:"brainrot"
    console.log(`[+] ${entry.name} | ${entry.gen} | ${entry.tier} | job:${entry.job_id}`);
    res.json({ ok: true });
});

// ── GET / — health check ──────────────────────────────
app.get('/', (_req, res) => res.send('Brainrot Radar online ✅'));

// ── WebSocket — send current finds on connect ─────────
wss.on('connection', ws => {
    // Send all non-expired finds immediately so late joiners catch up
    finds.forEach(f => ws.send(JSON.stringify(f)));
    console.log(`[WS] +1 client (${wss.clients.size} total)`);
    ws.on('close', () => console.log(`[WS] -1 client (${wss.clients.size} total)`));
});

server.listen(PORT, () => console.log(`✅ Radar on port ${PORT}`));
