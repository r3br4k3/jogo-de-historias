import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
const app = express();
const port = process.env.PORT || 3000;
const nexabase = process.env.NEXA_BASE_URL || 'https://cloudnexapro.site/api/public';
const nexakey = process.env.NEXA_API_KEY || '';
const dataDir = path.join(process.cwd(), 'data');
const usersFile = path.join(dataDir, 'users.json');
fs.mkdirSync(dataDir, { recursive: true });
const readUsers = () => { try { return JSON.parse(fs.readFileSync(usersFile, 'utf8')); } catch { return []; } };
const writeUsers = (users) => fs.writeFileSync(usersFile, JSON.stringify(users, null, 2));
const hash = (value, salt = crypto.randomBytes(16).toString('hex')) => ({ salt, digest: crypto.scryptSync(value, salt, 64).toString('hex') });
const sessions = new Map();
const authUser = (req) => { const token = req.headers.authorization?.replace('Bearer ', ''); const id = sessions.get(token); return id ? readUsers().find((user) => user.id === id) : null; };
const publicUser = ({ password, salt, digest, ...user }) => user;
const ensureAdmin = (user) => { if (user?.username?.toLowerCase() === 'abbadon' && user.role !== 'admin') { const users = readUsers(); const stored = users.find((item) => item.id === user.id); if (stored) { stored.role = 'admin'; stored.stars = Number(stored.stars || 0); writeUsers(users); user.role = 'admin'; user.stars = stored.stars; } } return user; };
const requireAdmin = (req, res) => { const user = ensureAdmin(authUser(req)); if (!user) { res.status(401).json({ error: 'Faça login para continuar.' }); return null; } if (user.role !== 'admin') { res.status(403).json({ error: 'Acesso restrito ao administrador.' }); return null; } return user; };
app.use(express.json({ limit: '1mb' }));
app.use(express.static('public'));

app.post('/api/auth/register', (req, res) => {
  const { username, email, password } = req.body || {};
  if (!username?.trim() || !email?.trim() || !password || password.length < 8) return res.status(400).json({ error: 'Use usuário, e-mail e senha com pelo menos 8 caracteres.' });
  const users = readUsers();
  if (users.some((user) => user.email.toLowerCase() === email.toLowerCase() || user.username.toLowerCase() === username.toLowerCase())) return res.status(409).json({ error: 'Usuário ou e-mail já cadastrado.' });
  const secured = hash(password); const user = { id: crypto.randomUUID(), username: username.trim(), email: email.trim().toLowerCase(), ...secured, bio: '', role: username.trim().toLowerCase() === 'abbadon' ? 'admin' : 'user', stars: 0, createdAt: new Date().toISOString() }; users.push(user); writeUsers(users);
  const token = crypto.randomBytes(32).toString('hex'); sessions.set(token, user.id); res.status(201).json({ token, user: publicUser(user) });
});
app.post('/api/auth/login', (req, res) => { const { email, password } = req.body || {}; const user = readUsers().find((item) => item.email === email?.trim().toLowerCase()); if (!user || !crypto.timingSafeEqual(Buffer.from(user.digest, 'hex'), Buffer.from(hash(password || '', user.salt).digest, 'hex'))) return res.status(401).json({ error: 'E-mail ou senha inválidos.' }); const token = crypto.randomBytes(32).toString('hex'); sessions.set(token, user.id); res.json({ token, user: publicUser(user) }); });
app.get('/api/auth/me', (req, res) => { const user = ensureAdmin(authUser(req)); if (!user) return res.status(401).json({ error: 'Faça login para continuar.' }); res.json({ user: publicUser(user) }); });

app.get('/api/admin/users', (req, res) => { if (!requireAdmin(req, res)) return; res.json({ users: readUsers().map(publicUser) }); });
app.patch('/api/admin/users/:id/stars', (req, res) => { const admin = requireAdmin(req, res); if (!admin) return; const amount = Number(req.body?.amount); if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > 1000000) return res.status(400).json({ error: 'Informe uma quantidade inteira entre -1.000.000 e 1.000.000.' }); const users = readUsers(); const target = users.find((user) => user.id === req.params.id); if (!target) return res.status(404).json({ error: 'Usuário não encontrado.' }); target.stars = Math.max(0, Number(target.stars || 0) + amount); target.updatedAt = new Date().toISOString(); writeUsers(users); res.json({ user: publicUser(target), changedBy: admin.username }); });
app.patch('/api/auth/profile', (req, res) => { const current = authUser(req); if (!current) return res.status(401).json({ error: 'Faça login para continuar.' }); const users = readUsers(); const user = users.find((item) => item.id === current.id); user.username = String(req.body?.username || user.username).trim().slice(0, 40); user.bio = String(req.body?.bio || '').trim().slice(0, 180); writeUsers(users); res.json({ user: publicUser(user) }); });


const system = `Você é um mestre de histórias interativas em português do Brasil. Continue a história com prosa cinematográfica, concreta e envolvente. Sempre responda SOMENTE JSON válido, sem markdown, no formato: {"title": "...", "text": "...", "choices": [{"id":"a","label":"...","hint":"..."},{"id":"b","label":"...","hint":"..."},{"id":"c","label":"...","hint":"..."}], "isEnding": false}. Cada escolha deve levar a uma direção realmente diferente. Use 3 escolhas curtas, interessantes e sem revelar o resultado. Quando a história atingir um clímax satisfatório, retorne 0 escolhas e isEnding true. Nunca controle as decisões do jogador.`;

app.post('/api/story', async (req, res) => {
  const { premise, genre, tone, length, history = [] } = req.body || {};
  if (!premise?.trim()) return res.status(400).json({ error: 'Descreva a história base.' });
  if (!nexakey) return res.status(503).json({ error: 'A IA ainda não foi configurada. Adicione NEXA_API_KEY nas variáveis do servidor.' });
  const pacing = { 'curta': 'Duração curta: a história deve terminar em cerca de 3 capítulos. Acelere o ritmo e busque o desfecho em breve.', 'media': 'Duração média: a história deve ter entre 5 e 8 capítulos.', 'longa': 'Duração longa: a história deve ter entre 10 e 15 capítulos, com desenvolvimento rico dos personagens.', 'super longa': 'Duração super longa: a história deve ter entre 20 e 30 capítulos, com arcos longos e reviravoltas.', 'infinita': 'Duração infinita: a história nunca termina; a menos que o jogador peça, não retorne isEnding true e sempre abra novos caminhos.' }[length] || 'Duração média.';
  const context = history.length ? `\n\nHISTÓRIA ATÉ AGORA:\n${history.map((h) => `${h.text}\nEscolha: ${h.choice || 'início'}`).join('\n\n')}` : '';
  const prompt = `Crie o próximo trecho de uma história interativa.\nPremissa: ${premise}\nGênero: ${genre || 'aventura'}\nTom: ${tone || 'cinematográfico'}\n${pacing}${context}`;
  try {
    const response = await fetch(`${nexabase}/v1/messages`, { method: 'POST', headers: { 'Authorization': `Bearer ${nexakey}`, 'Content-Type': 'application/json', 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model: process.env.NEXA_MODEL || 'claude-fable-5-2', max_tokens: 1200, system, messages: [{ role: 'user', content: prompt }] }) });
    const message = await response.json();
    if (!response.ok) throw new Error(message?.error?.message || 'Nexa API error');
    const raw = message.content?.[0]?.text || '';
    const parsed = JSON.parse(raw.replace(/^```json\s*|\s*```$/g, ''));
    res.json(parsed);
  } catch (error) { console.error(error); res.status(500).json({ error: 'Não consegui gerar o próximo capítulo. Tente novamente.' }); }
});

/* IMAGE_GENERATION_REMOVED
app.post('/api/image', async (req, res) => {
  const { prompt } = req.body || {};
  if (!prompt?.trim()) return res.status(400).json({ error: 'Não há cena para ilustrar.' });
  if (!geminiKey) return res.status(503).json({ error: 'A API Gemini ainda não foi configurada.' });
  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image-preview:generateContent?key=${geminiKey}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: `Crie uma ilustração digital realista e cinematográfica de conto de fadas para esta cena: ${prompt}. Alta qualidade, composição detalhada, iluminação dramática, personagens expressivos, cenário mágico, textura de pintura digital, proporção widescreen.` }] }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data?.error?.message || `A API Gemini recusou a solicitação (${response.status}).`);
    const part = data.candidates?.[0]?.content?.parts?.find((item) => item.inlineData?.data);
    if (!part) throw new Error('A API Gemini não retornou uma imagem. Verifique se o modelo está habilitado para geração de imagens.');
    res.json({ url: `data:${part.inlineData.mimeType || 'image/png'};base64,${part.inlineData.data}` });
  } catch (error) { console.error(error); res.status(500).json({ error: error.message || 'Não consegui gerar a imagem desta cena.' }); }
});

*/
app.get('*', (_, res) => res.sendFile(process.cwd() + '/public/index.html'));
export const server = app.listen(port, () => console.log(`Jogo de Histórias rodando em http://localhost:${port}`));
