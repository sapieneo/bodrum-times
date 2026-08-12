import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const storePath = path.join(__dirname, 'data', 'store.json');
const publicRoot = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 8787);
let timer;

const readStore = async () => JSON.parse(await fs.readFile(storePath, 'utf8'));
const writeStore = async (store) => fs.writeFile(storePath, JSON.stringify(store, null, 2));
const nowIstanbul = () => new Date();
const json = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(body)); };
const htmlText = (value = '') => value.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/gi, ' ').replace(/\s+/g, ' ').trim();
const decode = (value = '') => value.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/&ouml;/g, 'ö').replace(/&uuml;/g, 'ü');
const meta = (html, key) => { const re = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]+content=["']([^"']+)["']|<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${key}["']`, 'i'); const match = html.match(re); return decode(match?.[1] || match?.[2] || ''); };
const title = (html) => meta(html, 'og:title') || decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || 'Başlıksız içerik');
const firstImage = (html, baseUrl) => { const url = meta(html, 'og:image') || html.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] || ''; try { return new URL(url, baseUrl).href; } catch { return ''; } };
const mediaUrls = (html, baseUrl) => [...new Set([...html.matchAll(/<(?:video|source|iframe)[^>]+(?:src)=["']([^"']+)["']/gi)].map((match) => { try { return new URL(match[1], baseUrl).href; } catch { return ''; } }).filter(Boolean))].slice(0, 5);
const editorialScore = (article, philosophy) => {
  const importance = ['yangın','acil','afet','deprem','su kesintisi','trafik','duyuru','burs','sağlık','eğitim','çevre','etkinlik','kültür','ulaşım'];
  const text = `${article.title} ${article.summary}`.toLocaleLowerCase('tr-TR');
  const hits = importance.filter((word) => text.includes(word)).length;
  const local = /(bodrum|muğla|yalıkavak|gümüşlük|turgutreis|bitez|gündoğan)/i.test(text) ? 2 : 0;
  const official = article.sourceType === 'official' ? 3 : 0;
  const philosophyBonus = /kamu yararı|doğrulanabilir/i.test(philosophy) && article.sourceUrl.includes('.bel.tr') ? 1 : 0;
  return hits * 2 + local + official + philosophyBonus;
};
async function robotsAllows(url) {
  const target = new URL(url); const robotsUrl = `${target.origin}/robots.txt`;
  try { const response = await fetch(robotsUrl, { headers: { 'user-agent': 'BodrumTimesResearchBot/0.1 (+contact@bodrumtimes.local)' }, signal: AbortSignal.timeout(7000) }); if (!response.ok) return true; const body = (await response.text()).toLowerCase(); const blocked = body.split(/\r?\n/).some((line) => line.trim().startsWith('disallow:') && line.includes(target.pathname.toLowerCase()) && !line.trim().endsWith('disallow:')); return !blocked; } catch { return true; }
}
async function discoverArticles(source, limit = 25) {
  if (!['rss', 'sitemap'].includes(source.discoveryMode)) return [source];
  if (!(await robotsAllows(source.url))) return [];
  const response = await fetch(source.url, { headers: { 'user-agent': 'BodrumTimesResearchBot/0.1 (+contact@bodrumtimes.local)', accept: 'application/rss+xml,application/atom+xml,application/xml,text/xml' }, signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`discovery ${response.status} ${response.statusText}`);
  const xml = await response.text();
  const links = source.discoveryMode === 'rss'
    ? [...xml.matchAll(/<item[\s\S]*?<link[^>]*>([^<]+)<\/link>|<entry[\s\S]*?<link[^>]+href=["']([^"']+)["']/gi)].map((match) => match[1] || match[2])
    : [...xml.matchAll(/<loc>([^<]+)<\/loc>/gi)].map((match) => match[1]);
  return [...new Set(links.map((link) => link?.trim()).filter((link) => /^https?:\/\//i.test(link)))].slice(0, limit).map((url) => ({ ...source, url, discoveryMode: 'article' }));
}
async function scrape(source) {
  if (!(await robotsAllows(source.url))) return { source, skipped: 'robots.txt' };
  const response = await fetch(source.url, { headers: { 'user-agent': 'BodrumTimesResearchBot/0.1 (+contact@bodrumtimes.local)', accept: 'text/html,application/xhtml+xml' }, signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  const page = await response.text();
  const summary = meta(page, 'description') || meta(page, 'og:description') || htmlText(page.match(/<article[\s\S]*?<\/article>/i)?.[0] || page).slice(0, 500);
  return { id: crypto.createHash('sha256').update(source.url).digest('hex').slice(0, 16), title: title(page), summary, imageUrl: firstImage(page, source.url), videos: mediaUrls(page, source.url), imageRights: 'Kaynak sayfasında yer alan görsel; yayından önce lisans/izin kontrolü gerekir.', sourceName: source.name, sourceUrl: source.url, sourceType: source.type, scrapedAt: new Date().toISOString() };
}
function prepareArticlePage(article) {
  const category = /burs|öğrenci|eğitim/i.test(`${article.title} ${article.summary}`) ? 'Eğitim' : /atık|enerji|çevre/i.test(`${article.title} ${article.summary}`) ? 'Sürdürülebilirlik' : /etkinlik|festival|konser/i.test(`${article.title} ${article.summary}`) ? 'Kültür Sanat' : 'Güncel';
  const body = `${article.summary} BODRUM TIMES Sayfa Editörü, kaynak metindeki temel bilgileri okuyucu için özetledi. Haberin ayrıntıları, tarihçesi ve varsa resmî başvuru/uygulama bilgileri orijinal kaynakta yer alır.`;
  return { ...article, category, body, pageEditor: { status: 'ready', preparedAt: new Date().toISOString(), policyVersion: 'current' } };
}
async function runResearch(reason = 'manual') {
  const store = await readStore(); const configuredSources = store.config.sources.filter((source) => source.active); const sources = []; for (const source of configuredSources) { try { sources.push(...await discoverArticles(source, store.config.schedule.dailyCandidateLimit - sources.length)); } catch (error) { sources.push({ ...source, discoveryError: error.message }); } if (sources.length >= store.config.schedule.dailyCandidateLimit) break; }
  const results = []; for (const source of sources) { try { const article = await scrape(source); if (!article.skipped) { article.score = editorialScore(article, store.config.philosophy); article.status = store.config.publishMode === 'auto' ? 'published' : 'pending_human_approval'; if (article.status === 'published') Object.assign(article, prepareArticlePage(article)); const existing = store.articles.findIndex((item) => item.id === article.id); if (existing >= 0) store.articles[existing] = { ...store.articles[existing], ...article }; else store.articles.unshift(article); results.push({ source: source.name, status: article.status, score: article.score }); } else results.push({ source: source.name, status: 'skipped', reason: article.skipped }); } catch (error) { results.push({ source: source.name, status: 'failed', error: error.message }); } }
  store.runs.unshift({ id: crypto.randomUUID(), reason, at: new Date().toISOString(), results }); store.runs = store.runs.slice(0, 100); await writeStore(store); return results;
}
function nextRun(schedule) { if (!schedule.enabled) return null; const [hours, minutes] = schedule.startTime.split(':').map(Number); const now = nowIstanbul(); const candidate = new Date(now); candidate.setHours(hours, minutes, 0, 0); if (schedule.cycleMinutes === 1440) { if (candidate <= now) candidate.setDate(candidate.getDate() + 1); return candidate; } while (candidate <= now) candidate.setMinutes(candidate.getMinutes() + schedule.cycleMinutes); return candidate; }
async function schedule() { clearTimeout(timer); const store = await readStore(); const due = nextRun(store.config.schedule); if (!due) return; timer = setTimeout(async () => { await runResearch('scheduled'); schedule(); }, Math.max(1000, due.getTime() - Date.now())); }
async function parseBody(req) { const chunks = []; for await (const chunk of req) chunks.push(chunk); return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); }
const ADMIN_KEY = process.env.ADMIN_KEY || '';
const authenticated = (req) => Boolean(ADMIN_KEY) && req.headers['x-admin-key'] === ADMIN_KEY;
const mime = (file) => ({ '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg' }[path.extname(file)] || 'application/octet-stream');

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`); const store = await readStore();
  try {
    if (url.pathname === '/api/health') return json(res, 200, { ok: true, nextRun: nextRun(store.config.schedule), articles: store.articles.length });
    if (url.pathname === '/api/articles' && req.method === 'GET') return json(res, 200, store.articles.filter((article) => article.status === 'published'));
    if (url.pathname === '/api/admin/candidates' && req.method === 'GET') { if (!authenticated(req, store.config)) return json(res, 401, { error: 'unauthorized' }); return json(res, 200, store.articles.filter((article) => article.status === 'pending_human_approval')); }
    if (url.pathname === '/api/admin/runs' && req.method === 'GET') { if (!authenticated(req, store.config)) return json(res, 401, { error: 'unauthorized' }); return json(res, 200, store.runs); }
    if (url.pathname.startsWith('/api/articles/') && req.method === 'GET') { const id = url.pathname.split('/').at(-1); const article = store.articles.find((item) => item.id === id && item.status === 'published'); return article ? json(res, 200, article) : json(res, 404, { error: 'not_found' }); }
    if (url.pathname.startsWith('/api/articles/') && url.pathname.endsWith('/approve') && req.method === 'POST') { if (!authenticated(req, store.config)) return json(res, 401, { error: 'unauthorized' }); const id = url.pathname.split('/').at(-2); const index = store.articles.findIndex((item) => item.id === id); if (index < 0) return json(res, 404, { error: 'not_found' }); store.articles[index] = { ...prepareArticlePage(store.articles[index]), status: 'published', humanApprovedAt: new Date().toISOString() }; await writeStore(store); return json(res, 200, store.articles[index]); }
    if (url.pathname === '/api/config' && req.method === 'GET') return json(res, 200, { ...store.config, adminKey: undefined, nextRun: nextRun(store.config.schedule) });
    if (url.pathname === '/api/run' && req.method === 'POST') { if (!authenticated(req, store.config)) return json(res, 401, { error: 'unauthorized' }); return json(res, 200, { results: await runResearch('manual') }); }
    if (url.pathname === '/api/config' && req.method === 'PUT') { if (!authenticated(req, store.config)) return json(res, 401, { error: 'unauthorized' }); const body = await parseBody(req); store.config = { ...store.config, ...body, adminKey: store.config.adminKey }; await writeStore(store); await schedule(); return json(res, 200, { ok: true, nextRun: nextRun(store.config.schedule) }); }
    const requested = url.pathname === '/' ? 'bodrum-times.html' : path.basename(url.pathname); const file = path.resolve(publicRoot, requested); if (!file.startsWith(publicRoot)) return json(res, 403, { error: 'forbidden' }); const bytes = await fs.readFile(file); res.writeHead(200, { 'content-type': mime(file) }); return res.end(bytes);
  } catch (error) { return json(res, 500, { error: error.message }); }
});
server.listen(PORT, async () => { await schedule(); console.log(`BODRUM TIMES research service: http://localhost:${PORT}`); });
