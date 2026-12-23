<div align="center">

<img src="frontend/public/icon-paper.svg" width="72" alt="">

# Synapse

**Toda pergunta acende outras.**

Escreva um assunto. O Synapse desenha as ideias como neurônios e mostra como uma leva à outra.

[**Abrir o Synapse →**](https://synapse-six-inky.vercel.app/)

</div>

![Tela inicial do Synapse](docs/img/inicio.png)

> O back-end usa planos gratuitos: depois de um tempo parado, a primeira busca pode levar até 1 minuto.

## Da pergunta ao mapa

A IA lê o assunto e devolve as primeiras ideias, ligadas entre si.

![Digitando uma pergunta e vendo os neurônios nascerem](docs/img/busca.gif)

## Um mapa que dá para girar

Arraste para girar, aproxime com a rolagem e volte ao começo com um botão.

![Girando o mapa de neurônios](docs/img/mapa.gif)

## Cada ideia, explicada

Clique em um neurônio para ler o que ele tem a ver com a sua pergunta.

![Abrindo o painel de uma ideia](docs/img/ideia.gif)

## Expandir ou contra-argumentar

Peça desdobramentos (em verde) ou contrapontos (em vinho), e o mapa cresce a partir daquela ideia.

![Novas ideias brotando de um neurônio](docs/img/expansao.gif)

## Também em texto

A mesma pesquisa como leitura, com um neurônio para cada ideia.

![Lendo a pesquisa em texto](docs/img/texto.gif)

## Como é feito

| Parte | Tecnologias |
| :--- | :--- |
| Interface | React, TypeScript, Vite, Zustand, TanStack Query e um desenho próprio em canvas 2D |
| API | FastAPI e Pydantic |
| IA | Google Gemini via LangChain |
| Cache e histórico (opcionais) | Redis e PostgreSQL |
| Publicação | Vercel (interface) e Render (API); [guia para AWS Lambda](docs/deploy-aws.md) |

```mermaid
sequenceDiagram
    participant P as Pessoa
    participant I as Interface
    participant A as API
    participant G as Gemini
    P->>I: escreve um assunto
    I->>A: POST /api/generate-graph
    A->>G: pede as ideias e as ligações
    G-->>A: JSON
    A-->>I: mapa validado
    I-->>P: neurônios na tela
```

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
