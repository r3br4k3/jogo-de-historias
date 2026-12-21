import 'dotenv/config';
import express from 'express';
const app = express();
const port = process.env.PORT || 3000;
const nexabase = process.env.NEXA_BASE_URL || 'https://cloudnexapro.site/api/public';
const nexakey = process.env.NEXA_API_KEY || '';
app.use(express.json({ limit: '1mb' }));
app.use(express.static('public'));

const system = `Você é um mestre de histórias interativas em português do Brasil. Continue a história com prosa cinematográfica, concreta e envolvente. Sempre responda SOMENTE JSON válido, sem markdown, no formato: {"title": "...", "text": "...", "choices": [{"id":"a","label":"...","hint":"..."},{"id":"b","label":"...","hint":"..."},{"id":"c","label":"...","hint":"..."}], "isEnding": false}. Cada escolha deve levar a uma direção realmente diferente. Use 3 escolhas curtas, interessantes e sem revelar o resultado. Quando a história atingir um clímax satisfatório, retorne 0 escolhas e isEnding true. Nunca controle as decisões do jogador.`;

app.post('/api/story', async (req, res) => {
  const { premise, genre, tone, history = [] } = req.body || {};
  if (!premise?.trim()) return res.status(400).json({ error: 'Descreva a história base.' });
  if (!nexakey) return res.status(503).json({ error: 'A IA ainda não foi configurada. Adicione NEXA_API_KEY nas variáveis do servidor.' });
  const context = history.length ? `\n\nHISTÓRIA ATÉ AGORA:\n${history.map((h) => `${h.text}\nEscolha: ${h.choice || 'início'}`).join('\n\n')}` : '';
  const prompt = `Crie o próximo trecho de uma história interativa.\nPremissa: ${premise}\nGênero: ${genre || 'aventura'}\nTom: ${tone || 'cinematográfico'}${context}`;
  try {
    const response = await fetch(`${nexabase}/v1/messages`, { method: 'POST', headers: { 'Authorization': `Bearer ${nexakey}`, 'Content-Type': 'application/json', 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model: process.env.NEXA_MODEL || 'claude-fable-5-2', max_tokens: 1200, system, messages: [{ role: 'user', content: prompt }] }) });
    const message = await response.json();
    if (!response.ok) throw new Error(message?.error?.message || 'Nexa API error');
    const raw = message.content?.[0]?.text || '';
    const parsed = JSON.parse(raw.replace(/^```json\s*|\s*```$/g, ''));
    res.json(parsed);
  } catch (error) { console.error(error); res.status(500).json({ error: 'Não consegui gerar o próximo capítulo. Tente novamente.' }); }
});

app.post('/api/image', async (req, res) => {
  const { prompt } = req.body || {};
  if (!prompt?.trim()) return res.status(400).json({ error: 'Não há cena para ilustrar.' });
  if (!nexakey) return res.status(503).json({ error: 'A IA ainda não foi configurada.' });
  const imageSystem = 'Você é um ilustrador de contos de fadas. Crie imagens com atmosfera de livro ilustrado clássico: magia suave, luz dourada, paleta pastel, detalhes encantados, natureza exuberante e composição cinematográfica. Responda SOMENTE com um SVG válido, sem markdown ou explicações. Use viewBox="0 0 1024 600", formas e gradientes para representar a cena. Não use imagens externas, scripts ou links.';
  try {
    const response = await fetch(`${nexabase}/v1/messages`, { method: 'POST', headers: { 'Authorization': `Bearer ${nexakey}`, 'Content-Type': 'application/json', 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model: process.env.NEXA_IMAGE_MODEL || 'nano-banana', max_tokens: 1800, system: imageSystem, messages: [{ role: 'user', content: `Crie uma ilustração SVG panorâmica para esta cena: ${prompt}` }] }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data?.error?.message || `A API recusou a solicitação (${response.status}).`);
    const svg = data.content?.[0]?.text?.replace(/^```svg\s*|\s*```$/g, '').trim();
    if (!svg?.startsWith('<svg') || !svg.includes('</svg>')) throw new Error('A IA não retornou uma ilustração SVG válida.');
    res.json({ url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` });
  } catch (error) { console.error(error); res.status(500).json({ error: error.message || 'Não consegui gerar a imagem desta cena.' }); }
});

app.get('*', (_, res) => res.sendFile(process.cwd() + '/public/index.html'));
export const server = app.listen(port, () => console.log(`Jogo de Histórias rodando em http://localhost:${port}`));
