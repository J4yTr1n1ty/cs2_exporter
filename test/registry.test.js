// Starts the real exporter and queries two unreachable servers. Each response must only
// contain the server that was asked for (regression: a shared registry returned all of them).
const { test } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const path = require('node:path');

const PORT = 19591;

function startExporter() {
    const proc = spawn(process.execPath, [path.join(__dirname, '..', 'index.js')], {
        env: { ...process.env, HTTP_PORT: String(PORT) },
        stdio: ['ignore', 'pipe', 'inherit'],
    });
    const ready = new Promise((resolve, reject) => {
        proc.stdout.on('data', (chunk) => {
            if (chunk.toString().includes('Metrics server listening')) resolve();
        });
        proc.on('exit', (code) => reject(new Error(`exporter exited with ${code}`)));
    });
    return { proc, ready };
}

const scrape = (port) =>
    fetch(`http://127.0.0.1:${PORT}/metrics?ip=127.0.0.1&port=${port}&password=x`).then((r) => r.text());

test('a scrape only returns the requested server', async () => {
    const { proc, ready } = startExporter();
    try {
        await ready;
        await scrape(1);
        const body = await scrape(2);
        assert.match(body, /cs2_up\{ip="127\.0\.0\.1",port="2"\} 0/);
        assert.doesNotMatch(body, /port="1"/);
    } finally {
        proc.kill();
    }
});
