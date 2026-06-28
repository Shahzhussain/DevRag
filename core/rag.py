
"""
core/rag.py — reusable RAG retrieval + answer function.
Runs 100% locally via Ollama — no API key, no cost.
Queries the real multi-source collection (docs, code, incidents, diagrams).
Import this from FastAPI or anywhere else: from core.rag import rag_answer
"""
import requests
from qdrant_client import QdrantClient
from sentence_transformers import SentenceTransformer

OLLAMA_URL = "http://localhost:11434"
OLLAMA_MODEL = "llama3.1:8b"

_qdrant = QdrantClient(url="http://localhost:6333")
_embedder = SentenceTransformer("BAAI/bge-small-en-v1.5")

COLLECTION = "devrag_main"

def _call_llm(prompt: str, max_tokens: int = 400) -> str:
    response = requests.post(
        f"{OLLAMA_URL}/api/generate",
        json={
            "model": OLLAMA_MODEL,
            "prompt": prompt,
            "stream": False,
            "options": {"num_predict": max_tokens},
        },
    )
    response.raise_for_status()
    return response.json()["response"].strip()

def rag_answer(question: str, top_k: int = 4) -> str:
    query_vector = _embedder.encode(question).tolist()
    results = _qdrant.query_points(collection_name=COLLECTION, query=query_vector, limit=top_k)

    context_parts = []
    for r in results.points:
        tag = r.payload.get("source_type", "unknown")
        src = r.payload.get("source", "unknown")
        context_parts.append(f"[{tag} | {src}]\n{r.payload['text']}")
    context = "\n\n---\n\n".join(context_parts)

    prompt = f"""You are a developer assistant. Answer using ONLY the context below.
Cite which source(s) you used (by filename) in your answer. If the context isn't
enough to answer, say so.

Context:
{context}

Question: {question}"""

    return _call_llm(prompt)
