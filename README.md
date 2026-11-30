# UniInfo

UniInfo answers postgraduate program questions using official university information.

## Architecture

- Frontend: JavaScript, React, and Vite
- Backend: FastAPI, Gemini, and Pinecone hosted embeddings
- Program list: backend/programs.json
- Course information: Markdown files under data/

## One-time data update and ingestion

The 22 course Markdown files under `data/<University>/` are the curated source of truth. They summarize official course pages, modules or syllabus information where published, entry details, and fees for the 2027/28 intake where available. Each file and catalog entry records its official source and the date checked. Course details and fees can change, so review the source links before relying on them.

Preview ingestion from the repository root before writing to Pinecone:

~~~powershell
.\backend\.venv\Scripts\python.exe backend\ingest.py --all
~~~

Review the program names, file paths, hashes, and chunk counts. Then upload all programs to the configured Pinecone namespace:

~~~powershell
.\backend\.venv\Scripts\python.exe backend\ingest.py --all --apply
~~~

The ingestion command hashes each Markdown file so repeated uploads are stable. It uploads the new records, then removes older records for that program. Pinecone is not updated until --apply is supplied.

Each Pinecone document stores the chunk text, the official course URL, and the `university_id` and `program_id` used to filter retrieval to the selected course. A `content_hash` is also stored solely so ingestion can remove an older snapshot after uploading a new one. The record ID contains the program ID, content hash, and chunk number. No section, source title, or verification-date metadata is stored.

## Pinecone setup

Create the Pinecone index in the Pinecone console with a `chunk_text` string field using the integrated `llama-text-embed-v2` embedding model (1024 dimensions). Then copy `backend/.env.example` to `backend/.env` and set the Pinecone and Gemini keys, index name, and namespace. `GEMINI_MODEL` is attempted first; temporary API failures fall through the comma-separated `GEMINI_FALLBACK_MODELS` list. Never commit real keys. The namespace defaults to `uniinfo`. The running app does not create or manage the index.

## Chat memory

Chat turns remain in browser memory for the current selection. Changing university or program clears the chat. Retrieval is filtered by both university and program IDs. No accounts or saved chats are included.
