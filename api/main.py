"""
api/main.py — FastAPI backend for DevRAG
"""
import os
from groq import Groq
from dotenv import load_dotenv
load_dotenv()
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from qdrant_client import QdrantClient
from sentence_transformers import SentenceTransformer

_groq_client = Groq(api_key=os.getenv("GROQ_API_KEY"))
GROQ_MODEL = "llama-3.1-8b-instant"
COLLECTION  = "devrag_main"

print("Loading embedder...")
_embedder = SentenceTransformer("BAAI/bge-small-en-v1.5")
print("Connecting to Qdrant...")
_qdrant = QdrantClient(url="http://localhost:6333")
print("Ready.")

app = FastAPI(title="DevRAG API")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

class AskRequest(BaseModel):
    question: str
    top_k: int = 4

class SourceChunk(BaseModel):
    source: str
    source_type: str
    score: float
    snippet: str

class AskResponse(BaseModel):
    answer: str
    sources: list[SourceChunk]

@app.get("/health")
def health():
    return {"status": "ok"}

@app.post("/ask", response_model=AskResponse)
def ask(req: AskRequest):
    if not req.question.strip():
        raise HTTPException(status_code=400, detail="question must not be empty")
    vector = _embedder.encode(req.question).tolist()
    chunks = _qdrant.query_points(collection_name=COLLECTION, query=vector, limit=req.top_k).points
    if not chunks:
        return AskResponse(answer="No relevant documents found.", sources=[])
    parts = []
    for c in chunks:
        tag  = c.payload.get("source_type", "unknown")
        src  = c.payload.get("source", "unknown")
        text = c.payload.get("text", "")[:400]
        parts.append(f"[{tag} | {src}]\n{text}")
    context = "\n\n---\n\n".join(parts)
    prompt = f"""You are a developer assistant. Answer using ONLY the context below.
Always respond in English regardless of the language of the source documents.
Cite source filenames in your answer. If context is insufficient, say so.

Context:
{context}

Question: {req.question}

Answer:"""

    completion = _groq_client.chat.completions.create(
        model=GROQ_MODEL,
        messages=[{"role": "user", "content": prompt}],
        max_tokens=500,
    )
    answer = completion.choices[0].message.content.strip()

    sources = [
        SourceChunk(
            source=c.payload.get("source", ""),
            source_type=c.payload.get("source_type", ""),
            score=round(c.score, 3),
            snippet=c.payload.get("text", "")[:200],
        )
        for c in chunks
    ]
    return AskResponse(answer=answer, sources=sources)