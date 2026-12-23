<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="frontend/public/icon-night.svg">
  <img src="frontend/public/icon-paper.svg" width="72" alt="">
</picture>

# Synapse

**Toda pergunta acende outras.**

Escreva um assunto. O Synapse desenha as ideias como neurônios e mostra como uma leva à outra.

[**Abrir o Synapse →**](https://synapse-mapa.vercel.app/)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/inicio-noite.png">
  <img alt="Tela inicial do Synapse" src="docs/img/inicio-papel.png">
</picture>

> O back-end usa planos gratuitos: depois de um tempo parado, a primeira busca pode levar até 1 minuto.

## Da pergunta ao mapa

A IA lê o assunto e devolve as primeiras ideias, ligadas entre si.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/busca-noite.webp">
  <img alt="Digitando uma pergunta e vendo os neurônios nascerem" src="docs/img/busca-papel.webp">
</picture>

## Um mapa que dá para girar

Arraste para girar, aproxime com a rolagem e volte ao começo com um botão.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/mapa-noite.webp">
  <img alt="Girando o mapa de neurônios" src="docs/img/mapa-papel.webp">
</picture>

## Cada ideia, explicada

Clique em um neurônio para ler o que ele tem a ver com a sua pergunta.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/ideia-noite.webp">
  <img alt="Abrindo o painel de uma ideia" src="docs/img/ideia-papel.webp">
</picture>

## Expandir ou contra-argumentar

Peça desdobramentos (em verde) ou contrapontos (em vinho), e o mapa cresce a partir daquela ideia.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/expansao-noite.webp">
  <img alt="Novas ideias brotando de um neurônio" src="docs/img/expansao-papel.webp">
</picture>

## Também em texto

A mesma pesquisa como leitura, com um neurônio para cada ideia.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/texto-noite.webp">
  <img alt="Lendo a pesquisa em texto" src="docs/img/texto-papel.webp">
</picture>

## A inteligência artificial por dentro

API assíncrona em Python e FastAPI, com o Google Gemini integrado pelo LangChain.

**Orquestração de modelos**

- Roteador próprio com modelo preferido e modelos reserva: se um falha, o próximo assume.
- *Request hedging*: passou de 5 s sem resposta, outro modelo é chamado em paralelo e vale quem responder primeiro.
- *Circuit breaker*: o modelo que falhou fica um tempo de fora, e o tempo cresce conforme o tipo e a repetição do erro.
- Limite de 12 s por tentativa e 40 s no total.

**Respostas confiáveis**

- Saída estruturada e validada com Pydantic.
- O modelo decide só o conteúdo. Identificadores, duplicidades, colisões e integridade das ligações são resolvidos por código determinístico e testado.
- Três prompts diferentes: criar o mapa, expandir uma ideia e contra-argumentar.

**Cache e proteção**

- Duas camadas: memória (LRU com expiração) e Redis, por 24 h.
- Pedidos iguais feitos ao mesmo tempo dividem uma única chamada à IA.
- Limite de pedidos por IP, e a API segue funcionando se o Redis ou o banco caírem.

## Desempenho

| Onde | Resultado |
| :--- | :--- |
| Resposta da IA | 2 a 5 s com o modelo escolhido em medições próprias ([script de benchmark](backend/scripts/benchmark_ai.py)) |
| Tokens por chamada | cerca de 30% a menos na busca, 70% a menos na expansão e 25% a menos nos textos |
| Primeira busca | clientes da IA criados antes, fora do *event loop*, para não travar o servidor |
| Interface | 228 KB de JavaScript (76 KB comprimido), com desenho próprio em canvas 2D |
| Imagens Docker | 88% menores no front (681 → 79 MB) e 45% no back (667 → 364 MB) |

Para os prompts gastarem menos, o modelo deixou de escrever o que ninguém lia: os textos de cada ideia são pedidos só quando abertos, e o que é mecânico saiu do prompt e foi para o código.

## Tecnologias

| Parte | Tecnologias |
| :--- | :--- |
| Interface | React, TypeScript, Vite, Zustand, TanStack Query, canvas 2D |
| API | Python, FastAPI, Pydantic, LangChain, Google Gemini |
| Dados | PostgreSQL (SQLAlchemy assíncrono, asyncpg, Alembic) e Redis |
| Testes e entrega | 101 testes (80 Pytest e 21 Vitest), GitHub Actions, Docker e Nginx |
| Publicação | Vercel (interface) e Render (API) |

A API também roda em **AWS Lambda**: infraestrutura como código com AWS SAM, IAM de privilégio mínimo, segredos no SSM, logs, métricas e alarmes no CloudWatch e deploy pelo GitHub Actions sem chaves fixas ([guia](docs/deploy-aws.md)).

## Rodando na sua máquina

Você precisa de Node 22, Python 3.13 e uma chave do [Google AI Studio](https://aistudio.google.com/).

**API**

```bash
cd backend
python -m venv venv
source venv/Scripts/activate   # Linux e macOS: source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env           # preencha GOOGLE_API_KEY
uvicorn main:app --reload
```

**Interface**, em outro terminal:

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Abra `http://localhost:5173`. Para ver a interface sem a API, use `VITE_MOCK_API=true` no `.env` do front.

Com Docker, depois de preencher `backend/.env`, `docker compose up --build` sobe tudo.

## Conferências

```bash
cd frontend && npm run lint && npm run typecheck && npm test && npm run build
cd backend && pip install -r requirements-dev.txt && pytest
```
