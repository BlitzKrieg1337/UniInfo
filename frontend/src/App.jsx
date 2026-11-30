import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { askQuestion, checkHealth, getPrograms } from "./api.js";
import { AppMark } from "./components/BrandMark.jsx";
import { UniversityPicker, MobileProgramPicker } from "./components/ProgramPickers.jsx";
import { Message } from "./components/ChatMessages.jsx";
import { StatusCapsule } from "./components/StatusCapsule.jsx";
const suggestions = [
  { icon: "01", title: "Entry requirements", question: "What are the entry requirements for this program?" },
  { icon: "02", title: "Tuition and fees", question: "What tuition fees are listed for this program?" },
  { icon: "03", title: "Course structure", question: "Which modules are included in this program?" },
];

export default function App() {
  const [programs, setPrograms] = useState([]);
  const [programsLoading, setProgramsLoading] = useState(true);
  const [connectionStatus, setConnectionStatus] = useState("checking");
  const [selectedUniversity, setSelectedUniversity] = useState("");
  const [selectedProgramId, setSelectedProgramId] = useState("");
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [chatError, setChatError] = useState("");
  const [conversationId, setConversationId] = useState(() => crypto.randomUUID());
  const conversationIdRef = useRef(conversationId);
  const conversationRef = useRef(null);
  const questionInputRef = useRef(null);
  const connectionRetryRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    let failures = 0;

    async function connect() {
      try {
        await checkHealth();
        const data = await getPrograms();
        if (cancelled) return;

        setPrograms(data.programs || []);
        setConnectionStatus("online");
        setProgramsLoading(false);
      } catch {
        if (cancelled) return;

        failures += 1;
        setConnectionStatus(failures >= 6 ? "offline" : "waking");
        connectionRetryRef.current = window.setTimeout(connect, 5000);
      }
    }

    connect();
    return () => {
      cancelled = true;
      window.clearTimeout(connectionRetryRef.current);
    };
  }, []);

  function reconnectUntilReady() {
    window.clearTimeout(connectionRetryRef.current);

    async function checkAgain() {
      try {
        await checkHealth();
        setConnectionStatus("online");
      } catch {
        setConnectionStatus("waking");
        connectionRetryRef.current = window.setTimeout(checkAgain, 5000);
      }
    }

    checkAgain();
  }

  useEffect(() => {
    const conversation = conversationRef.current;
    if (conversation) conversation.scrollTo({ top: conversation.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  useLayoutEffect(() => {
    const input = questionInputRef.current;
    if (!input) return;
    input.style.height = "auto";
    const maxHeight = Number.parseFloat(window.getComputedStyle(input).maxHeight) || 130;
    input.style.height = `${Math.min(input.scrollHeight, maxHeight)}px`;
    input.style.overflowY = input.scrollHeight > maxHeight ? "auto" : "hidden";
  }, [question]);

  const universities = useMemo(() => {
    const uniqueUniversities = new Map();
    programs.forEach((item) => uniqueUniversities.set(item.university_id, item.university));
    return [...uniqueUniversities].map(([id, name]) => ({ id, name }));
  }, [programs]);
  const availablePrograms = programs.filter((p) => p.university_id === selectedUniversity);
  const ready = Boolean(selectedUniversity && selectedProgramId);

  function resetConversation() {
    setMessages([]);
    setChatError("");
    setLoading(false);
    const nextConversationId = crypto.randomUUID();
    conversationIdRef.current = nextConversationId;
    setConversationId(nextConversationId);
  }

  function changeUniversity(value) {
    setSelectedUniversity(value);
    setSelectedProgramId("");
    resetConversation();
  }

  function changeProgram(value) {
    setSelectedProgramId(value);
    resetConversation();
  }

  async function sendMessage(text = question) {
    const cleanQuestion = text.trim();
    if (!cleanQuestion || !ready || loading) return;
    const requestConversationId = conversationId;
    const priorMessages = messages;
    const userMessage = { role: "user", content: cleanQuestion };
    setMessages((current) => [...current, userMessage]);
    setQuestion("");
    setLoading(true);
    setChatError("");

    try {
      const response = await askQuestion({
        conversation_id: requestConversationId,
        university_id: selectedUniversity,
        program_id: selectedProgramId,
        question: cleanQuestion,
        recent_turns: priorMessages.slice(-6).map(({ role, content }) => ({ role, content })),
      });
      if (conversationIdRef.current === requestConversationId) {
        setMessages((current) => [...current, {
          role: "assistant",
          content: response.answer,
          status: response.status,
          citations: response.citations || [],
        }]);
      }
    } catch (error) {
      if (conversationIdRef.current === requestConversationId) {
        setChatError(error.message);
        setMessages((current) => current.slice(0, -1));
        setQuestion(cleanQuestion);
        reconnectUntilReady();
      }
    } finally {
      if (conversationIdRef.current === requestConversationId) setLoading(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    sendMessage();
  }

  return (
    <div className="app-shell">
      <StatusCapsule status={connectionStatus} />
      <aside className="sidebar">
        <a className="brand" href="/" aria-label="UniInfo home">
          <AppMark />
          <span className="brand-name">UniInfo</span>
        </a>

        <div className="sidebar-intro">
          <span className="eyebrow">POSTGRADUATE GUIDE</span>
          <h1>Find clarity<br />in your next step.</h1>
          <p>Explore program details from official university information.</p>
        </div>

        <div className="selector-group university-picker">
          <label id="university-label" htmlFor="university">UNIVERSITY</label>
          <UniversityPicker universities={universities} value={selectedUniversity} loading={programsLoading} onChange={changeUniversity} />
        </div>
        <div className="program-picker" aria-labelledby="program-heading">
          <div className="program-picker-heading">
            <label id="program-heading">COURSE</label>
            {selectedUniversity && <span>{availablePrograms.length} available</span>}
          </div>
          {!selectedUniversity && <p className="picker-hint">Choose a university to see its courses.</p>}
          {selectedUniversity && availablePrograms.length > 0 && (
            <div className="program-options" role="radiogroup" aria-labelledby="program-heading">
              {availablePrograms.map((item, index) => (
                <label className={`program-option${selectedProgramId === item.program_id ? " is-selected" : ""}`} key={item.program_id} style={{ "--option-index": index }}>
                  <input
                    type="radio"
                    name="program"
                    value={item.program_id}
                    checked={selectedProgramId === item.program_id}
                    onChange={() => changeProgram(item.program_id)}
                  />
                  <span className="program-radio" aria-hidden="true" />
                  <span className="program-option-name">{item.program}</span>
                </label>
              ))}
            </div>
          )}
          {selectedUniversity && availablePrograms.length > 0 && (
            <MobileProgramPicker programs={availablePrograms} value={selectedProgramId} onChange={changeProgram} />
          )}
        </div>

      </aside>

      <main className="main-panel">

        <section className="conversation" ref={conversationRef} aria-live="polite">
          {messages.length === 0 ? (
            <div className="welcome">
              <div className="welcome-kicker"><span className="welcome-line" />YOUR NEXT CHAPTER STARTS HERE</div>
              <h2>{ready ? "What would you like to know?" : "A clearer view of what's next."}</h2>
              <p className="welcome-copy">
                {ready
                  ? "Ask about requirements, fees, modules, or deadlines. Answers are grounded in the selected program's sources."
                  : "Choose a university and program to explore the details that matter for your application."}
              </p>
              {ready && <div className="suggestions">
                {suggestions.map((item) => (
                  <button className="suggestion" key={item.title} onClick={() => sendMessage(item.question)}>
                    <span className="suggestion-number">{item.icon}</span>
                    <span>{item.title}</span>
                    <span className="suggestion-arrow">›</span>
                  </button>
                ))}
              </div>}
              {!ready && <div className="welcome-rule"><span /> Grounded in university sources <span /> Clear, program-specific answers</div>}
            </div>
          ) : (
            <div className="message-list">
              {messages.map((message, index) => <Message key={conversationId + "-" + index} message={message} />)}
              {loading && <article className="message message-assistant"><div className="message-avatar"><AppMark /></div><div className="message-body"><div className="message-name">UniInfo</div><div className="typing"><span /><span /><span /></div></div></article>}

            </div>
          )}
        </section>

        <footer className="composer-wrap">
          {chatError && <div className="chat-error" role="alert">{chatError}</div>}
          <form className="composer" onSubmit={submit}>
            <label className="sr-only" htmlFor="question">Ask a question about this program</label>
            <textarea
              ref={questionInputRef}
              id="question"
              rows="1"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); submit(event); } }}
              placeholder={connectionStatus !== "online" ? "Connecting to UniInfo..." : ready ? "Ask about requirements, fees, deadlines..." : "Choose a program to start asking"}
              disabled={!ready || loading || connectionStatus !== "online"}
            />
            <button className="send-button" type="submit" disabled={!ready || loading || connectionStatus !== "online" || !question.trim()} aria-label="Send question">›</button>
          </form>
          <div className="composer-note">UniInfo can make mistakes. Verify important details with the university.</div>
        </footer>
      </main>
    </div>
  );
}
