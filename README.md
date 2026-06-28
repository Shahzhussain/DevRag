# DevRAG — Developer Knowledge RAG System

A production-style Retrieval-Augmented Generation (RAG) system built for engineering teams. Ingests technical documentation, code repositories, incident reports, and architecture diagrams to provide contextual answers, accelerate onboarding, and reduce troubleshooting time.

---

## What It Does

Engineers waste hours hunting across Confluence, GitHub, Slack threads, and runbooks for answers they need right now. DevRAG indexes all of it and lets you ask plain English questions — getting back cited, grounded answers in seconds.

**Ask things like:**
- *"How do I restart a Kubernetes deployment?"*
- *"What caused the Cloudflare outage and how was it resolved?"*
- *"How does FastAPI handle background tasks?"*
- *"What does this architecture diagram show?"*

---

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                     React Frontend                       │
│          Chat UI · Source Citations · Type Badges        │
└──────────────────────┬──────────────────────────────────┘
                       │ HTTP (REST)
┌──────────────────────▼──────────────────────────────────┐
│                  FastAPI Backend                         │
│              /ask · /health · CORS                       │
└────────┬─────────────────────────┬───────────────────────┘
         │                         │
┌────────▼────────┐    ┌──────────▼──────────┐
│  Qdrant Vector  │    │    Groq API          │
│  DB (local)     │    │  llama-3.1-8b-instant│
│  devrag_main    │    │  ~1-2s responses     │
└────────▲────────┘    └─────────────────────┘
         │
┌────────┴────────────────────────────────────────────────┐
│              Ingestion Pipeline (Python)                 │
│                                                          │
│  Docs (.md)      → Semantic chunking by ## headers       │
│  Code (.py)      → AST-aware chunking by function/class  │
│  Incidents (.txt)→ Whole-document chunks + metadata      │
│  Diagrams (.png) → VLM description via llava (Ollama)    │
│                                                          │
│  Embeddings: BAAI/bge-small-en-v1.5 (local, free)       │
└─────────────────────────────────────────────────────────┘
```

---

## Tech Stack

| Layer | Technology | Why |
|---|---|---|
| Ingestion | Python, `sentence-transformers` | Source-aware chunking per file type |
| Embeddings | `BAAI/bge-small-en-v1.5` | Local, free, strong retrieval quality |
| Vector DB | Qdrant (Docker) | Fast cosine similarity search, metadata filtering |
| Diagram VLM | `llava` via Ollama | Local vision model — no API cost |
| LLM | Groq (`llama-3.1-8b-instant`) | 1-2s responses on free tier |
| Backend | FastAPI + Uvicorn | Async, typed, auto-docs via Swagger |
| Frontend | React + Vite | Chat UI with source citations |

---

## Project Structure

```
devrag/
├── api/
│   ├── __init__.py
│   └── main.py              # FastAPI app — /ask and /health endpoints
├── core/
│   └── rag.py               # Reusable retrieval + generation module
├── data/
│   ├── docs/                # Markdown documentation (e.g. Kubernetes website)
│   ├── code/                # Python source files (e.g. FastAPI repo)
│   ├── incidents/           # Incident postmortems (.txt)
│   └── diagrams/            # Architecture diagrams (.png/.jpg/.svg)
├── frontend/                # React + Vite chat UI
│   └── src/
│       └── DevRAG.jsx       # Main chat component
├── devrag_setup.ipynb       # Environment setup + core RAG loop
├── ingest.ipynb             # Multi-source ingestion pipeline
├── fetch_incidents.py       # Auto-fetches public postmortems
├── requirements.txt
└── .env                     # GROQ_API_KEY (not committed)
```

---

## Getting Started

### Prerequisites

- Python 3.11+
- Docker Desktop (for Qdrant)
- Node.js 18+ (for frontend)
- [Ollama](https://ollama.com) (for diagram VLM)
- [Groq API key](https://console.groq.com) (free, no credit card)

### 1. Clone and set up environment

```powershell
git clone https://github.com/yourusername/devrag.git
cd devrag
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

### 2. Configure environment

Create a `.env` file in the project root:

```
GROQ_API_KEY=gsk_your_key_here
```

### 3. Start Qdrant

```powershell
docker run -p 6333:6333 -p 6334:6334 -v ${PWD}/qdrant_storage:/qdrant/storage qdrant/qdrant
```

### 4. Pull Ollama models

```powershell
# Add Ollama to PATH if needed
$env:PATH += ";$env:LOCALAPPDATA\Programs\Ollama"

ollama pull llama3.1:8b   # Text generation (local fallback)
ollama pull llava          # Vision model for diagram descriptions
```

### 5. Run ingestion

Open `ingest.ipynb` in VS Code, select the `Python (devrag)` kernel, and run all cells. This:
- Chunks all four source types with source-aware strategies
- Embeds everything using `bge-small-en-v1.5`
- Uploads to Qdrant collection `devrag_main`
- Saves updated `core/rag.py`

Expected time: ~10-20 minutes depending on corpus size and number of diagrams.

### 6. Start the backend

```powershell
uvicorn api.main:app --reload
```

API runs at `http://127.0.0.1:8000`. Test it:
- `GET /health` → `{"status": "ok"}`
- Interactive docs: `http://127.0.0.1:8000/docs`

### 7. Start the frontend

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Key Design Decisions

**Why source-aware chunking?**
A markdown section, a Python function, and an incident postmortem all have different optimal chunk boundaries. Splitting everything at 512 tokens loses semantic coherence in code (cuts mid-function) and loses cross-references in incidents. Each source type gets a chunking strategy that preserves its natural unit of meaning.

**Why local embeddings?**
`bge-small-en-v1.5` runs entirely on-device — no per-query API cost, no latency from a network call, and no data leaving the machine. For a system indexing potentially sensitive incident reports and internal code, this matters.

**Why Groq instead of local LLM for generation?**
Local LLMs (llama3.1:8b on CPU) take 60-120 seconds per response on typical developer hardware. Groq's inference hardware delivers the same model in 1-2 seconds on a free tier. The retrieval pipeline is identical either way — swapping the generation backend is a one-line config change.

**Why diagram VLM descriptions instead of image embeddings?**
Multi-modal vector search requires specialized infrastructure and embedding models. Describing diagrams with a vision model (llava) and embedding those text descriptions reuses the exact same retrieval pipeline as every other source type — no extra complexity, surprisingly good retrieval quality.

---

## Sample Queries by Source Type

| Source | Example Query |
|---|---|
| Docs | "What is a Kubernetes ReplicaSet?" |
| Docs | "How does Kubernetes handle container restarts?" |
| Code | "How do I add CORS middleware in FastAPI?" |
| Code | "How does FastAPI validate request bodies?" |
| Incident | "What caused the Cloudflare regex outage?" |
| Incident | "How did GitHub resolve the MySQL deadlock?" |
| Cross-source | "What are deployment best practices and what incidents have poor deployments caused?" |

---

## Roadmap

- [ ] Hybrid search (BM25 + vector) for better keyword matching
- [ ] Cross-encoder reranking (`bge-reranker`) for precision improvement
- [ ] Streaming responses (SSE) for faster perceived latency
- [ ] Metadata filtering (filter by source type, date, repo)
- [ ] Automatic re-ingestion on file change (Prefect/watchdog)
- [ ] English-only doc filtering (currently indexes all languages in k8s docs)
- [ ] Confluence / Notion connector for live ingestion

---

## Resume Talking Points

- Built a **multi-modal RAG pipeline** ingesting 4 source types with source-aware chunking strategies (semantic, AST-aware, whole-document, VLM-described)
- Designed a **fully local, zero-cost ingestion stack** using open-source embeddings and a local vision model — no per-query API costs at inference time
- Built a **FastAPI backend** with typed request/response models, CORS, and auto-generated Swagger docs
- Achieved **sub-2-second end-to-end latency** by routing generation to Groq's inference API while keeping retrieval local
- Architected for **production extensibility**: swappable LLM backends, pluggable ingestion sources, and a clean separation between retrieval (`core/rag.py`) and serving (`api/main.py`)
