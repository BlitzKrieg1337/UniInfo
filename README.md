# UniInfo

UniInfo is a source-grounded assistant for exploring postgraduate programs at Irish universities. It retrieves information for the selected program and answers questions about published requirements, fees, modules, and other course details.

This rebuild uses a React frontend, a FastAPI backend, Pinecone for retrieval, and Gemini for answer generation.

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
    └── Gemini: answer from retrieved excerpts, with configured model fallbacks
             │
             └── Returns answer, status, and official source links
```

The Pinecone index uses its integrated embedding model on the `chunk_text` field. The app uses semantic similarity search; it does not currently use BM25 or hybrid retrieval.

The browser holds the conversation during the current page session and sends up to the last six turns with each question. There are no user accounts or server-side saved chats. Changing the selected university or program resets the conversation.

## Tech stack

- **Frontend:** React, Vite, JavaScript, CSS
- **Backend:** Python, FastAPI, Pydantic, Uvicorn
- **Retrieval:** Pinecone integrated embeddings and metadata filters
- **Answer generation:** Gemini through LangChain
- **Optional tracing:** LangSmith

## Repository layout

```text
UniInfo/
├── backend/
│   ├── chat.py              # retrieval context, Gemini prompt, model fallback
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

`backend/programs.json` supplies the university and program choices shown in the UI. It also maps each program ID to its Markdown file and official source URL. The Markdown files under `data/` contain the curated course information used for ingestion. The catalog records a last-verified date so source material can be reviewed later.

Pinecone records contain the text chunk, source URL, university ID, program ID, and content hash. The two IDs scope retrieval to the chosen course. The content hash lets ingestion replace an older version of one program without deleting other programs in the namespace.

## Pinecone setup and ingestion

Create the Pinecone index in the Pinecone console before ingesting. Configure the integrated embedding model on a string field named `chunk_text` (the current index setup uses `llama-text-embed-v2`, 1024 dimensions, cosine similarity). The application connects to an existing index; it does not create one.

Set `PINECONE_API_KEY`, `PINECONE_INDEX_NAME`, and `PINECONE_NAMESPACE` in `backend/.env`. The namespace defaults to `uniinfo`.

From the repository root, first preview the full catalog. Preview mode does not write to Pinecone:

```powershell
.\backend\.venv\Scripts\python.exe backend\ingest.py --all
```

Review the program names, source paths, hashes, and chunk counts. To upload the catalog:

```powershell
.\backend\.venv\Scripts\python.exe backend\ingest.py --all --apply
```

To preview or upload one program, use its `program_id` from `backend/programs.json`:

```powershell
.\backend\.venv\Scripts\python.exe backend\ingest.py --program "YOUR_PROGRAM_ID"
.\backend\.venv\Scripts\python.exe backend\ingest.py --program "YOUR_PROGRAM_ID" --apply
```

Ingestion validates the selected Markdown sources before writing. For each selected program it uploads the new chunks, then removes older chunks for that same program. Other programs in the namespace are left untouched.

## Local setup

### Requirements

- Python 3.10 or later
- Node.js and npm
- A Pinecone index configured as described above
- A Google AI API key for Gemini

### 1. Create the Python environment and install dependencies

Run these commands from the repository root in PowerShell:

```powershell
py -m venv backend\.venv
.\backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

Fill in the values in `backend/.env`. Never commit this file or share API keys publicly.

Required backend settings:

```env
PINECONE_API_KEY=...
PINECONE_INDEX_NAME=uniinfo
PINECONE_NAMESPACE=uniinfo
GOOGLE_API_KEY=...
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_FALLBACK_MODELS=gemini-3.5-flash,gemini-3.8-flash
ALLOWED_ORIGINS=http://localhost:5173
```

LangSmith settings in `backend/.env.example` are optional. The frontend API URL defaults to `http://localhost:8000`; `frontend/.env.example` shows the `VITE_API_BASE_URL` setting.

### 2. Start the backend

From the repository root, in one terminal:

```powershell
.\backend\.venv\Scripts\python.exe -m uvicorn main:app --app-dir backend --reload
```

The API runs at `http://localhost:8000`. Check `http://localhost:8000/health` for a healthy response. Interactive API documentation is at `http://localhost:8000/docs`.

### 3. Start the frontend

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open the local Vite URL shown in the terminal, normally `http://localhost:5173`.

## API endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Health check used by the frontend and hosting service |
| `GET` | `/api/programs` | Lists available universities and programs |
| `POST` | `/api/chat` | Retrieves program excerpts and generates an answer |

## Deployment

The frontend and API are deployed separately:

1. Deploy `backend/` as a Python web service on Render. Use `pip install -r requirements.txt` as the build command and `uvicorn main:app --host 0.0.0.0 --port $PORT` as the start command. Set the backend environment variables in Render and configure `/health` as the health-check path.
2. Deploy `frontend/` to Vercel with `npm run build` and `dist` as the output directory. Set `VITE_API_BASE_URL` to the Render API URL.
3. Set the backend's `ALLOWED_ORIGINS` to the frontend's exact deployed origin.

For branch testing, deploy the `uniinfo-v2` branch as a Vercel Preview and connect a separate Render service to that branch. Keep the existing production deployment on its current branch until the preview is tested.

The connection capsule reports when the API is connecting, waking, connected, or unavailable. Free hosting may sleep while idle, so the first request after a quiet period can take longer.

## Evaluation and observability

LangSmith tracing can be enabled with `LANGSMITH_TRACING=true` and `LANGSMITH_API_KEY`. The evaluation dataset and completed evaluation run are managed in LangSmith; the local evaluation runner is not part of this repository.

## Limitations

- The assistant can only answer from the current indexed source content; details absent from those sources remain unknown.
- University pages and course terms can change. Verify fees, deadlines, eligibility, and other important details with the university before applying.
- The project does not include authentication, user accounts, or persistent chat history.
