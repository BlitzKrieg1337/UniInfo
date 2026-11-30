import argparse
import hashlib
import json
import sys
from pathlib import Path

from dotenv import load_dotenv

from pinecone_store import replace_program_records

load_dotenv(Path(__file__).resolve().parent / ".env")
ROOT = Path(__file__).resolve().parent.parent
CATALOG_PATH = Path(__file__).resolve().parent / "programs.json"


# Split course text into chunks for Pinecone; overlap keeps context across chunk boundaries.
def chunk_markdown(markdown, chunk_size=2200, overlap=250):
    """Split Markdown into readable chunks, keeping a little context between chunks."""
    if chunk_size <= 0 or overlap < 0 or overlap >= chunk_size:
        raise ValueError("Chunk size must be positive and overlap must be smaller than size.")

    paragraphs = [part.strip() for part in markdown.split("\n\n") if part.strip()]
    blocks = []

    for paragraph in paragraphs:
        current_block = ""
        for line in paragraph.splitlines() or [paragraph]:
            if len(line) > chunk_size:
                if current_block:
                    blocks.append(current_block)
                    current_block = ""

                remaining = line.strip()
                while len(remaining) > chunk_size:
                    split_at = remaining.rfind(" ", 0, chunk_size + 1)
                    if split_at <= 0:
                        split_at = chunk_size
                    blocks.append(remaining[:split_at].rstrip())
                    remaining = remaining[split_at:].lstrip()
                if remaining:
                    blocks.append(remaining)
            elif current_block and len(current_block) + 1 + len(line) > chunk_size:
                blocks.append(current_block)
                current_block = line
            else:
                current_block = f"{current_block}\n{line}" if current_block else line

        if current_block:
            blocks.append(current_block)

    # Combine blocks into chunks and carry a short overlap into the next chunk.
    chunks = []
    current_chunk = ""
    for block in blocks:
        candidate = (current_chunk + "\n\n" + block).strip()
        if current_chunk and len(candidate) > chunk_size:
            chunks.append(current_chunk)
            room = chunk_size - len(block) - 2
            prefix_size = min(overlap, room) if room > 0 else 0
            prefix = current_chunk[-prefix_size:] if prefix_size else ""
            current_chunk = (prefix + "\n\n" + block).strip() if prefix else block
        else:
            current_chunk = candidate

    if current_chunk:
        chunks.append(current_chunk)
    return chunks

def prepare_program(program):
    """Read one catalog entry and prepare its Markdown as Pinecone records."""
    source_path = ROOT / Path(program["file"])
    if not source_path.is_file():
        raise ValueError(f"Source file is missing: {source_path}")
    source_url = program.get("source_url")
    if not source_url:
        raise ValueError(f"Official source_url is missing for {program.get('program_id', 'program')}")
    markdown = source_path.read_text(encoding="utf-8-sig").strip()
    if len(markdown) < 150:
        raise ValueError(f"Source is empty or unexpectedly short: {source_path}")

    # The hash gives each edited Markdown version a new set of record IDs.
    content_hash = hashlib.sha256(markdown.encode("utf-8")).hexdigest()[:16]
    chunks = chunk_markdown(markdown)
    # program_id/university_id filter search; source_url powers the source link.
    records = []
    for number, chunk in enumerate(chunks):
        record = {
            "_id": f"{program['program_id']}:{content_hash}:{number}",
            "chunk_text": chunk,
            "university_id": program["university_id"],
            "program_id": program["program_id"],
            "source_url": source_url,
            "content_hash": content_hash,
        }
        records.append(record)

    return {
        "program": program,
        "source_path": source_path,
        "content_hash": content_hash,
        "records": records,
    }


def main():
    """Preview the selected courses, or upload them when --apply is supplied."""
    parser = argparse.ArgumentParser(
        description="Preview or index curated UniInfo Markdown sources in Pinecone."
    )
    # Choose either one course or the full catalog; --apply is a separate opt-in.
    selection = parser.add_mutually_exclusive_group(required=True)
    selection.add_argument("--program", help="Program ID from programs.json")
    selection.add_argument("--all", action="store_true", help="Process every program in programs.json")
    parser.add_argument("--apply", action="store_true", help="Upload to Pinecone; default is preview only.")
    args = parser.parse_args()

    try:
        programs = json.loads(CATALOG_PATH.read_text(encoding="utf-8-sig"))
        if args.program:
            programs = [item for item in programs if item.get("program_id") == args.program]
            if not programs:
                raise ValueError(f"Unknown program ID: {args.program}")

        # Validate every selected source before any Pinecone write.
        plans = [prepare_program(program) for program in programs]
    except (OSError, ValueError, KeyError, json.JSONDecodeError) as error:
        parser.error(str(error))

    print(f"Programs: {len(plans)}")
    for plan in plans:
        program = plan["program"]
        print(f"\n{program['university']} - {program['program']} [{program['program_id']}]")
        print(f"  File: {plan['source_path']}")
        print(f"  Content hash: {plan['content_hash']}")
        max_chunk_chars = max(len(record["chunk_text"]) for record in plan["records"])
        print(f"  Chunks: {len(plan['records'])} (largest: {max_chunk_chars} characters)")

    # Default behavior is preview only; no Pinecone writes happen without --apply.
    if not args.apply:
        print("\nPreview only. Review the Markdown sources, then add --apply to upload.")
        return

    failures = []
    for plan in plans:
        program = plan["program"]
        try:
            # Replace this course snapshot without clearing other courses in the namespace.
            replace_program_records(program["program_id"], plan["records"], plan["content_hash"])
            print(f"Uploaded: {program['program_id']} ({len(plan['records'])} chunks)")
        except Exception as error:
            failures.append((program["program_id"], error))
            print(f"FAILED: {program['program_id']}: {error}", file=sys.stderr)

    if failures:
        print(f"\n{len(failures)} program(s) failed; successful programs remain indexed.", file=sys.stderr)
        raise SystemExit(1)
    print(f"\nIndexed {len(plans)} program(s) successfully.")


if __name__ == "__main__":
    main()
