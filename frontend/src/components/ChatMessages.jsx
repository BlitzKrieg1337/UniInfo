import React from "react";
import { AppMark } from "./BrandMark.jsx";
function SourceCard({ source }) {
  const content = (
    <>
      <span className="source-icon" aria-hidden="true">›</span>

      <span className="source-copy">
        <strong>View university source</strong>
        <small>{source.source_url}</small>
      </span>
      <span className="source-arrow" aria-hidden="true">›</span>
    </>
  );
  return source.source_url
    ? <a className="source-card" href={source.source_url} target="_blank" rel="noreferrer">{content}</a>
    : <div className="source-card source-card-muted">{content}</div>;
}

function renderInline(text) {
  const cleanedText = text.replace(/\s*\[\s*\d+(?:\s*,\s*\d+)*\s*\]/g, "").replace(/\s+([.,;:])/g, "$1");
  return cleanedText.split(/(\*\*[^*]+\*\*)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }

    return part;
  });
}

function AnswerText({ content }) {
  return <div className="answer-text">{content.split("\n").map((line, index) => {
    const heading = line.match(/^#{1,4}\s+(.+)$/);
    const listItem = line.match(/^\s*([-*]|\d+\.)\s+(.+)$/);
    if (!line.trim()) return <div className="answer-spacer" key={index} />;
    if (heading) return <h3 key={index}>{renderInline(heading[1])}</h3>;
    if (listItem) return (
      <div className="answer-list-item" key={index}>
        <span className="answer-list-marker" aria-hidden="true">{/^\d/.test(listItem[1]) ? listItem[1] : "•"}</span>
        <span className="answer-list-copy">{renderInline(listItem[2])}</span>
      </div>
    );
    return <p key={index}>{renderInline(line)}</p>;
  })}</div>;
}

export function Message({ message }) {
  const sourceMap = new Map();
  const usedReferences = new Set(Array.from(message.content.matchAll(/\[(\d+)\]/g), ([, number]) => Number(number)));
  (message.citations || []).forEach((source, index) => {
    const key = source.source_url || `source-${index}`;
    if (!sourceMap.has(key)) sourceMap.set(key, { ...source, references: [] });
    sourceMap.get(key).references.push(Number(source.number || index + 1));
  });
  const sources = [...sourceMap.values()].map((source) => ({ ...source, references: source.references.filter((number) => usedReferences.has(number)) })).filter((source) => !usedReferences.size || source.references.length > 0);
  return (
    <article className={"message message-" + message.role}>
      <div className="message-avatar" aria-hidden="true">{message.role === "assistant" ? <AppMark /> : <svg className="message-avatar-user-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.25" /><path d="M5.5 20a6.5 6.5 0 0 1 13 0" /></svg>}</div>
      <div className="message-body">
        <div className="message-name">{message.role === "assistant" ? "UniInfo" : "You"}</div>
        {message.role === "assistant" ? <AnswerText content={message.content} /> : <p>{message.content}</p>}
        {message.status === "insufficient_evidence" && <div className="evidence-note">I couldn't find enough information in this program's sources to answer confidently.</div>}
        {sources.length > 0 && (
          <div className="citations">
            <div className="citation-label">SOURCES</div>
            {sources.map((source, index) => <SourceCard key={source.source_url || index} source={source} />)}
          </div>
        )}
      </div>
    </article>
  );
}
