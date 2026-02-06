
import React, { useState, useRef, useEffect } from 'react';
import { Message, RiskHistoryPoint, ProjectionPoint, TensionFactors, ChatBotMessage } from './types';
import { GeminiService } from './services/geminiService';
import TensionGauge from './components/TensionGauge';
import RiskTrendChart from './components/RiskTrendChart';
import RiskProjectionChart from './components/RiskProjectionChart';
import ReasonBreakdown from './components/ReasonBreakdown';
import Logo from './components/Logo';

// Audio Helpers
function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

function encode(bytes: Uint8Array) {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

const App: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [currentTension, setCurrentTension] = useState(0);
  const [tensionFactors, setTensionFactors] = useState<TensionFactors>({
    emotionalIntensity: 0,
    timePressure: 0,
    reversibility: 0,
    longTermImpact: 0,
  });
  const [outcomeLens, setOutcomeLens] = useState('');
  const [lastAnalysis, setLastAnalysis] = useState<{ neutralReframing: string } | null>(null);
  const [riskHistory, setRiskHistory] = useState<RiskHistoryPoint[]>([]);
  const [projection30, setProjection30] = useState<ProjectionPoint[]>([]);
  
  // Audio State
  const [isLive, setIsLive] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const liveSessionRef = useRef<any>(null);
  const nextStartTimeRef = useRef(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  // General ChatBot State
  const [isGuidanceOpen, setIsGuidanceOpen] = useState(false);
  const [guidanceInputValue, setGuidanceInputValue] = useState('');
  const [guidanceHistory, setGuidanceHistory] = useState<ChatBotMessage[]>([]);
  const [isGuidanceTyping, setIsGuidanceTyping] = useState(false);
  const guidanceScrollRef = useRef<HTMLDivElement>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const geminiRef = useRef(new GeminiService());

  // Persistence: Load chat history for chatbot
  useEffect(() => {
    const saved = localStorage.getItem('secondthought_guidance_history');
    if (saved) {
      try {
        setGuidanceHistory(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to load history", e);
      }
    }
  }, []);

  // Persistence: Save chat history for chatbot
  useEffect(() => {
    if (guidanceHistory.length > 0) {
      localStorage.setItem('secondthought_guidance_history', JSON.stringify(guidanceHistory));
    }
  }, [guidanceHistory]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isTyping]);

  useEffect(() => {
    if (guidanceScrollRef.current) {
      guidanceScrollRef.current.scrollTop = guidanceScrollRef.current.scrollHeight;
    }
  }, [guidanceHistory, isGuidanceTyping, isGuidanceOpen]);

  const handleTTS = async (text: string) => {
    try {
      setIsSpeaking(true);
      const base64Audio = await geminiRef.current.generateSpeech(text);
      const ctx = audioContextRef.current || new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      audioContextRef.current = ctx;
      const audioBuffer = await decodeAudioData(decode(base64Audio), ctx, 24000, 1);
      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(ctx.destination);
      source.start();
      source.onended = () => setIsSpeaking(false);
    } catch (err) {
      console.error("TTS Error:", err);
      setIsSpeaking(false);
    }
  };

  const startLiveSession = async () => {
    if (isLive) {
      stopLiveSession();
      return;
    }
    setErrorMessage(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const inputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      const outputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      audioContextRef.current = outputCtx;
      
      setIsLive(true);
      nextStartTimeRef.current = 0;
      
      const sessionPromise = geminiRef.current.connectLive({
        onopen: () => {
          const source = inputCtx.createMediaStreamSource(stream);
          const scriptProcessor = inputCtx.createScriptProcessor(4096, 1, 1);
          scriptProcessor.onaudioprocess = (e) => {
            const inputData = e.inputBuffer.getChannelData(0);
            const l = inputData.length;
            const int16 = new Int16Array(l);
            for (let i = 0; i < l; i++) int16[i] = inputData[i] * 32768;
            const pcmBlob = {
              data: encode(new Uint8Array(int16.buffer)),
              mimeType: 'audio/pcm;rate=16000',
            };
            sessionPromise.then(s => s.sendRealtimeInput({ media: pcmBlob }));
          };
          source.connect(scriptProcessor);
          scriptProcessor.connect(inputCtx.destination);
          (window as any)._scriptProcessor = scriptProcessor;
        },
        onmessage: async (message) => {
          const audioData = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
          if (audioData) {
            nextStartTimeRef.current = Math.max(nextStartTimeRef.current, outputCtx.currentTime);
            const buffer = await decodeAudioData(decode(audioData), outputCtx, 24000, 1);
            const source = outputCtx.createBufferSource();
            source.buffer = buffer;
            source.connect(outputCtx.destination);
            source.start(nextStartTimeRef.current);
            nextStartTimeRef.current += buffer.duration;
            sourcesRef.current.add(source);
            source.onended = () => sourcesRef.current.delete(source);
          }
          if (message.serverContent?.interrupted) {
            sourcesRef.current.forEach(s => s.stop());
            sourcesRef.current.clear();
            nextStartTimeRef.current = 0;
          }
        },
        onerror: (e: any) => { 
          console.error("Live Error Event:", e);
          const msg = e?.message || "";
          if (msg.toLowerCase().includes("region not supported")) {
            setErrorMessage("Voice reflection is not currently supported in your region.");
          } else if (msg.toLowerCase().includes("network error") || msg.toLowerCase().includes("xhr")) {
            setErrorMessage("A network error occurred. Please check your connection and try again.");
          } else {
            setErrorMessage("The voice session encountered an unexpected error.");
          }
          stopLiveSession(); 
        },
        onclose: () => { stopLiveSession(); }
      });
      liveSessionRef.current = await sessionPromise;
    } catch (err: any) {
      console.error("Failed to start live session:", err);
      const msg = err?.message || "";
      if (msg.toLowerCase().includes("region not supported")) {
        setErrorMessage("Voice reflection is not currently supported in your region.");
      } else if (msg.toLowerCase().includes("network error") || msg.toLowerCase().includes("xhr")) {
        setErrorMessage("Connection failed. Please check your network or try again later.");
      } else {
        setErrorMessage("Could not initiate the voice session. Please ensure microphone access is granted.");
      }
      setIsLive(false);
    }
  };

  const stopLiveSession = () => {
    setIsLive(false);
    if (liveSessionRef.current) {
      liveSessionRef.current.close();
      liveSessionRef.current = null;
    }
    if ((window as any)._scriptProcessor) {
      (window as any)._scriptProcessor.disconnect();
    }
  };

  const handleSendMessage = async (e?: React.FormEvent, customContent?: string) => {
    if (e) e.preventDefault();
    const content = customContent || inputValue.trim();
    if (!content || isTyping) return;
    const userMsg: Message = { id: Date.now().toString(), role: 'user', content: content, timestamp: Date.now() };
    setMessages(prev => [...prev, userMsg]);
    if (!customContent) setInputValue('');
    setIsTyping(true);
    const history = messages.map(m => ({ role: m.role === 'user' ? 'user' : 'model', parts: [m.content] }));
    const result = await geminiRef.current.analyzeTension(userMsg.content, history);
    const assistantMsg: Message = { id: (Date.now() + 1).toString(), role: 'assistant', content: result.message, timestamp: Date.now(), tensionScore: result.score };
    setIsTyping(false);
    setMessages(prev => [...prev, assistantMsg]);
    setCurrentTension(result.score);
    setTensionFactors(result.factors);
    setOutcomeLens(result.outcomeLens);
    setLastAnalysis({ neutralReframing: result.neutralReframing });
    setRiskHistory(prev => [...prev, { time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), score: result.score }]);
    setProjection30(result.projection30Days.map((s, i) => ({ day: `Day ${i * 5 + 5}`, score: s })));
  };

  const handlePauseAndReframe = async () => {
    if (!lastAnalysis || isTyping) return;
    const neutralReframing = lastAnalysis.neutralReframing;
    const reframeMsg: Message = { id: Date.now().toString(), role: 'user', content: neutralReframing, timestamp: Date.now(), isNeutralReframing: true };
    setMessages(prev => [...prev, reframeMsg]);
    setIsTyping(true);
    const history = messages.map(m => ({ role: m.role === 'user' ? 'user' : 'model', parts: [m.content] }));
    const result = await geminiRef.current.analyzeTension(neutralReframing, history);
    const assistantMsg: Message = { id: (Date.now() + 1).toString(), role: 'assistant', content: `[Reframed Perspective]\n\n${result.message}`, timestamp: Date.now(), tensionScore: result.score };
    setIsTyping(false);
    setMessages(prev => [...prev, assistantMsg]);
    setCurrentTension(result.score);
    setTensionFactors(result.factors);
    setOutcomeLens(result.outcomeLens);
    setRiskHistory(prev => [...prev, { time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), score: result.score }]);
    setProjection30(result.projection30Days.map((s, i) => ({ day: `Day ${i * 5 + 5}`, score: s })));
  };

  const handleGuidanceSubmit = async (e?: React.FormEvent, predefinedMessage?: string) => {
    if (e) e.preventDefault();
    const message = predefinedMessage || guidanceInputValue.trim();
    if (!message || isGuidanceTyping) return;
    const userMsg: ChatBotMessage = { role: 'user', parts: [message] };
    setGuidanceHistory(prev => [...prev, userMsg]);
    if (!predefinedMessage) setGuidanceInputValue('');
    setIsGuidanceTyping(true);
    try {
      const response = await geminiRef.current.askGeneralQuestion(userMsg.parts[0], guidanceHistory);
      setGuidanceHistory(prev => [...prev, { role: 'model', parts: [response] }]);
    } catch (err) {
      console.error("Guidance Error:", err);
    } finally {
      setIsGuidanceTyping(false);
    }
  };

  const toggleGuidance = () => {
    setIsGuidanceOpen(!isGuidanceOpen);
  };

  const getTensionLabel = (score: number) => {
    if (score <= 30) return { text: 'Low Tension', color: 'text-emerald-400', desc: 'Calm and reversible.' };
    if (score <= 60) return { text: 'Medium Tension', color: 'text-amber-400', desc: 'Emotion involved.' };
    return { text: 'High Tension', color: 'text-red-400', desc: 'Strong emotion and urgency.' };
  };

  const tensionLabel = getTensionLabel(currentTension);

  const quickGuidanceActions = [
    { label: "🧘 Grounding Exercise", message: "I'm feeling overwhelmed. Can we do a grounding exercise like the 5-4-3-2-1 technique?" },
    { label: "⚖️ Structured Decision", message: "I have a complex decision to make. Can we use a structured framework like pros/cons or the 10-10-10 rule?" },
    { label: "🤝 Conflict Resolution", message: "I'm having a conflict with someone and need help navigating the emotions and conversation." },
    { label: "🥀 Processing Grief", message: "I'm processing a loss and need a safe space to reflect on honor and the weight I'm carrying." },
  ];

  return (
    <div className="flex flex-col min-h-screen md:h-screen max-w-[1400px] mx-auto border-x border-slate-900 shadow-2xl bg-slate-950 font-sans md:overflow-hidden relative">
      <header className="px-6 py-4 border-b border-slate-900 flex items-center justify-between bg-slate-950/80 backdrop-blur-md sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <Logo className="w-11 h-11 drop-shadow-xl" />
          <h1 className="text-2xl font-bold tracking-tight text-white/90">
            Second<span className="text-indigo-400">Thought</span>
          </h1>
        </div>
        <div className="flex items-center gap-4">
          <button 
            onClick={toggleGuidance}
            className="flex items-center gap-2 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-lg border border-slate-700 transition-all"
          >
            <span className="text-sm">💡</span> Guidance Chat
          </button>
          <button 
            onClick={startLiveSession}
            className={`hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg border transition-all text-xs font-bold ${
              isLive ? 'bg-red-500/20 text-red-400 border-red-500/30 animate-pulse' : 'bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border-indigo-500/20'
            }`}
          >
            <span className="text-sm">{isLive ? '⏹' : '🎙'}</span> {isLive ? 'End Voice Session' : 'Voice Reflection'}
          </button>
          <button 
            onClick={handlePauseAndReframe}
            disabled={!lastAnalysis || isTyping}
            className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 text-xs font-bold rounded-lg border border-indigo-500/20 transition-all disabled:opacity-30"
          >
            <span className="text-sm">🟦</span> Pause & Reframe
          </button>
        </div>
      </header>

      <main className="flex-1 flex flex-col md:flex-row md:overflow-hidden">
        <section className="flex-none h-[75vh] md:h-full md:flex-1 flex flex-col border-b md:border-b-0 md:border-r border-slate-900 overflow-hidden relative">
          
          {errorMessage && (
            <div className="bg-amber-500/10 border-b border-amber-500/20 px-6 py-3 flex items-center justify-between animate-in slide-in-from-top duration-300">
              <div className="flex items-center gap-3">
                <span className="text-amber-500 text-lg">⚠️</span>
                <p className="text-xs text-amber-200 font-medium">{errorMessage}</p>
              </div>
              <button onClick={() => setErrorMessage(null)} className="text-slate-500 hover:text-slate-300 transition-colors">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          )}

          {isLive && (
            <div className="absolute top-4 left-4 right-4 z-20 flex items-center justify-center pointer-events-none">
              <div className="bg-indigo-600/90 text-white px-4 py-2 rounded-full text-xs font-bold flex items-center gap-3 shadow-xl backdrop-blur-md">
                <div className="flex gap-1 h-3 items-center">
                  {[...Array(5)].map((_, i) => (
                    <div key={i} className="w-1 bg-white rounded-full animate-bounce" style={{ height: `${Math.random()*100}%`, animationDelay: `${i*0.1}s` }} />
                  ))}
                </div>
                Live Reflection Active
              </div>
            </div>
          )}

          <div 
            ref={scrollRef}
            className="flex-1 overflow-y-auto p-4 md:p-8 space-y-8 scroll-smooth"
          >
            {messages.length === 0 && !isLive && (
              <div className="h-full flex flex-col items-center justify-center text-center space-y-4 max-w-md mx-auto">
                <div className="w-20 h-20 bg-slate-900/50 rounded-full flex items-center justify-center mb-2 shadow-inner border border-slate-800">
                  <Logo className="w-14 h-14 opacity-20 grayscale" />
                </div>
                <h2 className="text-3xl font-light text-slate-200 tracking-tight">Pause and breathe.</h2>
                <p className="text-slate-500 text-sm leading-relaxed font-light px-4">
                  I'm here to slow your thinking and offer a second perspective. What's weighing on you right now?
                </p>
              </div>
            )}

            {messages.map((msg) => (
              <div key={msg.id} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div className={`group relative max-w-[85%] rounded-2xl px-6 py-4 shadow-xl transition-all ${
                  msg.role === 'user' 
                    ? (msg.isNeutralReframing ? 'bg-slate-800 border border-slate-700 text-slate-400 italic' : 'bg-indigo-600/90 text-white backdrop-blur-sm') 
                    : 'bg-slate-900 border border-slate-800 text-slate-200'
                }`}>
                  {msg.isNeutralReframing && <div className="text-[10px] uppercase font-bold tracking-widest mb-2 opacity-50">Neutral Reframing</div>}
                  <p className="text-sm md:text-base leading-relaxed whitespace-pre-wrap font-normal">{msg.content}</p>
                  {msg.role === 'assistant' && (
                    <button 
                      onClick={() => handleTTS(msg.content)}
                      className="absolute -right-10 top-2 p-2 rounded-full hover:bg-indigo-500/10 text-slate-600 hover:text-indigo-400 opacity-0 group-hover:opacity-100 transition-all active:scale-90"
                      title="Read aloud"
                    >
                      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                      </svg>
                    </button>
                  )}
                </div>
              </div>
            ))}
            {isTyping && (
              <div className="flex justify-start">
                <div className="bg-slate-900 border border-slate-800 rounded-2xl px-6 py-5 flex gap-1.5 items-center shadow-lg">
                  <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce" />
                  <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce [animation-delay:0.2s]" />
                  <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce [animation-delay:0.4s]" />
                </div>
              </div>
            )}
          </div>

          <footer className="p-4 md:p-6 border-t border-slate-900 bg-slate-950/50">
            <form onSubmit={handleSendMessage} className="relative group max-w-3xl mx-auto flex gap-2">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  placeholder={isLive ? "Speak now or type here..." : "Share your thought or situation..."}
                  className="w-full bg-slate-900/80 border border-slate-800 focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/50 rounded-2xl px-6 py-5 pr-16 text-slate-100 placeholder-slate-600 transition-all outline-none font-light shadow-inner"
                />
                <button
                  type="submit"
                  disabled={!inputValue.trim() || isTyping}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-30 disabled:bg-slate-800 transition-all active:scale-90 shadow-lg"
                >
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                  </svg>
                </button>
              </div>
              <button
                type="button"
                onClick={startLiveSession}
                className={`p-5 rounded-2xl border transition-all ${
                  isLive ? 'bg-red-500 text-white border-red-400' : 'bg-slate-900 border-slate-800 hover:border-indigo-500/50 text-slate-400'
                }`}
                title={isLive ? "End voice session" : "Start voice reflection"}
              >
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                </svg>
              </button>
            </form>
          </footer>
        </section>

        <aside className="flex-1 md:flex-none md:w-[420px] bg-slate-950 flex flex-col p-6 md:p-8 space-y-8 md:overflow-y-auto scrollbar-hide border-t md:border-t-0 md:border-l border-slate-900">
          <div className="space-y-6">
            <div className="space-y-1">
              <h2 className="text-xl font-medium text-slate-200 tracking-tight">Decision Tension</h2>
              <p className="text-xs text-slate-500 leading-relaxed font-light">
                Surfacing internal weight and pressure points.
              </p>
            </div>
            <div className="bg-slate-900/40 border border-slate-800/50 rounded-[2.5rem] p-8 flex flex-col items-center shadow-2xl relative overflow-hidden group">
              <TensionGauge score={currentTension} />
              <div className="mt-8 text-center space-y-2">
                <span className={`text-sm font-bold uppercase tracking-[0.2em] ${tensionLabel.color}`}>
                  {tensionLabel.text}
                </span>
                <p className="text-xs text-slate-400 font-light leading-relaxed px-4">{tensionLabel.desc}</p>
              </div>
            </div>
            <div className="p-6 rounded-3xl bg-slate-900/40 border border-slate-800/50 space-y-6">
              <ReasonBreakdown factors={tensionFactors} />
              {outcomeLens && (
                <div className="pt-4 border-t border-slate-800">
                  <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Outcome Lens</h4>
                  <p className="text-xs text-indigo-300 font-medium italic">"{outcomeLens}"</p>
                </div>
              )}
            </div>
            <div className="space-y-6">
              <div className="p-6 rounded-3xl bg-slate-900/40 border border-slate-800/50 hover:border-slate-700 transition-colors">
                <RiskProjectionChart data={projection30} color="#c084fc" title="Possible 30-Day Direction" />
              </div>
              {riskHistory.length > 0 && (
                <div className="p-6 rounded-3xl bg-slate-900/40 border border-slate-800/50">
                   <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-4">Conversation Trend</h3>
                  <RiskTrendChart data={riskHistory} />
                </div>
              )}
            </div>
          </div>
          <div className="flex-1 min-h-[40px]" />
          <div className="p-5 rounded-2xl bg-slate-900/50 border border-slate-800">
            <p className="text-[11px] text-slate-500 leading-relaxed font-light">
              <span className="text-slate-400 font-bold uppercase tracking-tighter mr-1">SecondThought:</span> 
              I am here to help you think twice. Trust your own intuition after considering these views.
            </p>
          </div>
        </aside>
      </main>

      {/* Guidance ChatBot Overlay */}
      {isGuidanceOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="w-full max-w-lg h-[80vh] bg-slate-900 border border-slate-800 rounded-[2.5rem] shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in duration-300">
            <header className="p-6 border-b border-slate-800 flex justify-between items-center bg-slate-900/50 backdrop-blur-md sticky top-0 z-10">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-indigo-500/20 flex items-center justify-center text-indigo-400">💡</div>
                <h2 className="text-lg font-bold text-slate-200">Guidance Assistant</h2>
              </div>
              <button onClick={toggleGuidance} className="p-2 hover:bg-slate-800 rounded-full text-slate-500 transition-colors">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </header>
            <div ref={guidanceScrollRef} className="flex-1 overflow-y-auto p-6 space-y-4">
              {guidanceHistory.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center space-y-6">
                  <div className="space-y-2 opacity-60">
                    <div className="text-5xl">💭</div>
                    <p className="text-sm font-light">I'm a clear mirror for your mind. How can I assist today?</p>
                  </div>
                  
                  <div className="grid grid-cols-1 gap-2 w-full max-w-sm">
                    <h3 className="text-[10px] uppercase font-bold text-slate-600 tracking-widest mb-2">Quick Start Pathways</h3>
                    {quickGuidanceActions.map((action, i) => (
                      <button
                        key={i}
                        onClick={() => handleGuidanceSubmit(undefined, action.message)}
                        className="px-4 py-3 bg-slate-800/50 border border-slate-800 hover:border-indigo-500/50 hover:bg-slate-800 text-slate-300 text-xs font-medium rounded-xl text-left transition-all flex items-center gap-3"
                      >
                        <span className="text-lg">{action.label.split(' ')[0]}</span>
                        <span>{action.label.split(' ').slice(1).join(' ')}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  {guidanceHistory.map((m, idx) => (
                    <div key={idx} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[90%] p-4 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap ${
                        m.role === 'user' ? 'bg-indigo-600 text-white shadow-lg' : 'bg-slate-800 text-slate-300 border border-slate-700/50 shadow-md'
                      }`}>
                        {m.parts[0]}
                      </div>
                    </div>
                  ))}
                </>
              )}
              {isGuidanceTyping && (
                <div className="flex justify-start">
                  <div className="bg-slate-800 p-4 rounded-2xl flex gap-1 items-center border border-slate-700/50 shadow-md">
                    <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce" />
                    <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce [animation-delay:0.2s]" />
                    <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce [animation-delay:0.4s]" />
                  </div>
                </div>
              )}
            </div>
            <footer className="p-6 border-t border-slate-800 bg-slate-950/20">
              <form onSubmit={handleGuidanceSubmit} className="relative">
                <input 
                  type="text" 
                  value={guidanceInputValue}
                  onChange={(e) => setGuidanceInputValue(e.target.value)}
                  placeholder="Ask for guidance, an exercise, or a mirror..."
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-4 pr-12 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/50 transition-all"
                />
                <button 
                  type="submit" 
                  disabled={isGuidanceTyping || !guidanceInputValue.trim()}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg disabled:opacity-20 disabled:bg-slate-700 transition-all active:scale-90"
                >
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                  </svg>
                </button>
              </form>
            </footer>
          </div>
        </div>
      )}
      
      {isSpeaking && (
        <div className="fixed bottom-32 left-1/2 -translate-x-1/2 bg-indigo-600 text-white px-5 py-3 rounded-full text-xs font-bold animate-pulse shadow-2xl z-50 flex items-center gap-3 backdrop-blur-md">
          <div className="flex gap-1 h-3 items-center">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="w-1 bg-white rounded-full animate-bounce" style={{ height: '100%', animationDelay: `${i*0.15}s` }} />
            ))}
          </div>
          Speaking Reflection...
        </div>
      )}
    </div>
  );
};

export default App;
