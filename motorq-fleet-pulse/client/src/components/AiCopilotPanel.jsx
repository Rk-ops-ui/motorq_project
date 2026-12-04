import { useState } from 'react';
import { Bot, Code2, Send, Sparkles } from 'lucide-react';
import { api } from '../api.js';

const STARTER_PROMPTS = [
  'Which EVs have battery below 25%?',
  'Show active fault codes and critical alerts',
  'Are any vehicles overheating?',
  'Summarize fleet health and speed over the last 24h',
];

export function AiCopilotPanel({ fleetId, onSelectVehicle }) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [showSql, setShowSql] = useState(true);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Hi! I am the Motorq FleetPulse Copilot. Ask natural-language questions about EV battery health, DTC fault codes, thermal anomalies, or fleet speed trends.',
      sqlTarget: 'PostgreSQL + ClickHouse',
      generatedSql: '-- Ready to translate fleet questions into SQL & live insights',
      referencedVehicles: [],
    },
  ]);

  const sendQuery = async (promptText) => {
    const clean = (promptText ?? question).trim();
    if (!clean || loading) return;

    setMessages((prev) => [...prev, { role: 'user', text: clean }]);
    setQuestion('');
    setLoading(true);

    try {
      const res = await api.askCopilot(clean, fleetId);
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.answer,
          sqlTarget: res.sqlTarget,
          generatedSql: res.generatedSql,
          provider: res.provider,
          referencedVehicles: res.referencedVehicles || [],
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: `Error querying Fleet Copilot: ${err.message}`,
          referencedVehicles: [],
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="section-header" style={{ marginBottom: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Sparkles size={18} color="#14b8a6" />
          <div>
            <h2>AI Fleet Copilot (NL-to-Telemetry & SQL Preview)</h2>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              Conversational enterprise interface over PostgreSQL + ClickHouse telemetry
            </span>
          </div>
        </div>

        <button className="btn btn-sm" onClick={() => setShowSql((s) => !s)}>
          <Code2 size={14} /> {showSql ? 'Hide SQL' : 'Show SQL'}
        </button>
      </div>

      <div className="chip-row">
        {STARTER_PROMPTS.map((prompt) => (
          <button key={prompt} className="chip" onClick={() => sendQuery(prompt)}>
            {prompt}
          </button>
        ))}
      </div>

      <div className="chat-messages">
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`chat-bubble ${msg.role === 'user' ? 'chat-user' : 'chat-assistant'}`}
          >
            {msg.role === 'assistant' && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 6,
                  fontSize: '0.74rem',
                  color: 'var(--text-muted)',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Bot size={13} color="#14b8a6" /> FleetPulse Copilot
                  {msg.provider ? ` · ${msg.provider}` : ''}
                </span>
                {msg.sqlTarget && <span className="pill pill-neutral">{msg.sqlTarget}</span>}
              </div>
            )}

            <div>{renderBoldText(msg.text)}</div>

            {msg.referencedVehicles && msg.referencedVehicles.length > 0 && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                {msg.referencedVehicles.map((rv) => (
                  <button
                    key={rv.id}
                    className="btn btn-sm"
                    onClick={() => onSelectVehicle(rv.id)}
                  >
                    <span className="mono">{rv.name}</span>
                    {rv.batterySoc !== null && <span>· {rv.batterySoc}% SoC</span>}
                    {rv.engineTempC !== null && <span>· {rv.engineTempC}°C</span>}
                  </button>
                ))}
              </div>
            )}

            {showSql && msg.generatedSql && (
              <pre className="sql-preview">{msg.generatedSql}</pre>
            )}
          </div>
        ))}
        {loading && (
          <div className="chat-bubble chat-assistant" style={{ color: 'var(--text-muted)' }}>
            Querying fleet telemetry & synthesizing insights...
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendQuery();
        }}
        style={{ display: 'flex', gap: 8 }}
      >
        <input
          className="text-input"
          style={{ flex: 1 }}
          placeholder="Ask about a vehicle (e.g. BLR-EV-03), battery levels, DTCs, or thermal anomalies..."
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <button className="btn btn-primary" type="submit" disabled={loading}>
          <Send size={14} /> Ask
        </button>
      </form>
    </div>
  );
}

function renderBoldText(text) {
  const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={i}>{part.slice(2, -2)}</strong>
    ) : (
      <span key={i}>{part}</span>
    )
  );
}
