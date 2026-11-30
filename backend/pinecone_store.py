from pathlib import Path
import os

from dotenv import load_dotenv

from pinecone import Pinecone, RetryConfig

load_dotenv(Path(__file__).resolve().parent / ".env")
NAMESPACE = os.getenv("PINECONE_NAMESPACE", "uniinfo")


def get_index():
    api_key = os.getenv("PINECONE_API_KEY")
    index_name = os.getenv("PINECONE_INDEX_NAME")
    if not api_key or not index_name:
        raise RuntimeError("Pinecone is not configured. Set PINECONE_API_KEY and PINECONE_INDEX_NAME.")
    # Bound retrieval time and disable long SDK retry/backoff cycles.
    client = Pinecone(api_key=api_key, timeout=15, retry_config=RetryConfig(max_retries=0))
    return client.index(name=index_name)


def search_program(question, program, top_k=8):
    response = get_index().documents.search(
        namespace=NAMESPACE,
        top_k=top_k,
        score_by=[{"type": "embed", "field": "chunk_text", "query": question}],
        filter={"$and": [
            {"university_id": {"$eq": program["university_id"]}},
            {"program_id": {"$eq": program["program_id"]}},
        ]},
        include_fields=["chunk_text", "source_url"],
    )
    results = []
    for match in getattr(response, "matches", []):
        fields = getattr(match, "fields", None)

        def value(name, default=None):
            item = getattr(match, name, None)
            if item is not None:
                return item
            return fields.get(name, default) if isinstance(fields, dict) else default

        text = value("chunk_text", "")
        if text:
            results.append({
                "text": text,
                "source_url": value("source_url", program.get("source_url")),
            })
    return results


def replace_program_records(program_id, records, content_hash):
    """Upload a course snapshot, then delete older versions of that course.

    Other courses in the namespace are left untouched.
    """
    index = get_index()
    index.documents.upsert(namespace=NAMESPACE, documents=records)
    index.documents.delete(
        namespace=NAMESPACE,
        filter={"$and": [
            {"program_id": {"$eq": program_id}},
            {"content_hash": {"$ne": content_hash}},
        ]},
    )
