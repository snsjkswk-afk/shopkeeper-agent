/**
 * 前端应用主组件
 * 负责聊天会话状态、SSE 事件消费和整体页面布局
 */
import { ChartNoAxesColumnIncreasing, CircleHelp, Database, History, PanelLeft, Plus, Star, Trash2, X, } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Composer } from "./components/Composer";
import { EmptyState } from "./components/EmptyState";
import { MessageBubble } from "./components/MessageBubble";
import { streamQuery } from "./lib/agentApi";
import { summarizeResult } from "./lib/format";
import type { AgentEvent, ChatMessage, StepState } from "./types/agent";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "Vite /api proxy";

function makeId() {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function upsertStep(steps: StepState[] = [], event: Extract<AgentEvent, { type: "progress" }>) {
  const next = steps.filter((item) => item.step !== event.step);
  next.push({
    step: event.step,
    status: event.status,
    updatedAt: Date.now(),
  });
  return next;
}

function readQuestions(key: string): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value.filter(q => typeof q === "string") : [];
  } catch {
    return [];
  }
}

function useQuestions(name: string) {
  const key = "shopkeeper:" + name;
  const [items, setItems] = useState(() => readQuestions(key));

  useEffect(() => {
    // 其他标签页可能已连续修改或清空列表，只读取最新值，避免回写旧记录。
    function syncQuestions(event: StorageEvent) {
      if (event.key === key || event.key === null) setItems(readQuestions(key));
    }
    window.addEventListener("storage", syncQuestions);
    return () => window.removeEventListener("storage", syncQuestions);
  }, [key]);

  function saveQuestions(next: string[]) {
    setItems(next);
    try { localStorage.setItem(key, JSON.stringify(next)); }
    catch { /* 浏览器禁用存储时仍可在当前页面使用。 */ }
  }

  return [items, saveQuestions] as const;
}

export default function App() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [activeController, setActiveController] = useState<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const isStreaming = Boolean(activeController);
  const canSubmit = draft.trim().length > 0 && !isStreaming;

  const [compactView] = useState(() => window.matchMedia("(max-width: 800px)"));
  const [compact, setCompact] = useState(compactView.matches);
  const [desktopOpen, setDesktopOpen] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const sidebar = compact ? drawerOpen : desktopOpen;
  const setSidebar = compact ? setDrawerOpen : setDesktopOpen;

  useEffect(() => {
    function syncLayout() {
      setCompact(compactView.matches);
      setDrawerOpen(false);
    }
    compactView.addEventListener("change", syncLayout);
    syncLayout();
    return () => compactView.removeEventListener("change", syncLayout);
  }, [compactView]);

  const [recent, setRecent] = useQuestions("recent");
  const [stars, setStars] = useQuestions("stars");
  const help = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  const sidebarToggle = useRef<HTMLButtonElement>(null);

  function closeDrawer() {
    flushSync(() => setDrawerOpen(false));
    sidebarToggle.current?.focus();
  }

  function fill(question: string) {
    setDraft(question);
    if (drawerOpen) flushSync(() => setDrawerOpen(false));
    input.current?.focus();
  }

  useEffect(() => {
    const feed = scrollRef.current;
    if (!feed) return;
    if (!messages.length) {
      feed.scrollTop = 0;
      return;
    }
    feed.scrollTo({
      top: feed.scrollHeight,
      behavior: "smooth",
    });
  }, [messages]);

  const startQuery = async (rawQuery = draft) => {
    const query = rawQuery.trim();
    if (!query || isStreaming) return;

    setRecent([query, ...recent.filter(q => q !== query)].slice(0, 20));
    const userMessage: ChatMessage = {
      id: makeId(),
      role: "user",
      content: query,
      createdAt: Date.now(),
    };

    const assistantId = makeId();
    const assistantMessage: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "正在连接问数智能体...",
      createdAt: Date.now(),
      status: "streaming",
      steps: [],
    };

    const controller = new AbortController();
    setActiveController(controller);
    setDraft("");
    setMessages((current) => [...current, userMessage, assistantMessage]);

    const onEvent = (event: AgentEvent) => {
      setMessages((current) =>
        current.map((message) => {
          if (message.id !== assistantId) return message;

          if (event.type === "progress") {
            return {
              ...message,
              content: event.status === "running" ? `正在执行：${event.step}` : message.content,
              steps: upsertStep(message.steps, event),
            };
          }

          if (event.type === "result") {
            return {
              ...message,
              status: "done",
              content: summarizeResult(event.data),
              result: event.data,
            };
          }

          return {
            ...message,
            status: "error",
            content: "这次查询没有成功。",
            error: event.message,
          };
        }),
      );
    };

    try {
      await streamQuery(query, { signal: controller.signal, onEvent });
      setMessages((current) =>
        current.map((message) =>
          message.id === assistantId && message.status === "streaming"
            ? { ...message, status: "error", content: "连接已结束，未收到查询结果。请重试。" }
            : message,
        ),
      );
    } catch (error) {
      const isAbort = error instanceof DOMException && error.name === "AbortError";
      setMessages((current) =>
        current.map((message) =>
          message.id === assistantId && message.status === "streaming"
            ? {
                ...message,
                status: isAbort ? "done" : "error",
                content: isAbort ? "已停止本次查询。" : "无法连接问数接口。",
                error: isAbort ? undefined : error instanceof Error ? error.message : String(error),
              }
            : message,
        ),
      );
    } finally {
      setActiveController(null);
    }
  };

  const stopQuery = () => {
    activeController?.abort();
  };

  const clearConversation = () => {
    if (isStreaming) return;
    // 首页会重新挂载输入框，先完成渲染再由 fill 聚焦。
    flushSync(() => setMessages([]));
    fill("");
  };

  function questionList(items: string[], favorite: boolean) {
    return <section>
      <h2>{favorite ? <Star/> : <History/>}{favorite ? "我的收藏" : "最近提问"}
        {!favorite && !!items.length && <button title="清空最近提问" onClick={() => {
          if (window.confirm("清空最近提问？收藏的问题会保留。")) setRecent([]);
        }}><Trash2/></button>}
      </h2>
      {items.length === 0 && <p>{favorite ? "点击问题旁的星标即可收藏" : "提问后，问题会显示在这里"}</p>}
      {items.map(q => {
        const saved = stars.includes(q);
        return <div className="question" key={q}>
          <button title={q} onClick={() => fill(q)}>{q}</button>
          <button className={saved ? "saved" : ""} title={saved ? "取消收藏" : "收藏问题"}
            onClick={() => setStars(saved ? stars.filter(item => item !== q) : [q, ...stars])}><Star/></button>
        </div>;
      })}
    </section>;
  }

  const home = !messages.length;
  const composer = <Composer input={input} value={draft} disabled={!canSubmit} isStreaming={isStreaming}
    onChange={setDraft} onSubmit={() => startQuery()} onStop={stopQuery}/>;

  return <div className="workspace" onKeyDown={event => {
    if (drawerOpen && event.key === "Escape" && !help.current?.open) closeDrawer();
  }}>
    {sidebar && <>
      <button className="veil" aria-label="关闭侧栏" tabIndex={-1} onClick={closeDrawer}/>
      <aside>
        <div className="brand"><span><ChartNoAxesColumnIncreasing strokeWidth={3}/></span>电商问数
          <button aria-label="收起侧栏" autoFocus={compact} onClick={closeDrawer}><X/></button>
        </div>
        <button className="new" onClick={clearConversation} disabled={isStreaming}><Plus/>新建会话</button>
        <div className="library">
          {questionList(recent, false)}
          {questionList(stars, true)}
        </div>
        <button className="source" onClick={() => help.current?.showModal()}><Database/>电商数据仓库<CircleHelp/></button>
      </aside>
    </>}
    <main inert={drawerOpen}>
      <header>
        <button ref={sidebarToggle} title="切换侧栏" aria-expanded={sidebar} onClick={() => setSidebar(!sidebar)}><PanelLeft/></button>
        <b>智能问数</b>
        {!home && <button title="新建会话" disabled={isStreaming} onClick={clearConversation}><Plus/></button>}
        <button className="help" onClick={() => help.current?.showModal()}><CircleHelp/>使用帮助</button>
      </header>
      <div className="feed" ref={scrollRef}>
        {home ? <EmptyState onSelect={fill}>{composer}</EmptyState> :
          <div className="conversation">
            {messages.map(message => <MessageBubble key={message.id} message={message}/>)}
            {messages[messages.length - 1]?.status === "error" && <button className="retry" onClick={() => fill(messages[messages.length - 2].content)}>编辑后重试</button>}
          </div>}
      </div>
      {!home && <div className="dock">{composer}</div>}
      <footer>AI 生成的分析结果仅供参考，请核对关键数据</footer>
    </main>
    <dialog ref={help} aria-label="使用帮助">
      <h2>使用帮助<button aria-label="关闭" onClick={() => help.current?.close()}><X/></button></h2>
      <b>如何提问</b>
      <p>写清时间范围、统计指标和分组方式。点击示例可填入问题，修改后按 Enter 发送，Shift + Enter 换行。每次提问独立查询。</p>
      <b>历史与收藏</b>
      <p>此浏览器保留最近 20 个问题和星标收藏。新建会话会清空当前对话，侧栏问题可以重新填入。查询结果不会保存到历史中。</p>
      <b>数据接口</b>
      <p>当前配置为 {API_BASE_URL}。如连接失败，请检查后端服务及数仓配置。</p>
    </dialog>
  </div>;
}

