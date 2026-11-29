import { useEffect, useRef, useState } from 'react'
import { Leaf, Plus, Send, Sparkles, Sprout, Sun } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { fetchAiUsage, requestGardenPlan } from '../services/ai'
import { MobileNotice, MobileScreen } from './MobileUi'

const PROMPTS = [
  {
    title: 'Sunny balcony plants',
    prompt: 'I have a small sunny balcony in Zamboanga City. What low-maintenance plants could work?',
    Icon: Sun,
  },
  {
    title: 'Front yard layout',
    prompt: 'Suggest a simple tropical garden layout for a small front yard.',
    Icon: Leaf,
  },
  {
    title: 'Rainy-season herbs',
    prompt: 'How can I maintain herbs in containers during the rainy season?',
    Icon: Sprout,
  },
]

function storageKey(userId) {
  return `hugatiera.assistant.chats.${userId || 'guest'}`
}

function loadChats(userId) {
  try {
    const raw = localStorage.getItem(storageKey(userId))
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveChats(userId, chats) {
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(chats.slice(0, 20)))
  } catch {
    // Storage may be unavailable; the chat still works for this session.
  }
}

export default function MobileClientAssistant() {
  const { user } = useAuth()
  const [chats, setChats] = useState(() => loadChats(user?.id))
  const [activeChatId, setActiveChatId] = useState(() => loadChats(user?.id)[0]?.id || null)
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [usage, setUsage] = useState(null)
  const endRef = useRef(null)
  const nextIdRef = useRef(0)

  const activeChat = chats.find((chat) => chat.id === activeChatId) || null
  const messages = activeChat?.messages || []

  useEffect(() => {
    fetchAiUsage().then(setUsage).catch(() => {})
  }, [])

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' })
  }, [messages.length, loading, activeChatId])

  function updateChats(updater) {
    setChats((current) => {
      const next = typeof updater === 'function' ? updater(current) : updater
      saveChats(user?.id, next)
      return next
    })
  }

  function startNewChat() {
    setActiveChatId(null)
    setInput('')
    setError('')
  }

  async function sendPrompt(rawText) {
    const text = rawText.trim()
    if (!text || loading) return
    setLoading(true)
    setError('')
    setInput('')
    nextIdRef.current += 1
    const userMessage = { id: `u-${nextIdRef.current}`, role: 'user', text }

    let chatId = activeChatId
    if (!chatId) {
      nextIdRef.current += 1
      chatId = `chat-${nextIdRef.current}-${text.slice(0, 12)}`
      const title = text.length > 36 ? `${text.slice(0, 36)}…` : text
      updateChats((current) => [{ id: chatId, title, messages: [userMessage] }, ...current])
      setActiveChatId(chatId)
    } else {
      updateChats((current) => current.map((chat) => (
        chat.id === chatId ? { ...chat, messages: [...chat.messages, userMessage] } : chat
      )))
    }

    try {
      const result = await requestGardenPlan(text)
      nextIdRef.current += 1
      updateChats((current) => current.map((chat) => (
        chat.id === chatId
          ? {
            ...chat,
            messages: [...chat.messages, {
              id: `a-${nextIdRef.current}`,
              role: 'assistant',
              text: result.answer,
              disclaimer: result.disclaimer,
            }],
          }
          : chat
      )))
      fetchAiUsage().then(setUsage).catch(() => {})
    } catch (requestError) {
      setError(requestError.message)
      fetchAiUsage().then(setUsage).catch(() => {})
    } finally {
      setLoading(false)
    }
  }

  return (
    <MobileScreen
      title="Garden assistant"
      subtitle="Ideas only — no bookings or prices are set here."
      backTo="/dashboard"
      action={(
        <button className="mobile-round-button" type="button" onClick={startNewChat} aria-label="Start a new chat">
          <Plus size={17} aria-hidden="true" />
        </button>
      )}
    >
      <MobileNotice error={error} />

      {usage?.remaining !== undefined && (
        <p className="mobile-inline-note"><Sparkles size={12} aria-hidden="true" /> {usage.remaining} AI requests left this hour</p>
      )}

      {messages.length === 0 && (
        <section className="mobile-panel mobile-assistant-prompts">
          <h2>Try asking about</h2>
          <div className="mobile-action-grid">
            {PROMPTS.map(({ title, prompt, Icon }) => (
              <button key={title} type="button" onClick={() => sendPrompt(prompt)} disabled={loading}>
                <Icon size={18} aria-hidden="true" />
                <strong>{title}</strong>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="mobile-thread mobile-assistant-thread" role="log" aria-live="polite">
        {messages.length === 0 ? (
          <p className="mobile-muted">Ask a gardening question to start. Your chats are saved on this device.</p>
        ) : messages.map((message) => (
          <div key={message.id} className={message.role === 'user' ? 'mobile-bubble is-mine' : 'mobile-bubble'}>
            <p>{message.text}</p>
            {message.disclaimer && <small>{message.disclaimer}</small>}
          </div>
        ))}
        {loading && <p className="mobile-muted">The assistant is thinking...</p>}
        <div ref={endRef} />
      </div>

      <form className="mobile-composer" onSubmit={(event) => { event.preventDefault(); sendPrompt(input) }}>
        <input value={input} onChange={(event) => setInput(event.target.value)} placeholder="Ask about plants, layout, or care..." aria-label="Message the garden assistant" />
        <button className="mobile-send-button" type="submit" disabled={loading || !input.trim()} aria-label="Send message"><Send size={17} aria-hidden="true" /></button>
      </form>
    </MobileScreen>
  )
}
