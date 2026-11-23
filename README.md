# Quiz ao vivo — Agentes (ITS / MAESTRO / CURSOR)

Apresentador + plateia no **mesmo site público**, sincronizados em tempo real.

## Publicar (GitHub → site online)

O código fica no GitHub. O site público (as duas telas) sobe no Render a partir deste repo:

1. Abra: [Deploy no Render](https://render.com/deploy?repo=https://github.com/felipeeoliveira/quiz-agentes-ao-vivo)
2. Entre com a conta GitHub
3. Clique **Apply** / **Create Web Service**
4. Aguarde o deploy (1–2 min)

Depois use:

| Tela | URL |
|------|-----|
| Plateia | `https://SEU-SERVICO.onrender.com/` |
| Apresentador | `https://SEU-SERVICO.onrender.com/presenter.html` |

As duas precisam ser **esse mesmo domínio** (não misturar localhost com GitHub).

## Local (teste no notebook)

1. `start.bat`
2. Apresentador: http://localhost:3000/presenter.html
3. Plateia: http://localhost:3000/

## Repo

https://github.com/felipeeoliveira/quiz-agentes-ao-vivo
