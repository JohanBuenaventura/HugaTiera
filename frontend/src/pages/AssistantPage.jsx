import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Download,
  ExternalLink,
  ImagePlus,
  Leaf,
  MessageSquare,
  PanelLeft,
  Plus,
  Send,
  Sparkles,
  Sprout,
  Sun,
  Trash2,
  Wand2,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { fetchAiUsage, requestGardenImagePreview, requestGardenPlanStream } from '../services/ai'
import { getRequestImageUrl } from '../services/requestImages'
import AppSidebar from '../components/AppSidebar'
import { GardenPlanningIllustration } from '../components/BotanicalIllustrations'

const promptExamples = [
  {
    title: 'Sunny balcony plants',
    prompt: 'I have a small sunny balcony in Zamboanga City. What low-maintenance plants could work?',
    Icon: Sun,
  },
  {
    title: 'Front yard tropical layout',
    prompt: 'Suggest a simple tropical garden layout for a small front yard.',
    Icon: Leaf,
  },
  {
    title: 'Rainy-season herb care',
    prompt: 'How can I maintain herbs in containers during the rainy season?',
    Icon: Sprout,
  },
]

const visualEditExamples = [
  'Remove dry yellowish grass and loose pebbles, trim the lawn evenly, and add flowering bougainvillea along the fence.',
  'Clear overgrown weeds along the concrete wall and add a neat stepping-stone walkway with tropical foliage plants.',
  'Keep the patio and walls intact, replace bare soil with trimmed carabao grass, and add potted palms in the corners.',
]

function renderInlineBold(text, keyPrefix) {
  const segments = String(text).split(/(\*\*[^*]+\*\*)/g)
  return segments.map((segment, idx) => {
    if (segment.startsWith('**') && segment.endsWith('**') && segment.length > 4) {
      return <strong key={`${keyPrefix}-b-${idx}`}>{segment.slice(2, -2)}</strong>
    }
    return segment
  })
}

function renderFormattedPlan(rawText) {
  const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n')
  const blocks = []
  let listItems = []
  let listOrdered = false

  const flushList = (keyIdx) => {
    if (listItems.length === 0) return
    const Tag = listOrdered ? 'ol' : 'ul'
    blocks.push(
      <Tag className="assistant-plan-list" key={`list-${keyIdx}`}>
        {listItems.map((item, idx) => (
          <li key={`li-${keyIdx}-${idx}`}>{renderInlineBold(item, `li-${keyIdx}-${idx}`)}</li>
        ))}
      </Tag>,
    )
    listItems = []
  }

  lines.forEach((rawLine, index) => {
    const trimmed = rawLine.trim()
    if (!trimmed) {
      flushList(index)
      return
    }
    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed)
    if (headingMatch) {
      flushList(index)
      blocks.push(
        <h3 className="assistant-plan-heading" key={`h-${index}`}>
          {renderInlineBold(headingMatch[2], `h-${index}`)}
        </h3>,
      )
      return
    }
    const bulletMatch = /^[-*•]\s+(.+)$/.exec(trimmed)
    if (bulletMatch) {
      if (listItems.length > 0 && listOrdered) flushList(index)
      listOrdered = false
      listItems.push(bulletMatch[1])
      return
    }
    const orderedMatch = /^\d+[.)]\s+(.+)$/.exec(trimmed)
    if (orderedMatch) {
      if (listItems.length > 0 && !listOrdered) flushList(index)
      listOrdered = true
      listItems.push(orderedMatch[1])
      return
    }
    flushList(index)
    blocks.push(
      <p className="assistant-plan-para" key={`p-${index}`}>
        {renderInlineBold(trimmed, `p-${index}`)}
      </p>,
    )
  })
  flushList(lines.length)
  return blocks
}

function getStorageKey(userId) {
  return `hugatiera.assistant.chats.${userId || 'guest'}`
}

function loadSavedChats(userId) {
  try {
    const raw = localStorage.getItem(getStorageKey(userId))
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveChats(userId, chats) {
  try {
    localStorage.setItem(getStorageKey(userId), JSON.stringify(chats.slice(0, 20)))
  } catch {
    // Ignore storage errors
  }
}

export default function AssistantPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [activeTab, setActiveTab] = useState('chat')
  const [input, setInput] = useState('')
  const [chats, setChats] = useState(() => loadSavedChats(user?.id))
  const [activeChatId, setActiveChatId] = useState(() => loadSavedChats(user?.id)[0]?.id || null)
  const [historyOpen, setHistoryOpen] = useState(() => (typeof window !== 'undefined' ? window.innerWidth > 960 : true))
  const [usage, setUsage] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [streamingText, setStreamingText] = useState('')
  const threadEndRef = useRef(null)
  const nextIdRef = useRef(0)

  const activeChat = chats.find((c) => c.id === activeChatId) || null
  const messages = activeChat?.messages || []

  // Visual Garden Preview (photo editing) state
  const [visualFile, setVisualFile] = useState(null)
  const [visualUploadedOriginalId, setVisualUploadedOriginalId] = useState(null)
  const [visualInstructions, setVisualInstructions] = useState('')
  const [visualLoading, setVisualLoading] = useState(false)
  const [visualError, setVisualError] = useState('')
  const [visualConcepts, setVisualConcepts] = useState([])
  const [selectedConceptId, setSelectedConceptId] = useState(null)

  const activeVisualConcept =
    visualConcepts.find((c) => c.id === selectedConceptId) || visualConcepts[0] || null

  const visualLocalPreview = useMemo(() => (visualFile ? URL.createObjectURL(visualFile) : ''), [visualFile])

  useEffect(() => {
    fetchAiUsage().then(setUsage).catch(() => {})
  }, [])

  useEffect(() => {
    if (!visualLocalPreview) return undefined
    return () => URL.revokeObjectURL(visualLocalPreview)
  }, [visualLocalPreview])

  useEffect(() => {
    if (activeTab === 'chat') {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }, [messages.length, loading, streamingText, activeChatId, activeTab])

  function updateChats(updater) {
    setChats((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      saveChats(user?.id, next)
      return next
    })
  }

  function startNewChat() {
    setActiveChatId(null)
    setError('')
    setInput('')
    setStreamingText('')
    setActiveTab('chat')
  }

  function deleteChat(chatId, event) {
    event.stopPropagation()
    updateChats((prev) => {
      const next = prev.filter((c) => c.id !== chatId)
      if (activeChatId === chatId) {
        setActiveChatId(next[0]?.id || null)
      }
      return next
    })
  }

  async function sendPrompt(rawText) {
    const prompt = rawText.trim()
    if (!prompt || loading) return
    setLoading(true)
    setError('')
    setInput('')
    setStreamingText('')
    nextIdRef.current += 1
    const userMsg = { id: `u-${nextIdRef.current}`, role: 'user', text: prompt }

    let targetChatId = activeChatId
    if (!targetChatId) {
      nextIdRef.current += 1
      targetChatId = `chat-${nextIdRef.current}-${prompt.slice(0, 12)}`
      const title = prompt.length > 36 ? `${prompt.slice(0, 36)}…` : prompt
      const newChat = { id: targetChatId, title, messages: [userMsg] }
      setActiveChatId(targetChatId)
      updateChats((prev) => [newChat, ...prev])
    } else {
      updateChats((prev) => prev.map((c) => (
        c.id === targetChatId ? { ...c, messages: [...c.messages, userMsg] } : c
      )))
    }

    try {
      const result = await requestGardenPlanStream(prompt, {
        onChunk: (_piece, fullSoFar) => {
          setStreamingText(fullSoFar)
        },
      })
      nextIdRef.current += 1
      const aiMsg = {
        id: `a-${nextIdRef.current}`,
        role: 'assistant',
        text: result?.answer || '',
        disclaimer: result?.disclaimer || '',
      }
      setStreamingText('')
      updateChats((prev) => prev.map((c) => (
        c.id === targetChatId ? { ...c, messages: [...c.messages, aiMsg] } : c
      )))
      fetchAiUsage().then(setUsage).catch(() => {})
    } catch (requestError) {
      setStreamingText('')
      setError(requestError.message)
      fetchAiUsage().then(setUsage).catch(() => {})
    } finally {
      setLoading(false)
    }
  }

  async function submitVisualPreview(event) {
    event.preventDefault()
    if (!visualFile && !visualUploadedOriginalId) {
      setVisualError('Please select a photo of your yard or garden first.')
      return
    }
    if (!visualInstructions.trim()) {
      setVisualError('Please describe what changes you want the AI to remove, clean, or add.')
      return
    }
    setVisualLoading(true)
    setVisualError('')
    try {
      const usedInstructions = visualInstructions.trim()
      const result = await requestGardenImagePreview(
        visualUploadedOriginalId
          ? { parentImageId: visualUploadedOriginalId, instructions: usedInstructions }
          : { file: visualFile, instructions: usedInstructions },
      )
      if (result?.generatedImage) {
        const conceptEntry = {
          id: result.generatedImage.id,
          originalImage: result.originalImage,
          generatedImage: result.generatedImage,
          instructions: usedInstructions,
          disclaimer: result.disclaimer || '',
        }
        setVisualConcepts((prev) => [conceptEntry, ...prev])
        setSelectedConceptId(conceptEntry.id)
      }
      if (result?.originalImage?.id) {
        setVisualUploadedOriginalId(result.originalImage.id)
      }
      fetchAiUsage().then(setUsage).catch(() => {})
    } catch (editError) {
      setVisualError(editError.message)
      fetchAiUsage().then(setUsage).catch(() => {})
    } finally {
      setVisualLoading(false)
    }
  }

  function handleUseVisualInRequest() {
    if (!activeVisualConcept) return
    const prefillImages = [
      activeVisualConcept.originalImage,
      activeVisualConcept.generatedImage,
    ].filter(Boolean)
    navigate('/inquiries/new?type=general', {
      state: {
        prefillImages,
        prefillDescription: activeVisualConcept.instructions || visualInstructions.trim(),
      },
    })
  }

  function submit(event) {
    event.preventDefault()
    sendPrompt(input)
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      sendPrompt(input)
    }
  }

  return (
    <main className={`marketplace-page protected-page${['client', 'gardener'].includes(user?.role) ? ' member-workspace' : ''}`} data-workspace={user?.role}>
      <AppSidebar />
      <section className="assistant-gemini-workspace" id="main-content" tabIndex={-1}>
        <header className="assistant-gemini-header">
          <div className="assistant-gemini-toprow">
            <div className="assistant-gemini-brand">
              <Link className="assistant-gemini-back" to={user ? '/dashboard' : '/'} aria-label={user ? 'Back to dashboard' : 'Back home'}>
                <ArrowLeft size={18} strokeWidth={1.75} />
              </Link>
              {activeTab === 'chat' && (
                <button
                  type="button"
                  className="assistant-gemini-back"
                  onClick={() => setHistoryOpen((open) => !open)}
                  aria-label={historyOpen ? 'Hide chat list' : 'Show chat list'}
                  aria-expanded={historyOpen}
                  title={historyOpen ? 'Hide chat list' : 'Show chat list'}
                >
                  <PanelLeft size={18} strokeWidth={1.75} />
                </button>
              )}
              <div className="assistant-gemini-title">
                <Sparkles size={16} strokeWidth={1.75} className="assistant-gemini-spark" aria-hidden="true" />
                <strong>{activeTab === 'visual' ? 'Visual Preview' : (activeChat?.title || 'Garden Assistant')}</strong>
                <span>Zamboanga City</span>
              </div>
            </div>
            <div className="assistant-gemini-actions">
              {activeTab === 'chat' && usage && (
                <span className="assistant-gemini-quota" title="Hourly AI chat questions remaining">
                  {usage.remaining}/{usage.limit} left
                </span>
              )}
              {activeTab === 'visual' && usage?.imageQuota && (
                <span className="assistant-gemini-quota" title="Daily AI photo previews remaining">
                  {usage.imageQuota.remaining}/{usage.imageQuota.limit} left
                </span>
              )}
              {activeTab === 'chat' && (
                <button
                  type="button"
                  className="assistant-gemini-newchat"
                  onClick={startNewChat}
                  aria-label="Start new chat"
                >
                  <Plus size={15} strokeWidth={1.75} /> <span className="assistant-newchat-label">New chat</span>
                </button>
              )}
            </div>
          </div>
          <div className="assistant-mode-tabs assistant-gemini-mode-tabs" role="tablist" aria-label="AI assistant modes">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'chat'}
              className={`assistant-mode-tab${activeTab === 'chat' ? ' is-active' : ''}`}
              onClick={() => setActiveTab('chat')}
            >
              <Sparkles size={14} strokeWidth={2} /> Chat
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'visual'}
              className={`assistant-mode-tab${activeTab === 'visual' ? ' is-active' : ''}`}
              onClick={() => setActiveTab('visual')}
            >
              <Wand2 size={14} strokeWidth={2} /> Visual Preview
            </button>
          </div>
        </header>

        {activeTab === 'chat' ? (
          <div className="assistant-gemini-body">
            {historyOpen && (
              <aside className="assistant-gemini-history" aria-label="Previous garden chats">
                <div className="assistant-history-head">
                  <span>Your chats</span>
                  <button type="button" className="assistant-history-add" onClick={startNewChat} aria-label="Start new chat" title="New chat">
                    <Plus size={14} />
                  </button>
                </div>
                {chats.length === 0 ? (
                  <p className="assistant-history-empty">No saved chats yet. Ask a question to start your first one.</p>
                ) : (
                  <ul className="assistant-history-list">
                    {chats.map((chat) => {
                      const isActive = chat.id === activeChatId
                      return (
                        <li key={chat.id}>
                          <div
                            className={`assistant-history-item${isActive ? ' is-active' : ''}`}
                            role="button"
                            tabIndex={0}
                            onClick={() => { setActiveChatId(chat.id); setError('') }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault()
                                setActiveChatId(chat.id)
                                setError('')
                              }
                            }}
                          >
                            <MessageSquare size={14} className="assistant-history-icon" aria-hidden="true" />
                            <span className="assistant-history-title">{chat.title}</span>
                            <button
                              type="button"
                              className="assistant-history-del"
                              aria-label={`Delete chat ${chat.title}`}
                              onClick={(e) => deleteChat(chat.id, e)}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </aside>
            )}

            <div className="assistant-gemini-main">
              <div className="assistant-gemini-scroll" role="log" aria-live="polite">
                <div className="assistant-gemini-column">
                  {messages.length === 0 ? (
                    <div className="assistant-gemini-welcome">
                      <div className="assistant-gemini-art">
                        <GardenPlanningIllustration />
                      </div>
                      <strong>Hi, how can I help you today?</strong>
                      <p className="assistant-gemini-greeting">
                        Hi {user?.firstName || 'there'},
                      </p>
                      <h1>Where should we start your garden?</h1>
                      <div className="assistant-gemini-prompts">
                        {promptExamples.map(({ title, prompt, Icon }) => (
                          <button
                            type="button"
                            key={title}
                            className="assistant-gemini-prompt-card"
                            onClick={() => sendPrompt(prompt)}
                          >
                            <span className="assistant-gemini-prompt-icon" aria-hidden="true">
                              <Icon size={16} />
                            </span>
                            <strong>{title}</strong>
                            <span>{prompt}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="assistant-gemini-messages">
                      {messages.map((msg) => (
                        <div key={msg.id} className={`assistant-gemini-turn assistant-gemini-turn--${msg.role}`}>
                          {msg.role === 'user' ? (
                            <div className="assistant-gemini-user-pill">{msg.text}</div>
                          ) : (
                            <div className="assistant-gemini-reply">
                              <div className="assistant-gemini-avatar" aria-hidden="true">
                                <Sparkles size={15} />
                              </div>
                              <div className="assistant-gemini-reply-body">
                                <div className="assistant-bubble-text assistant-answer-formatted">
                                  {renderFormattedPlan(msg.text)}
                                </div>
                                {msg.disclaimer && (
                                  <p className="assistant-bubble-disclaimer">{msg.disclaimer}</p>
                                )}
                                {user?.role === 'client' && (
                                  <div className="inline-actions" style={{ marginTop: '12px' }}>
                                    <Link className="button button-sm" to="/inquiries/new?type=general">
                                      Post as service request <ArrowRight size={14} />
                                    </Link>
                                    <Link className="button button-outline button-sm" to="/services">
                                      Browse gardeners
                                    </Link>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {loading && (
                    <div className="assistant-gemini-reply" aria-label="AI is responding">
                      <div className="assistant-gemini-avatar" aria-hidden="true">
                        <Sparkles size={15} />
                      </div>
                      <div className="assistant-gemini-reply-body">
                        {streamingText ? (
                          <div className="assistant-bubble-text assistant-answer-formatted">
                            {renderFormattedPlan(streamingText)}
                          </div>
                        ) : (
                          <div className="assistant-typing-dots">
                            <span /><span /><span />
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {error && <div className="form-error" role="alert" style={{ marginTop: '12px' }}>{error}</div>}
                  <div ref={threadEndRef} />
                </div>
              </div>

              <div className="assistant-gemini-composer-dock">
                <form className="assistant-gemini-composer" onSubmit={submit}>
                  <textarea
                    id="garden-request"
                    aria-label="Ask Garden Assistant"
                    required
                    maxLength="3000"
                    rows="2"
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Ask about plants, yard layouts, or care tips..."
                  />
                  <button
                    className="assistant-gemini-send"
                    type="submit"
                    disabled={loading || !input.trim()}
                    aria-label="Send message"
                  >
                    <Send size={16} strokeWidth={1.75} />
                  </button>
                </form>
                <p className="assistant-gemini-footnote">
                  Garden Assistant gives informational suggestions · {input.length}/3000
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="assistant-gemini-scroll" style={{ padding: '24px clamp(16px, 3vw, 36px) 56px' }}>
            <div style={{ maxWidth: '1040px', margin: '0 auto' }}>
              {usage && !usage.imageGenerationEnabled ? (
                <div className="dashboard-panel" role="status">
                  <p className="eyebrow">Visual Garden Preview</p>
                  <h2>AI photo previews are currently turned off.</h2>
                  <p className="field-note">
                    To enable free Cloudflare Workers AI photo editing on your local setup, set <code>AI_IMAGE_GEN_ENABLED=true</code> along with <code>CF_ACCOUNT_ID</code> and <code>CF_API_TOKEN</code> in <code>backend/.env</code> and restart the backend server.
                  </p>
                </div>
              ) : (
                <>
                  {usage?.imageQuota && (
                    <p className="form-note" style={{ marginBottom: '12px' }}>
                      You have <strong>{usage.imageQuota.remaining}</strong> of <strong>{usage.imageQuota.limit}</strong> AI photo previews remaining in the last 24 hours.
                    </p>
                  )}
                  <div className="assistant-layout">
                    <form className="dashboard-panel profile-form assistant-form" onSubmit={submitVisualPreview}>
                      <label htmlFor="visual-photo-input" className="visual-upload-label">
                        1. Upload a photo of your yard or garden (JPEG, PNG, or WebP, max 5 MB)
                        <input
                          id="visual-photo-input"
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          disabled={visualLoading}
                          onChange={(e) => {
                            const picked = e.target.files?.[0] || null
                            setVisualFile(picked)
                            setVisualUploadedOriginalId(null)
                            setVisualConcepts([])
                            setSelectedConceptId(null)
                            setVisualError('')
                          }}
                        />
                      </label>
                      {visualLocalPreview && (
                        <div className="visual-selected-preview">
                          <img src={visualLocalPreview} alt="Selected yard preview" />
                          <span className="field-note">
                            <ImagePlus size={14} /> Ready to edit: <strong>{visualFile?.name}</strong>
                          </span>
                        </div>
                      )}
                      <label htmlFor="visual-edit-instructions">
                        2. Describe what to remove, clean, change, or add
                        <textarea
                          id="visual-edit-instructions"
                          required
                          maxLength="1000"
                          rows="5"
                          value={visualInstructions}
                          onChange={(event) => setVisualInstructions(event.target.value)}
                          placeholder="Example: Remove the yellowish dry grass and loose pebbles, trim the lawn cleanly, and add flowering bougainvillea plants along the fence."
                        />
                      </label>
                      <small className="field-note">{visualInstructions.length}/1000 characters · Gardening &amp; yard changes only</small>
                      {visualError && <div className="form-error" role="alert">{visualError}</div>}
                      <button
                        className="button"
                        type="submit"
                        disabled={visualLoading || (usage?.imageQuota && usage.imageQuota.remaining <= 0)}
                      >
                        <Wand2 size={15} strokeWidth={1.75} /> {visualLoading ? 'Generating preview (~6–10s)...' : 'Generate visual preview'}
                      </button>
                      <p className="assistant-disclaimer">
                        AI edits are visual concept previews only. Your original untouched photo is always preserved for accurate gardener quotes.
                      </p>
                    </form>
                    <aside className="assistant-examples dashboard-panel">
                      <h2>Sample edit instructions</h2>
                      {visualEditExamples.map((example) => (
                        <button type="button" key={example} onClick={() => setVisualInstructions(example)}>{example}</button>
                      ))}
                    </aside>
                  </div>

                  {activeVisualConcept?.generatedImage && (
                    <article className="dashboard-panel assistant-answer">
                      <div className="visual-concepts-head">
                        <div>
                          <p className="eyebrow">Before &amp; After visual concept</p>
                          <h2 style={{ margin: '2px 0 0', fontSize: '18px' }}>
                            Generated Concepts ({visualConcepts.length})
                          </h2>
                        </div>
                        <button
                          type="button"
                          className="button button-outline button-sm"
                          onClick={() => {
                            setVisualInstructions('')
                            document.getElementById('visual-edit-instructions')?.focus()
                          }}
                        >
                          <Plus size={14} strokeWidth={2} /> Try another concept
                        </button>
                      </div>

                      {visualConcepts.length > 1 && (
                        <div className="visual-concept-strip" role="tablist" aria-label="Generated garden concepts">
                          {visualConcepts.map((concept, idx) => {
                            const isSelected = concept.id === activeVisualConcept.id
                            const conceptNum = visualConcepts.length - idx
                            return (
                              <button
                                key={concept.id}
                                type="button"
                                role="tab"
                                aria-selected={isSelected}
                                className={`visual-concept-thumb${isSelected ? ' is-active' : ''}`}
                                onClick={() => setSelectedConceptId(concept.id)}
                                title={concept.instructions}
                              >
                                <img
                                  src={getRequestImageUrl(concept.generatedImage.id)}
                                  alt={`Concept ${conceptNum}`}
                                />
                                <div className="visual-concept-meta">
                                  <strong>Concept #{conceptNum}</strong>
                                  <span>{concept.instructions}</span>
                                </div>
                              </button>
                            )
                          })}
                        </div>
                      )}

                      <div className="visual-compare-grid">
                        <figure className="visual-compare-card">
                          <span className="photo-kind-badge">Before · Original Photo</span>
                          <a
                            href={getRequestImageUrl(activeVisualConcept.originalImage.id)}
                            target="_blank"
                            rel="noreferrer"
                            title="Open full-size original photo"
                          >
                            <img src={getRequestImageUrl(activeVisualConcept.originalImage.id)} alt="Original uploaded yard" />
                          </a>
                          <figcaption className="visual-compare-actions">
                            <a
                              className="table-action"
                              href={getRequestImageUrl(activeVisualConcept.originalImage.id)}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <ExternalLink size={13} /> Open full size
                            </a>
                          </figcaption>
                        </figure>
                        <figure className="visual-compare-card is-ai">
                          <span className="photo-kind-badge is-ai">After · AI Concept Preview</span>
                          <a
                            href={getRequestImageUrl(activeVisualConcept.generatedImage.id)}
                            target="_blank"
                            rel="noreferrer"
                            title="Open full-size AI concept preview"
                          >
                            <img src={getRequestImageUrl(activeVisualConcept.generatedImage.id)} alt="AI edited garden concept preview" />
                          </a>
                          <figcaption className="visual-compare-actions">
                            <a
                              className="table-action"
                              href={getRequestImageUrl(activeVisualConcept.generatedImage.id)}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <ExternalLink size={13} /> Open full size
                            </a>
                            <a
                              className="table-action"
                              href={getRequestImageUrl(activeVisualConcept.generatedImage.id)}
                              download={`hugatiera-garden-preview-${activeVisualConcept.generatedImage.id}.png`}
                            >
                              <Download size={13} /> Save preview
                            </a>
                          </figcaption>
                        </figure>
                      </div>
                      <p className="field-note" style={{ marginTop: '10px', marginBottom: 0 }}>
                        <strong>Prompt used:</strong> {activeVisualConcept.instructions}
                      </p>
                      <p className="assistant-disclaimer" style={{ marginTop: '8px' }}>
                        {activeVisualConcept.disclaimer}
                      </p>
                      {user?.role === 'client' && (
                        <div className="inline-actions" style={{ marginTop: '14px' }}>
                          <button type="button" className="button button-sm" onClick={handleUseVisualInRequest}>
                            Use this concept in a service request <ArrowRight size={15} />
                          </button>
                          <Link className="button button-outline button-sm" to="/services">
                            Browse local gardeners
                          </Link>
                        </div>
                      )}
                    </article>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </section>
    </main>
  )
}
