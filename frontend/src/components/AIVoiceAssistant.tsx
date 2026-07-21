import React, { useState, useEffect, useRef } from 'react';
import { useSpeechToText } from '../hooks/useSpeechToText';
import { useTextToSpeech } from '../hooks/useTextToSpeech';
import { aiService, AICommandResponse } from '../services/ai.service';
import { useAuthStore } from '../services/authStore';
import './AIVoiceAssistant.css';

interface Message {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  response?: AICommandResponse;
  timestamp: Date;
}

export const AIVoiceAssistant: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [inputPrompt, setInputPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      sender: 'assistant',
      text: 'Hello! I am your FleetOps AI Assistant. Ask me about shipment locations, status, ETA, or create a shipment via voice.',
      timestamp: new Date(),
    },
  ]);

  const { user } = useAuthStore();
  const {
    isListening,
    transcript,
    isSupported: sttSupported,
    startListening,
    stopListening,
    resetTranscript,
  } = useSpeechToText();

  const { isMuted, speak, stop: stopSpeech, toggleMute } = useTextToSpeech();

  const chatEndRef = useRef<HTMLDivElement>(null);

  // Sync transcript from speech recognition into input field
  useEffect(() => {
    if (transcript) {
      setInputPrompt(transcript);
    }
  }, [transcript]);

  // Auto-scroll to bottom of chat
  useEffect(() => {
    if (isOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, isListening]);

  const handleSend = async (promptToSend?: string) => {
    const text = promptToSend || inputPrompt;
    if (!text.trim() || loading) return;

    if (isListening) {
      stopListening();
    }

    const userMsg: Message = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputPrompt('');
    resetTranscript();
    setLoading(true);

    try {
      const res = await aiService.sendAICommand(text);

      const assistantMsg: Message = {
        id: `ai-${Date.now()}`,
        sender: 'assistant',
        text: res.text,
        response: res,
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, assistantMsg]);

      // If a shipment was created, notify dashboard listeners immediately
      if (res.actionType === 'SHIPMENT_CREATED') {
        window.dispatchEvent(new CustomEvent('fleetops:shipment-updated', { detail: res.data }));
      }

      // Speak response aloud if TTS is active
      if (res.speechText && !isMuted) {
        speak(res.speechText);
      }
    } catch (err: any) {
      const errorMsg: Message = {
        id: `ai-err-${Date.now()}`,
        sender: 'assistant',
        text: 'Sorry, I encountered an issue processing your request. Please try again.',
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  };

  const handleMicToggle = () => {
    if (isListening) {
      stopListening();
      if (inputPrompt.trim()) {
        handleSend();
      }
    } else {
      stopSpeech();
      startListening();
    }
  };

  return (
    <>
      {/* Floating Action Button */}
      <button
        className={`ai-assistant-fab ${isListening ? 'listening' : ''}`}
        onClick={() => setIsOpen(!isOpen)}
        title="FleetOps AI Voice Assistant"
        aria-label="Open AI Voice Assistant"
      >
        {isListening ? (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"></path>
            <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
            <line x1="12" y1="19" x2="12" y2="22"></line>
          </svg>
        ) : (
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" fill="rgba(255,255,255,0.2)"/>
          </svg>
        )}
      </button>

      {/* Glassmorphic Drawer / Dialog */}
      {isOpen && (
        <div className="ai-modal-overlay" onClick={() => setIsOpen(false)}>
          <div className="ai-drawer" onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div className="ai-drawer-header">
              <div className="ai-header-title">
                <span className="ai-icon-sparkle">✦</span>
                <span>FleetOps AI Voice Assistant</span>
              </div>
              <div className="ai-header-actions">
                <button
                  className="ai-header-btn"
                  onClick={toggleMute}
                  title={isMuted ? 'Unmute AI voice response' : 'Mute AI voice response'}
                >
                  {isMuted ? '🔇' : '🔊'}
                </button>
                <button className="ai-header-btn" onClick={() => setIsOpen(false)}>
                  ✕
                </button>
              </div>
            </div>

            {/* Chat Body */}
            <div className="ai-chat-body">
              {messages.map((msg) => (
                <div key={msg.id} className={`ai-message ${msg.sender}`}>
                  <div className="ai-bubble">{msg.text}</div>

                  {/* Render Rich Cards for Assistant Responses */}
                  {msg.response && msg.response.actionType === 'SHIPMENT_STATUS' && msg.response.data && (
                    <div className="ai-card">
                      <div className="ai-card-header">
                        <span className="ai-card-number">{msg.response.data.shipmentNumber}</span>
                        <span className={`ai-card-status ${msg.response.data.status}`}>
                          {msg.response.data.status}
                        </span>
                      </div>
                      <div className="ai-card-eta">
                        <span>⏱️ Arrival ETA:</span>
                        <strong>{msg.response.data.eta}</strong>
                      </div>
                      <div className="ai-card-detail">
                        <div className="ai-card-detail-row">
                          <span>📍 Location:</span>
                          <strong>{msg.response.data.currentLocation?.description}</strong>
                        </div>
                        <div className="ai-card-detail-row">
                          <span>🏁 Destination:</span>
                          <span>{msg.response.data.destination}</span>
                        </div>
                        <div className="ai-card-detail-row">
                          <span>🚚 Driver:</span>
                          <span>{msg.response.data.driverName}</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {msg.response && msg.response.actionType === 'SHIPMENT_CREATED' && msg.response.data && (
                    <div className="ai-card">
                      <div className="ai-card-header">
                        <span className="ai-card-number">✓ Created {msg.response.data.shipmentNumber}</span>
                        <span className="ai-card-status ASSIGNED">{msg.response.data.priority} PRIORITY</span>
                      </div>
                      <div className="ai-card-detail">
                        <div className="ai-card-detail-row">
                          <span>🏢 Origin:</span>
                          <span>{msg.response.data.origin}</span>
                        </div>
                        <div className="ai-card-detail-row">
                          <span>🎯 Customer:</span>
                          <strong>{msg.response.data.destination}</strong>
                        </div>
                        <div className="ai-card-detail-row">
                          <span>🚚 Dispatch:</span>
                          <span>{msg.response.data.driverAssigned}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {loading && (
                <div className="ai-message assistant">
                  <div className="ai-bubble">Processing your request... ⌛</div>
                </div>
              )}

              {/* Soundwave listening state */}
              {isListening && (
                <div className="soundwave-container">
                  <span style={{ fontSize: '0.85rem', color: '#f43f5e', fontWeight: 600 }}>Listening...</span>
                  <div className="soundwave-bar"></div>
                  <div className="soundwave-bar"></div>
                  <div className="soundwave-bar"></div>
                  <div className="soundwave-bar"></div>
                  <div className="soundwave-bar"></div>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {/* Quick Action Suggestion Chips */}
            <div style={{ padding: '0 16px 8px 16px' }}>
              <div className="ai-chips-container">
                <button
                  className="ai-chip"
                  onClick={() => handleSend('Where is my shipment and when will it arrive?')}
                >
                  📍 Check Shipment & ETA
                </button>
                {user?.role === 'WAREHOUSE_MANAGER' && (
                  <button
                    className="ai-chip"
                    onClick={() => handleSend('Create high priority shipment to Customer John')}
                  >
                    📦 Create High Priority Shipment
                  </button>
                )}
                <button className="ai-chip" onClick={() => handleSend('List active deliveries')}>
                  🚚 Active Deliveries
                </button>
              </div>
            </div>

            {/* Footer Input Bar */}
            <div className="ai-drawer-footer">
              <form
                className="ai-input-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
              >
                <button
                  type="button"
                  className={`ai-mic-btn ${isListening ? 'active' : ''}`}
                  onClick={handleMicToggle}
                  title={sttSupported ? 'Hold/Click to Speak' : 'Speech Recognition not supported'}
                >
                  🎤
                </button>
                <input
                  type="text"
                  className="ai-input-field"
                  placeholder={isListening ? 'Listening to voice...' : 'Ask AI or enter command...'}
                  value={inputPrompt}
                  onChange={(e) => setInputPrompt(e.target.value)}
                />
                <button
                  type="submit"
                  className="ai-send-btn"
                  disabled={!inputPrompt.trim() || loading}
                  title="Send command"
                >
                  ➢
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
