import React, { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { Bot, Send, X, Mic, MicOff, CheckCircle2, XCircle, Sparkles } from 'lucide-react';
import { api, getToken } from '../api/client';
import { useAuth } from '../context/AuthContext';

const QUICK_PROMPTS = [
  'Aaj ki sale?',
  'Which stock expires this month?',
  'Low stock alerts?',
  'Weather spray alert?',
  'Talk to human owner',
];

export default function ChatbotWidget({ open, onClose }) {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const socketRef = useRef(null);
  const endRef = useRef(null);

  const loadHistory = async () => {
    try {
      const data = await api('/ai/chat/history?sessionId=default');
      setMessages(data);
    } catch {}
  };

  useEffect(() => {
    if (open) {
      loadHistory();
      if (!socketRef.current) {
        const socket = io('/', { transports: ['websocket', 'polling'], auth: { token: getToken() } });
        socket.on('chat:reply', (reply) => {
          setMessages((prev) => {
            if (prev.some((m) => m._id === reply._id)) return prev;
            return [...prev, reply];
          });
          setSending(false);
        });
        socket.on('chat:error', () => setSending(false));
        socketRef.current = socket;
      }
    }
  }, [open]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  const sendMessage = async (textOverride) => {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;
    setInput('');
    setSending(true);
    setMessages((prev) => [
      ...prev,
      { _id: `tmp-${Date.now()}`, role: 'user', text, createdAtIso: new Date().toISOString() },
    ]);

    try {
      if (socketRef.current && socketRef.current.connected) {
        socketRef.current.emit('chat:send', { message: text, token: getToken(), sessionId: 'default' });
      } else {
        const reply = await api('/ai/chat/message', { method: 'POST', body: { message: text, sessionId: 'default' } });
        setMessages((prev) => [...prev, reply]);
        setSending(false);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { _id: `err-${Date.now()}`, role: 'assistant', text: `Error: ${err.message}` },
      ]);
      setSending(false);
    }
  };

  const handleConfirm = async (messageId, decision) => {
    try {
      await api('/ai/chat/confirm', { method: 'POST', body: { messageId, decision } });
      loadHistory();
    } catch (err) {
      alert(err.message);
    }
  };

  const toggleVoice = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Voice input requires Chrome or Edge browser.');
      return;
    }
    if (listening) {
      setListening(false);
      return;
    }
    const rec = new SpeechRecognition();
    rec.lang = 'hi-IN';
    rec.interimResults = false;
    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInput(transcript);
        sendMessage(transcript);
      }
    };
    rec.start();
  };

  if (!open) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex h-[600px] max-h-[85vh] w-[calc(100vw-2rem)] max-w-md flex-col overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-2xl">
      <div className="flex items-center justify-between bg-gradient-to-r from-emerald-700 to-teal-600 px-4 py-3 text-white">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-sm font-semibold">
              AgriShield AI Bot <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            </div>
            <div className="text-[11px] text-emerald-100">Realtime • Hindi, Hinglish & English • Voice</div>
          </div>
        </div>
        <button onClick={onClose} className="rounded-lg p-1.5 hover:bg-white/15">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-3">
        {messages.map((m) => (
          <div key={m._id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
            <div
              className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-sm ${
                m.role === 'user'
                  ? 'bg-emerald-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-800'
              }`}
            >
              {m.text.split('**').map((part, idx) =>
                idx % 2 === 1 ? <strong key={idx}>{part}</strong> : <span key={idx}>{part}</span>
              )}
            </div>

            {m.pendingAction && (
              <div className="mt-2 w-[90%] rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs shadow-sm">
                <div className="font-semibold text-amber-900">Confirmation Required: {m.pendingAction.title}</div>
                <div className="mt-1 text-amber-800">{m.pendingAction.summary}</div>
                {m.actionStatus === 'pending' ? (
                  <div className="mt-2.5 flex gap-2">
                    <button
                      onClick={() => handleConfirm(m._id, 'confirm')}
                      className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-medium text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Confirm
                    </button>
                    <button
                      onClick={() => handleConfirm(m._id, 'cancel')}
                      className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Cancel
                    </button>
                  </div>
                ) : (
                  <div className="mt-2 font-semibold uppercase tracking-wide text-emerald-700">
                    Status: {m.actionStatus}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
        {sending && <div className="text-xs italic text-slate-400">Thinking...</div>}
        <div ref={endRef} />
      </div>

      <div className="flex gap-1.5 overflow-x-auto border-t border-slate-200 bg-white px-3 py-2">
        {QUICK_PROMPTS.map((p) => (
          <button
            key={p}
            onClick={() => sendMessage(p)}
            className="whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
          >
            {p}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="flex items-center gap-2 border-t border-slate-200 bg-white p-3"
      >
        <button
          type="button"
          onClick={toggleVoice}
          title="Voice input (Hindi/English)"
          className={`rounded-xl p-2.5 transition ${
            listening ? 'animate-pulse bg-rose-100 text-rose-600' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask in Hindi, Hinglish or English..."
          className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-emerald-500"
        />
        <button
          type="submit"
          disabled={!input.trim() || sending}
          className="rounded-xl bg-emerald-600 p-2.5 text-white hover:bg-emerald-700 disabled:opacity-40"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
