# Quiz ao vivo — Agentes (ITS / MAESTRO / CURSOR)

Quiz interativo para reunião (~80 pessoas): a plateia responde no celular e os resultados aparecem na tela do apresentador em tempo real.

**Sem nome** — só clicar em Participar.  
**Sem pacotes npm** — Node.js nativo.

## Link no celular (importante)

O IP local (`192.168.x.x`) **costuma falhar** em Wi‑Fi corporativo (aparelhos isolados). Para funcionar no celular de qualquer rede:

1. Publique no GitHub com `publicar-github.bat` (login no navegador).
2. No [Render](https://render.com): **New → Web Service** → conecte o repo → Start Command `node server.js`.
3. Use a URL `https://….onrender.com` no projetor (QR) e no celular.

## Uso local (mesmo notebook / hotspot)

1. `start.bat`
2. Apresentador: `http://localhost:3000/presenter.html`
3. Plateia na **mesma rede do hotspot do notebook** (não na Wi‑Fi isolada da empresa).

## Perguntas

1. Agente ITS (+ horas 1–20 se Sempre/Às vezes)  
2. Agente MAESTRO (+ horas)  
3. Agente CURSOR (+ horas)  
4. Aberta: próximo do cliente no campo  

## Controles

| Ação | Efeito |
|------|--------|
| Pergunta 1–4 | Libera e abre respostas |
| Fechar respostas | Trava o gráfico |
| Abrir respostas | Reabre |
| Tela de entrada (QR) | Lobby |
| Zerar tudo | Apaga respostas |
