import logging
import os

from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from langchain_google_genai import ChatGoogleGenerativeAI

from pinecone_store import search_program

logger = logging.getLogger("uniinfo.chat")

SYSTEM_PROMPT = """You are UniInfo, an assistant for postgraduate program information.

Use only the supplied source excerpts for program facts. Never invent a fee, deadline, requirement, module, or policy. If the excerpts do not cover the whole question, answer the parts they do support and clearly say what remains unknown instead of rejecting the whole question.

For questions about the user's own situation or a hypothetical case, answer the most relevant part directly. Compare the details they provide, such as an English score, degree, grades, modules, or work experience, with the matching published criteria. Give the best justified assessment: say whether the detail appears to meet a specific criterion, may be relevant, or cannot be assessed from the available information. Do not respond only with "I can't confirm" when you can still compare their details with a stated requirement. Keep the assessment focused on what they asked; do not list every program requirement unless it helps answer.

Clearly distinguish source facts from your inference and cite source facts with the matching markers. Compare scores directly with published thresholds only when they use the same scale; never invent a grade conversion or claim formal equivalence for a credential that the source does not recognize. Do not guarantee admission or estimate admission chances. Briefly tell the user to cross-check the assessment with the university, especially where formal eligibility, score bands, grade equivalence, or credential recognition is uncertain.

Use recent turns only to understand references such as "that deadline". The current question belongs to the selected program below. Keep the answer clear and concise. Cite claims with [1], [2], etc., matching the numbered excerpts. If sources disagree, explain the difference.
Answer directly in Markdown: use a short opening sentence followed by simple bullets when listing facts. Never use tables or multi-column layouts. Put each citation marker at the end of the sentence it supports. Use at most 6 bullets. Do not reproduce source excerpts in full or include internal metadata.

Selected university: {university}
Selected program: {program}

Source excerpts:
{context}
"""


def answer_question(question, recent_turns, program):
    recent = "\n".join(
        f"{turn['role'].upper()}: {turn['content'][:1500]}"
        for turn in recent_turns[-6:]
        if turn["role"] in {"user", "assistant"}
    )
    retrieval_query = f"{recent}\nCurrent question: {question}" if recent else question
    excerpts = search_program(retrieval_query, program)
    if not excerpts:
        return {
            "answer": "I couldn't find enough information in this program's indexed sources to answer confidently.",
            "status": "insufficient_evidence",
            "citations": [],
        }

    context = []
    citations = []
    for number, excerpt in enumerate(excerpts, start=1):
        context.append(f"[{number}]\n{excerpt['text']}")
        citations.append({"number": number, "source_url": excerpt["source_url"]})

    api_key = os.getenv("GOOGLE_API_KEY")
    if not api_key:
        raise RuntimeError("Gemini is not configured. Set GOOGLE_API_KEY on the backend.")
    system_message = SystemMessage(content=SYSTEM_PROMPT.format(
        university=program["university"],
        program=program["program"],
        context="\n\n".join(context),
    ))
    history_messages = []
    for turn in recent_turns[-6:]:
        content = turn["content"][:1500]
        if turn["role"] == "user":
            history_messages.append(HumanMessage(content=content))
        elif turn["role"] == "assistant":
            history_messages.append(AIMessage(content=content))
    messages = [system_message, *history_messages, HumanMessage(content=question)]

    primary_model = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
    fallback_models = [
        "gemini-3.6-flash",
        "gemini-3.8-flash",
        "gemini-3.1-flash-lite",
        "gemini-4-hydrogen",
        "gemini-3-flash-preview",
        "gemma-4-31b-it",
    ]
    fallback_models = [name for name in fallback_models if name != primary_model]
    model_names = list(dict.fromkeys([primary_model, *fallback_models]))
    answer = None
    last_error = None
    for model_name in model_names:
        model = ChatGoogleGenerativeAI(
            model=model_name,
            google_api_key=api_key,
            temperature=0,
            max_tokens=1200,
            request_timeout=12,
            retries=0,
        )
        try:
            answer = model.invoke(messages)
            break
        except Exception as error:
            status = getattr(error, "code", None)
            is_timeout = isinstance(error, TimeoutError) or "timeout" in type(error).__name__.lower()
            can_fallback = is_timeout or status in {404, 408, 429, 500, 502, 503, 504}
            if not can_fallback:
                raise
            last_error = error
            logger.warning("Gemini model %s failed (%s); trying the next configured model", model_name, status or type(error).__name__)
    if answer is None:
        if last_error is not None:
            raise last_error
        raise RuntimeError("No Gemini models are configured.")
    content = answer.content
    if isinstance(content, str):
        answer_text = content
    elif isinstance(content, list):
        # Gemini 2.5 can return text blocks alongside signature or thought
        # metadata. Only send user-facing text blocks to the frontend.
        text_parts = []
        for block in content:
            if isinstance(block, str):
                text_parts.append(block)
            elif isinstance(block, dict):
                block_text = block.get("text")
                if (
                    isinstance(block_text, str)
                    and block.get("type") in {None, "text", "output_text"}
                    and not block.get("thought")
                ):
                    text_parts.append(block_text)
            else:
                block_text = getattr(block, "text", None)
                if isinstance(block_text, str):
                    text_parts.append(block_text)
        answer_text = "\n".join(part for part in text_parts if part.strip())
    else:
        answer_text = str(content)
    return {"answer": answer_text, "status": "answered", "citations": citations}
