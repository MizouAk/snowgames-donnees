import { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { api, fetchAPI } from '../config/api';
import './Chatbot.css';

// Generate a simple session id per browser tab
const SESSION_ID = Math.random().toString(36).slice(2);

function Chatbot() {
  const { t } = useTranslation();
  const [open, setOpen]       = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'bot',
      text: t('chatbot.greeting', 'Hello! 👋 I\'m your shopping assistant. How can I help you today?'),
    },
  ]);
  const [input, setInput]     = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef             = useRef(null);

  // Scroll to bottom whenever messages change or chat opens
  useEffect(() => {
    if (open) bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || loading) return;

    setMessages(prev => [...prev, { role: 'user', text }]);
    setInput('');
    setLoading(true);

    try {
      const data = await fetchAPI(api.chat, {
        method: 'POST',
        body: JSON.stringify({ message: text, session_id: SESSION_ID }),
      });

      if (data?.reply) {
        setMessages(prev => [...prev, { role: 'bot', text: data.reply }]);
      } else {
        setMessages(prev => [...prev, {
          role: 'bot',
          text: data.error || t('chatbot.error', 'Something went wrong. Please try again.'),
          isError: true,
        }]);
      }
    } catch {
      setMessages(prev => [...prev, {
        role: 'bot',
        text: t('chatbot.offline', 'The assistant is currently offline. Please try again later.'),
        isError: true,
      }]);
    } finally {
      setLoading(false);
    }
  };

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  // Format bot text: convert **bold** and newlines
  const formatText = (text) => {
    return text
      .split('\n')
      .map((line, i) => {
        const parts = line.split(/\*\*(.*?)\*\*/g);
        return (
          <p key={i} className={line.startsWith('- ') ? 'cb-list-item' : ''}>
            {parts.map((part, j) =>
              j % 2 === 1 ? <strong key={j}>{part}</strong> : part
            )}
          </p>
        );
      });
  };

  return (
    <>
      {/* Floating toggle button */}
      <button
        className={'cb-toggle' + (open ? ' cb-toggle--open' : '')}
        onClick={() => setOpen(o => !o)}
        aria-label="Open chat assistant"
      >
        {open ? (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="currentColor">
            <path d="M20 2H4a2 2 0 00-2 2v18l4-4h14a2 2 0 002-2V4a2 2 0 00-2-2zm-2 10H6v-2h12v2zm0-4H6V6h12v2z"/>
          </svg>
        )}
      </button>

      {/* Chat window */}
      {open && (
        <div className="cb-window">
          {/* Header */}
          <div className="cb-header">
            <div className="cb-header-left">
              <div className="cb-avatar">🤖</div>
              <div>
                <p className="cb-header-title">{t('chatbot.title', 'Shopping Assistant')}</p>
                <p className="cb-header-sub">{t('chatbot.subtitle', 'Powered by AI')}</p>
              </div>
            </div>
            <button className="cb-close" onClick={() => setOpen(false)}>✕</button>
          </div>

          {/* Messages */}
          <div className="cb-messages">
            {messages.map((msg, i) => (
              <div key={i} className={`cb-msg cb-msg--${msg.role}${msg.isError ? ' cb-msg--error' : ''}`}>
                {msg.role === 'bot' && <span className="cb-msg-avatar">🤖</span>}
                <div className="cb-msg-bubble">
                  {msg.role === 'bot' ? formatText(msg.text) : <p>{msg.text}</p>}
                </div>
              </div>
            ))}

            {loading && (
              <div className="cb-msg cb-msg--bot">
                <span className="cb-msg-avatar">🤖</span>
                <div className="cb-msg-bubble cb-typing">
                  <span /><span /><span />
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <div className="cb-input-row">
            <textarea
              className="cb-input"
              rows={1}
              placeholder={t('chatbot.placeholder', 'Ask me anything about our products...')}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKey}
              disabled={loading}
            />
            <button
              className="cb-send"
              onClick={sendMessage}
              disabled={!input.trim() || loading}
              aria-label="Send"
            >
              <svg viewBox="0 0 24 24" fill="currentColor">
                <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
              </svg>
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export default Chatbot;
