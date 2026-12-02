# UniInfo

UniInfo is a source-grounded assistant for exploring postgraduate programs at Irish universities. It retrieves information for the selected program and answers questions about published requirements, fees, modules, and other course details.

This rebuild uses a React frontend, a FastAPI backend, Pinecone for retrieval, and a three-provider LLM fallback chain: Gemini, Groq, then OpenRouter.

## What it does

- Browse 22 postgraduate programs across Trinity College Dublin, University College Dublin, and Dublin City University.
- Ask questions in natural language about one selected program.
- Retrieve relevant text from curated Markdown course files indexed in Pinecone.
- Filter every retrieval by both `university_id` and `program_id`.
- Return answers with links to the official course sources used.
- Compare a user's stated background with published criteria where the source supports a comparison, while asking them to verify important eligibility decisions with the university.
- Keep recent chat context for the current selection and clear the conversation when the university or program changes.

UniInfo does not predict admission chances or guarantee eligibility. If indexed sources do not support an answer, it should say what is unknown rather than invent details.

## Programs currently indexed

- **Dublin City University:** MSc in Finance; MSc in Digital Marketing; MSc in Computing; MSc in Business Analytics and Artificial Intelligence; MSc in Accounting.
- **Trinity College Dublin:** MSc in Marketing; MSc in International Management; MSc in Financial Risk Management; MSc in Finance; MSc in Economics; MSc Computer Science - Intelligent Systems; MSc Computer Science - Data Science; Master in Business Administration; LL.M. Laws.
- **University College Dublin:** PhD in Economics; MSc in Finance; MSc in Digital Marketing; MSc in Computer Science; MSc in Computational Physics; MSc in Business Analytics; MSc in Accounting & Financial Management; MSc Advanced Artificial Intelligence.

## How it works

```text
React + Vite
    │  GET /health, GET /api/programs, POST /api/chat
    ▼
FastAPI
    ├── programs.json: program catalog and selected program details
    ├── Pinecone: semantic retrieval filtered by university_id + program_id
    └── LLM fallback chain: Gemini → Groq → OpenRouter
             │
             └── Returns answer, status, and official source links
```

The Pinecone index uses its integrated embedding model on the `chunk_text` field. The app uses semantic similarity search; it does not currently use BM25 or hybrid retrieval.

## LLM fallback order

The answer-generation chain uses one model from each provider, in this order:

1. Gemini: `gemini-3.5-flash-lite`
2. Groq: `openai/gpt-oss-120b`
3. OpenRouter: `nvidia/nemotron-3-ultra-550b-a55b:free`

If a provider call fails, LangChain tries the next configured model. Set `GOOGLE_API_KEY`, `GROQ_API_KEY`, and `OPENROUTER_API_KEY` in the backend environment. This is a multi-provider LLM fallback chain for text answers.

The browser holds the conversation during the current page session and sends up to the last six turns with each question. There are no user accounts or server-side saved chats. Changing the selected university or program resets the conversation.

## Tech stack

- **Frontend:** React, Vite, JavaScript, CSS
- **Backend:** Python, FastAPI, Pydantic, Uvicorn
- **Retrieval:** Pinecone integrated embeddings and metadata filters
- **Answer generation:** Gemini, Groq, and OpenRouter through LangChain, tried in fallback order
- **Optional tracing:** LangSmith

## Repository layout

```text
UniInfo/
├── backend/
│   ├── chat.py              # retrieval context, prompt, multi-provider model fallback
│   ├── ingest.py            # preview and upload curated Markdown to Pinecone
│   ├── main.py              # health, program-list, and chat API endpoints
│   ├── pinecone_store.py    # Pinecone connection, filtered search, record updates
│   ├── programs.json        # program catalog and metadata
│   ├── requirements.txt
│   └── .env.example
├── data/
│   └── <University>/
│       └── <Program>.md     # curated program information
├── frontend/
│   ├── src/
│   │   ├── api.js           # requests from the frontend to FastAPI
│   │   ├── App.jsx          # page layout and chat state
│   │   ├── components/      # selectors, messages, branding, status capsule
│   │   └── styles.css
│   ├── package.json
│   └── .env.example
└── README.md
```

## Program catalog and source data

`backend/programs.json` supplies the university and program choices shown in the UI. It also maps each program ID to its Markdown file and official source URL. The Markdown files under `data/` hold the curated information used to ground answers. The catalog records a last-verified date so source material can be reviewed later.

## Requirements

- Python 3.10 or later
- Node.js and npm
- A Pinecone index
- API keys for Google AI (Gemini), Groq, and OpenRouter

## API endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Health check used by the frontend and hosting service |
| `GET` | `/api/programs` | Lists available universities and programs |
| `POST` | `/api/chat` | Retrieves program excerpts and generates an answer |

## Evaluation and observability

LangSmith tracing can be enabled with `LANGSMITH_TRACING=true` and `LANGSMITH_API_KEY`. The evaluation dataset and completed evaluation run are managed in LangSmith; the local evaluation runner is not part of this repository.

## Limitations

- The assistant can only answer from the current indexed source content; details absent from those sources remain unknown.
- University pages and course terms can change. Verify fees, deadlines, eligibility, and other important details with the university before applying.
- The project does not include authentication, user accounts, or persistent chat history.
