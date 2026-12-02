import os

from pydantic import SecretStr
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_openai import ChatOpenAI

from pinecone_store import search_program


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
    excerpts = search_program(question, program)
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

    system_message = SystemMessage(
        content=SYSTEM_PROMPT.format(
            university=program["university"],
            program=program["program"],
            context="\n\n".join(context),
        )
    )
    history_messages = []
    for turn in recent_turns[-6:]:
        content = turn["content"][:1500]
        if turn["role"] == "user":
            history_messages.append(HumanMessage(content=content))
        elif turn["role"] == "assistant":
            history_messages.append(AIMessage(content=content))
    messages = [system_message, *history_messages, HumanMessage(content=question)]


    google_api_key = os.getenv("GOOGLE_API_KEY")
    groq_api_key = os.getenv("GROQ_API_KEY")
    openrouter_api_key = os.getenv("OPENROUTER_API_KEY")

    if not google_api_key:
        raise RuntimeError("Set GOOGLE_API_KEY.")
    if not groq_api_key:
        raise RuntimeError("Set GROQ_API_KEY.")
    if not openrouter_api_key:
        raise RuntimeError("Set OPENROUTER_API_KEY.")

    llms: list[BaseChatModel] = [
        ChatGoogleGenerativeAI(
            model="gemini-3.5-flash-lite",
            google_api_key=google_api_key,
            temperature=0,
        ),
        ChatOpenAI(
            model="openai/gpt-oss-120b",
            api_key=SecretStr(groq_api_key),
            base_url="https://api.groq.com/openai/v1",
            temperature=0,
        ),
        ChatOpenAI(
            model="nvidia/nemotron-3-ultra-550b-a55b:free",
            api_key=SecretStr(openrouter_api_key),
            base_url="https://openrouter.ai/api/v1",
            temperature=0,
        )
    ]

    llm = llms[0].with_fallbacks(llms[1:])
    answer = llm.invoke(messages)

    content = answer.content
    if isinstance(content, list):
        answer_text = "\n".join(
            block if isinstance(block, str) else block.get("text", "")
            for block in content
            if isinstance(block, str)
            or (
                isinstance(block, dict)
                and block.get("type") in {None, "text", "output_text"}
                and not block.get("thought")
            )
        )
    else:
        answer_text = str(content)
    return {"answer": answer_text, "status": "answered", "citations": citations}