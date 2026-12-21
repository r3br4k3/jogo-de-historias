import 'dotenv/config';
import express from 'express';
import Anthropic from '@anthropic-ai/sdk';

const app = express();
const port = process.env.PORT || 3000;
const anthropic = process.env.ANTHROPIC_API_KEY ? new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY }) : null;
app.use(express.json({ limit: '1mb' }));
app.use(express.static('public'));

const system = `Você é um mestre de histórias interativas em português do Brasil. Continue a história com prosa cinematográfica, concreta e envolvente. Sempre responda SOMENTE JSON válido, sem markdown, no formato: {"title": "...", "text": "...", "choices": [{"id":"a","label":"...","hint":"..."},{"id":"b","label":"...","hint":"..."},{"id":"c","label":"...","hint":"..."}], "isEnding": false}. Cada escolha deve levar a uma direção realmente diferente. Use 3 escolhas curtas, interessantes e sem revelar o resultado. Quando a história atingir um clímax satisfatório, retorne 0 escolhas e isEnding true. Nunca controle as decisões do jogador.`;

app.post('/api/story', async (req, res) => {
  const { premise, genre, tone, history = [] } = req.body || {};
  if (!premise?.trim()) return res.status(400).json({ error: 'Descreva a história base.' });
  if (!anthropic) return res.status(503).json({ error: 'A IA ainda não foi configurada. Adicione ANTHROPIC_API_KEY no arquivo .env.' });
  const context = history.length ? `\n\nHISTÓRIA ATÉ AGORA:\n${history.map((h) => `${h.text}\nEscolha: ${h.choice || 'início'}`).join('\n\n')}` : '';
  const prompt = `Crie o próximo trecho de uma história interativa.\nPremissa: ${premise}\nGênero: ${genre || 'aventura'}\nTom: ${tone || 'cinematográfico'}${context}`;
  try {
    const message = await anthropic.messages.create({ model: 'claude-3-5-haiku-latest', max_tokens: 1200, system, messages: [{ role: 'user', content: prompt }] });
    const raw = message.content[0]?.text || '';
    const parsed = JSON.parse(raw.replace(/^```json\s*|\s*```$/g, ''));
    res.json(parsed);
  } catch (error) { console.error(error); res.status(500).json({ error: 'Não consegui gerar o próximo capítulo. Tente novamente.' }); }
});

app.get('*', (_, res) => res.sendFile(process.cwd() + '/public/index.html'));
app.listen(port, () => console.log(`Jogo de Histórias rodando em http://localhost:${port}`));
