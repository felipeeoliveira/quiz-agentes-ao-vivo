# Quiz ao vivo — Agentes (ITS / MAESTRO / CURSOR)

Quiz interativo para reunião (~80 pessoas): a plateia responde no celular e os resultados aparecem na tela do apresentador em tempo real.

**Sem instalação de pacotes npm** — usa apenas Node.js nativo.

## Como usar no dia da reunião

1. Conecte o notebook do apresentador na mesma rede Wi‑Fi que a plateia (ou use hotspot do notebook).
2. Dê dois cliques em `start.bat`.
3. Abra no projetor: [http://localhost:3000/presenter.html](http://localhost:3000/presenter.html)
4. A plateia entra pelo **QR Code** da tela (ou pelo link mostrado).
5. No painel esquerdo, libere **Pergunta 1**, depois 2, 3 e 4 nos momentos desejados.
6. Use **Fechar respostas** para travar o gráfico antes de comentar.

## Perguntas

1. Uso do agente ITS (+ barra de horas 1–20 se Sempre / Às vezes)
2. Uso do agente MAESTRO (+ barra de horas 1–20 se Sempre / Às vezes)
3. Uso do agente CURSOR (+ barra de horas 1–20 se Sempre / Às vezes)
4. Aberta: o que dificulta estar próximo do cliente no campo

## Controles do apresentador

| Ação | Efeito |
|------|--------|
| Clique em Pergunta 1–4 | Libera essa pergunta e abre respostas |
| Fechar respostas | Ninguém envia mais; gráficos ficam fixos |
| Abrir respostas | Reabre a pergunta atual |
| Tela de entrada (QR) | Volta ao lobby |
| Zerar tudo | Apaga todas as respostas |

## Requisitos

- Node.js (portátil em `.tools\node` ou instalado no sistema)
- Porta `3000` livre
- Celulares precisam alcançar o IP da máquina do apresentador na rede local

## Dica de rede

Se o QR mostrar um IP (ex.: `http://192.168.x.x:3000/`), a plateia precisa estar na **mesma Wi‑Fi**. Em redes corporativas com isolamento de clientes, use o hotspot do notebook.
