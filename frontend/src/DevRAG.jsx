import { useState, useRef, useEffect } from "react";

const API_URL = "http://127.0.0.1:8000";

const SOURCE_TYPE_COLORS = {
  doc:      { bg: "#1C2D3E", text: "#58A6FF", label: "DOC" },
  code:     { bg: "#1A2E1A", text: "#3FB950", label: "CODE" },
  incident: { bg: "#2E1A1A", text: "#F78166", label: "INC" },
  diagram:  { bg: "#251A2E", text: "#D2A8FF", label: "DIAG" },
  unknown:  { bg: "#1E1E1E", text: "#8B949E", label: "???" },
};

const SUGGESTED = [
  "How do I restart a Kubernetes deployment?",
  "What caused the Cloudflare outage?",
  "How does FastAPI handle background tasks?",
  "What are Kubernetes pods?",
];

function SourceChip({ source }) {
  const type = SOURCE_TYPE_COLORS[source.source_type] || SOURCE_TYPE_COLORS.unknown;
  const filename = source.source.replace(/\\/g, "/").split("/").pop();
  return (
    <div style={{
      display: "flex", alignItems: "flex-start", gap: 8,
      background: "#161B22", border: "1px solid #30363D",
      borderRadius: 6, padding: "8px 10px", marginTop: 6,
    }}>
      <span style={{
        background: type.bg, color: type.text,
        fontSize: 10, fontWeight: 700, fontFamily: "'JetBrains Mono', monospace",
        padding: "2px 6px", borderRadius: 4, flexShrink: 0, marginTop: 1,
        border: `1px solid ${type.text}33`,
      }}>{type.label}</span>
      <div style={{ minWidth: 0 }}>
        <div style={{
          color: type.text, fontSize: 12,
          fontFamily: "'JetBrains Mono', monospace",
          whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
        }}>{filename}</div>
        <div style={{
          color: "#8B949E", fontSize: 11, marginTop: 2,
          fontFamily: "'JetBrains Mono', monospace",
        }}>score: {source.score}</div>
        {source.snippet && (
          <div style={{
            color: "#6E7681", fontSize: 11, marginTop: 4,
            fontStyle: "italic", lineHeight: 1.4,
            display: "-webkit-box", WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical", overflow: "hidden",
          }}>{source.snippet}</div>
        )}
      </div>
    </div>
  );
}

function Message({ msg }) {
  const isUser = msg.role === "user";
  return (
    <div style={{
      display: "flex", flexDirection: "column",
      alignItems: isUser ? "flex-end" : "flex-start",
      marginBottom: 24,
    }}>
      <div style={{
        display: "flex", alignItems: "center", gap: 8, marginBottom: 6,
      }}>
        <div style={{
          width: 24, height: 24, borderRadius: "50%",
          background: isUser ? "#58A6FF22" : "#3FB95022",
          border: `1px solid ${isUser ? "#58A6FF" : "#3FB950"}`,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: 11, color: isUser ? "#58A6FF" : "#3FB950",
          fontFamily: "'JetBrains Mono', monospace", fontWeight: 700,
        }}>{isUser ? "U" : "AI"}</div>
        <span style={{ color: "#6E7681", fontSize: 12 }}>
          {isUser ? "You" : "DevRAG"}
        </span>
      </div>

      <div style={{
        maxWidth: "80%",
        background: isUser ? "#1C2D3E" : "#161B22",
        border: `1px solid ${isUser ? "#1F3A52" : "#30363D"}`,
        borderRadius: isUser ? "12px 12px 2px 12px" : "12px 12px 12px 2px",
        padding: "12px 16px",
      }}>
        {msg.role === "assistant" && msg.loading ? (
          <div style={{ display: "flex", gap: 4, alignItems: "center", padding: "4px 0" }}>
            {[0,1,2].map(i => (
              <div key={i} style={{
                width: 6, height: 6, borderRadius: "50%", background: "#58A6FF",
                animation: "pulse 1.2s ease-in-out infinite",
                animationDelay: `${i * 0.2}s`,
              }}/>
            ))}
          </div>
        ) : (
          <div style={{
            color: "#E6EDF3", fontSize: 14, lineHeight: 1.7,
            whiteSpace: "pre-wrap", wordBreak: "break-word",
          }}>{msg.content}</div>
        )}
      </div>

      {msg.sources && msg.sources.length > 0 && (
        <div style={{ maxWidth: "80%", width: "100%", marginTop: 8 }}>
          <div style={{ color: "#6E7681", fontSize: 11, marginBottom: 4,
            fontFamily: "'JetBrains Mono', monospace" }}>
            {msg.sources.length} source{msg.sources.length > 1 ? "s" : ""} retrieved
          </div>
          {msg.sources.map((s, i) => <SourceChip key={i} source={s} />)}
        </div>
      )}
    </div>
  );
}

export default function DevRAG() {
  const [messages, setMessages]   = useState([]);
  const [input, setInput]         = useState("");
  const [loading, setLoading]     = useState(false);
  const [apiStatus, setApiStatus] = useState("checking");
  const bottomRef = useRef(null);
  const inputRef  = useRef(null);

  useEffect(() => {
    fetch(`${API_URL}/health`)
      .then(r => r.ok ? setApiStatus("ok") : setApiStatus("error"))
      .catch(() => setApiStatus("error"));
  }, []);

  useEffect(() => {
  const last = messages[messages.length - 1];
  if (last?.role === "user" || last?.loading) {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }
}, [messages]);

  const send = async (question) => {
    const q = (question || input).trim();
    if (!q || loading) return;
    setInput("");
    setLoading(true);

    setMessages(prev => [
      ...prev,
      { role: "user", content: q },
      { role: "assistant", content: "", loading: true },
    ]);

    try {
      const res = await fetch(`${API_URL}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, top_k: 4 }),
      });
      const data = await res.json();
      setMessages(prev => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          role: "assistant",
          content: data.answer,
          sources: data.sources,
          loading: false,
        };
        return updated;
      });
    } catch (e) {
      setMessages(prev => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          role: "assistant",
          content: "Failed to reach the API. Make sure the FastAPI server is running.",
          loading: false,
        };
        return updated;
      });
    }
    setLoading(false);
    inputRef.current?.focus();
  };

  const handleKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
  };

  const isEmpty = messages.length === 0;

  return (
    <div style={{
      minHeight: "100vh", background: "#0D1117",
      display: "flex", flexDirection: "column",
      fontFamily: "'Inter', sans-serif", color: "#E6EDF3",
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;700&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        ::-webkit-scrollbar { width: 6px; }
        ::-webkit-scrollbar-track { background: #0D1117; }
        ::-webkit-scrollbar-thumb { background: #30363D; border-radius: 3px; }
        textarea:focus { outline: none; }
        @keyframes pulse {
          0%, 100% { opacity: 0.3; transform: scale(0.8); }
          50% { opacity: 1; transform: scale(1); }
        }
      `}</style>

      {/* Header */}
      <div style={{
        borderBottom: "1px solid #21262D",
        padding: "14px 24px",
        display: "flex", alignItems: "center", justifyContent: "space-between",
        background: "#161B22", position: "sticky", top: 0, zIndex: 10,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            fontFamily: "'JetBrains Mono', monospace", fontWeight: 700,
            fontSize: 18, color: "#58A6FF", letterSpacing: -0.5,
          }}>DevRAG</div>
          <div style={{
            background: "#1C2D3E", border: "1px solid #1F3A52",
            color: "#58A6FF", fontSize: 10, fontFamily: "'JetBrains Mono', monospace",
            padding: "2px 8px", borderRadius: 20,
          }}>v0.1</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <div style={{
            width: 7, height: 7, borderRadius: "50%",
            background: apiStatus === "ok" ? "#3FB950" : apiStatus === "error" ? "#F78166" : "#E3B341",
            boxShadow: apiStatus === "ok" ? "0 0 6px #3FB950" : "none",
          }}/>
          <span style={{ fontSize: 12, color: "#8B949E", fontFamily: "'JetBrains Mono', monospace" }}>
            {apiStatus === "ok" ? "API connected" : apiStatus === "error" ? "API offline" : "connecting..."}
          </span>
        </div>
      </div>

      {/* Main */}
      <div style={{ flex: 1, overflowY: "auto", padding: "24px 0" }}>
        <div style={{ maxWidth: 800, margin: "0 auto", padding: "0 24px" }}>

          {isEmpty && (
            <div style={{ textAlign: "center", paddingTop: 60 }}>
              <div style={{
                fontFamily: "'JetBrains Mono', monospace", fontSize: 36,
                fontWeight: 700, color: "#58A6FF", marginBottom: 8,
              }}>DevRAG</div>
              <div style={{ color: "#8B949E", fontSize: 15, marginBottom: 8 }}>
                Developer knowledge at your fingertips
              </div>
              <div style={{ color: "#6E7681", fontSize: 13, marginBottom: 48 }}>
                Searches your docs, code, incidents, and architecture diagrams
              </div>

              <div style={{
                display: "grid", gridTemplateColumns: "1fr 1fr",
                gap: 10, maxWidth: 580, margin: "0 auto",
              }}>
                {SUGGESTED.map((q, i) => (
                  <button key={i} onClick={() => send(q)} style={{
                    background: "#161B22", border: "1px solid #30363D",
                    borderRadius: 8, padding: "12px 14px", color: "#8B949E",
                    fontSize: 13, cursor: "pointer", textAlign: "left",
                    lineHeight: 1.4, transition: "all 0.15s",
                  }}
                    onMouseEnter={e => {
                      e.target.style.borderColor = "#58A6FF44";
                      e.target.style.color = "#E6EDF3";
                    }}
                    onMouseLeave={e => {
                      e.target.style.borderColor = "#30363D";
                      e.target.style.color = "#8B949E";
                    }}
                  >{q}</button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg, i) => <Message key={i} msg={msg} />)}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Input */}
      <div style={{
        borderTop: "1px solid #21262D", background: "#161B22",
        padding: "16px 24px",
      }}>
        <div style={{ maxWidth: 800, margin: "0 auto" }}>
          <div style={{
            display: "flex", gap: 10, alignItems: "flex-end",
            background: "#0D1117", border: "1px solid #30363D",
            borderRadius: 10, padding: "10px 14px",
            transition: "border-color 0.15s",
          }}
            onFocusCapture={e => e.currentTarget.style.borderColor = "#58A6FF66"}
            onBlurCapture={e => e.currentTarget.style.borderColor = "#30363D"}
          >
            <textarea
              ref={inputRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKey}
              placeholder="Ask anything about your docs, code, or incidents..."
              disabled={loading || apiStatus !== "ok"}
              rows={1}
              style={{
                flex: 1, background: "transparent", border: "none",
                color: "#E6EDF3", fontSize: 14, resize: "none",
                fontFamily: "'Inter', sans-serif", lineHeight: 1.5,
                maxHeight: 120, overflowY: "auto",
              }}
              onInput={e => {
                e.target.style.height = "auto";
                e.target.style.height = Math.min(e.target.scrollHeight, 120) + "px";
              }}
            />
            <button
              onClick={() => send()}
              disabled={loading || !input.trim() || apiStatus !== "ok"}
              style={{
                background: loading || !input.trim() ? "#21262D" : "#58A6FF",
                border: "none", borderRadius: 6, padding: "7px 14px",
                color: loading || !input.trim() ? "#6E7681" : "#0D1117",
                fontSize: 13, fontWeight: 600, cursor: loading || !input.trim() ? "default" : "pointer",
                transition: "all 0.15s", flexShrink: 0, fontFamily: "'Inter', sans-serif",
              }}
            >{loading ? "..." : "Ask"}</button>
          </div>
          <div style={{
            color: "#6E7681", fontSize: 11, marginTop: 8, textAlign: "center",
            fontFamily: "'JetBrains Mono', monospace",
          }}>
            Enter to send · Shift+Enter for new line · {" "}
            <span style={{ color: "#3FB950" }}>docs</span> {" "}
            <span style={{ color: "#58A6FF" }}>code</span> {" "}
            <span style={{ color: "#F78166" }}>incidents</span> {" "}
            <span style={{ color: "#D2A8FF" }}>diagrams</span>
          </div>
        </div>
      </div>
    </div>
  );
}
