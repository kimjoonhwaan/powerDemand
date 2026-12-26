import express from 'express';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openDb } from './db.js';
import { refresh, status } from './collector.js';
import { latestDate, loadRange } from './settlement.js';
import { compare, OFFSETS } from './compare.js';

if (existsSync('.env')) process.loadEnvFile('.env');

const db = openDb();
const app = express();

app.post('/api/refresh', async (req, res) => {
  try {
    await refresh(db);
    res.json({ status });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '수집에 실패했습니다' });
  }
});
app.get('/api/current', (req, res) => res.json({ data: db.latest('supply'), status: status.current }));
app.get('/api/today', (req, res) => res.json({ items: db.latestDay('supply'), status: status.today }));
app.get('/api/mix', (req, res) => res.json({ data: db.latest('mix'), status: status.mix }));
app.get('/api/mix/history', (req, res) => res.json({ items: db.last24h('gen'), status: status.gen }));
app.get('/api/analysis/latest', async (req, res) => {
  try {
    res.json({ date: await latestDate() });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: '정산 데이터의 최신 날짜를 확인하지 못했습니다' });
  }
});
app.get('/api/analysis', async (req, res) => {
  try {
    res.json(await loadRange(db, String(req.query.from), String(req.query.to)));
  } catch (err) {
    if (err instanceof RangeError) return res.status(400).json({ error: err.message });
    console.error(err);
    res.status(500).json({ error: '분석 데이터를 불러오지 못했습니다' });
  }
});
app.get('/api/compare', async (req, res) => {
  const offset = Number(req.query.offset);
  if (!OFFSETS.includes(offset)) return res.status(400).json({ error: '비교 대상이 잘못되었습니다' });
  try {
    res.json(await compare(db, offset));
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: '비교 데이터를 불러오지 못했습니다' });
  }
});
app.get('/api/health', (req, res) => res.json({ status }));
app.use('/api', (req, res) => res.status(404).json({ error: 'not found' }));

app.use(express.static(fileURLToPath(new URL('../client/dist', import.meta.url))));

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => console.log(`http://localhost:${port}`));
