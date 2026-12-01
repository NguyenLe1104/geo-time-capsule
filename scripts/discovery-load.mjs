import { performance } from 'node:perf_hooks';
import { login, request } from './smoke.mjs';

const token = await login('alice');
const point = { latitude: Number(process.env.DEMO_LAT ?? 16.061), longitude: Number(process.env.DEMO_LNG ?? 108.227) };
const runs = Number(process.env.CAPSULE_LOAD_ITERATIONS ?? 20);
const samples = [];
let errors = 0;
await request(token, '/v1/discovery/nearby', point);
await Promise.all(Array.from({ length: 20 }, async () => {
  for (let i = 0; i < runs; i++) {
    const start = performance.now();
    try { await request(token, '/v1/discovery/nearby', point); }
    catch { errors++; }
    samples.push(performance.now() - start);
  }
}));
samples.sort((a, b) => a - b);
const p95 = Math.round(samples[Math.ceil(samples.length * 0.95) - 1]);
console.log(JSON.stringify({ clients: 20, requests: samples.length, errors, p95_ms: p95 }));
if (errors || p95 > 300) process.exitCode = 1;
