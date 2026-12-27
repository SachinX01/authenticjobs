import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCheck,
  Clock3,
  History,
  LockKeyhole,
  Maximize2,
  Minimize2,
  MessageCircle,
  Radio,
  RotateCcw,
  ShieldCheck,
  ShieldAlert,
  ScanLine,
  Trash2,
  X,
  LoaderCircle,
  CheckCircle2,
  AlertTriangle,
  CircleHelp,
  Timer,
  MessagesSquare,
} from "lucide-react";
import type { Level } from "../domain/types";
import "./whatsapp-live.css";

type Analysis = {
  risk: Level;
  company?: string;
  position?: string;
  location?: string;
  salary?: string;
  payment?: string;
  careers?: string;
  evidence: string;
  ms: number;
  warnings: {
    title: string;
    severity: string;
    phrase?: string;
    reason: string;
  }[];
  actions: string[];
};
type Entry = {
  id: string;
  at: number;
  message: string;
  sender: string;
  analysis?: Analysis;
  notice?: string;
};
const tone: Record<Level, string> = {
  "High concern": "danger",
  Caution: "caution",
  "No major warning signs detected": "good",
  "Insufficient information": "neutral",
};
const icons: Record<Level, typeof ShieldAlert> = {
  "High concern": ShieldAlert,
  Caution: AlertTriangle,
  "No major warning signs detected": CheckCircle2,
  "Insufficient information": CircleHelp,
};
const time = (at: number) =>
  new Date(at).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
const base = "/api/whatsapp-live/";
async function command(route: string, body = "") {
  return (
    await fetch(base + route, {
      method: "POST",
      body,
      cache: "no-store",
      headers: { "X-AJ-Live": "1" },
      signal: AbortSignal.timeout(5000),
    })
  ).status;
}
function Brand() {
  return (
    <a href="/" className="brand">
      <ShieldCheck size={30} strokeWidth={2.4} />
      Authenticate<span>Jobs</span>
    </a>
  );
}
function Waiting({ online }: { online: boolean }) {
  return (
    <div className="wl-empty">
      <div className="wl-art" aria-hidden="true">
        <div>
          <MessageCircle size={64} />
          <i />
          <i />
          <i />
        </div>
        <ShieldCheck size={46} />
      </div>
      <h2>
        {online
          ? "Waiting for incoming WhatsApp messages"
          : "Connecting to the WhatsApp scanner"}
      </h2>
      <p>
        {online
          ? "Send a recruitment text from your linked phone to the Twilio WhatsApp number. Your scan will appear here automatically."
          : "The live preview will resume when the dashboard server is available."}
      </p>
      <div className="wl-steps">
        <span>
          <MessagesSquare />
          Send a text
        </span>
        <span>
          <ScanLine />
          Check warning signs
        </span>
        <span>
          <ShieldCheck />
          Review next steps
        </span>
      </div>
    </div>
  );
}
function Results({ data }: { data: Analysis }) {
  const Icon = icons[data.risk];
  const details = [
    ["Company", data.company],
    ["Position", data.position],
    ["Salary", data.salary],
    ["Location", data.location],
    ["Payment requested", data.payment],
    ["Evidence quality", data.evidence],
  ];
  const n = data.warnings.length;
  return (
    <div className="wl-result">
      <div className={"wl-risk " + tone[data.risk]}>
        <Icon size={36} />
        <div>
          <small>Risk assessment</small>
          <h2>{data.risk}</h2>
        </div>
        <strong>
          {n} warning{n === 1 ? "" : "s"}
        </strong>
      </div>
      <dl>
        {details.map(([name, value]) =>
          value ? (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ) : null,
        )}
      </dl>
      {n > 0 ? (
        <section className="wl-warnings">
          <h3>Warning signs</h3>
          {data.warnings.map((f, i) => (
            <div
              className="wl-finding"
              key={f.title}
              style={{ animationDelay: i * 45 + "ms" }}
            >
              <div>
                <b>{f.title}</b>
                <span
                  className={f.severity === "moderate" ? "caution" : "danger"}
                >
                  {f.severity}
                </span>
              </div>
              <p>
                {f.phrase && (
                  <>
                    <mark>{f.phrase}</mark>{" "}
                  </>
                )}
                {f.reason}
              </p>
            </div>
          ))}
        </section>
      ) : (
        <p className="wl-note">
          This text alone cannot verify the employer, sender or job offer.
        </p>
      )}
    </div>
  );
}
function Actions({ data }: { data: Analysis }) {
  return (
    <section className="wl-actions">
      <h3>
        <ShieldCheck size={21} /> Recommended actions
      </h3>
      <ul>
        {data.actions.map((action) => (
          <li key={action}>{action}</li>
        ))}
      </ul>
      <div className="wl-tools">
        <a
          target="_blank"
          rel="noreferrer"
          href={data.careers || "/#employers"}
        >
          {data.careers ? "Official careers page" : "Verify employer"}{" "}
          <ArrowUpRight size={15} />
        </a>
        <a target="_blank" rel="noreferrer" href="/#recovery">
          Recovery help <ArrowUpRight size={15} />
        </a>
      </div>
    </section>
  );
}
function ScanView({ entry, clear }: { entry: Entry; clear: () => void }) {
  const a = entry.analysis;
  return (
    <div className="wl-grid" key={entry.id}>
      <div className="wl-left">
        <section className="wl-message">
          <div className="wl-source">
            <MessageCircle size={21} />
            <strong>WhatsApp</strong> <span>{entry.sender}</span>
            <button
              aria-label="Dismiss message"
              title="Clear current result"
              onClick={clear}
            >
              <X size={18} />
            </button>
          </div>
          <div className="wl-chat">
            <div className="wl-bubble">
              {entry.message || "Empty message"}
              <small>
                {time(entry.at)} <CheckCheck size={16} />
              </small>
            </div>
          </div>
          <div className="wl-caption">
            <LockKeyhole size={14} />
            Masked preview · Sender is the submitter
          </div>
        </section>
        {a && <Actions data={a} />}
      </div>
      <section className="wl-analysis" aria-label="Scan results">
        <div className="wl-line">
          <h3>
            <ScanLine size={21} />
            Scan analysis
          </h3>
          {a && (
            <small>
              <Timer size={15} />
              {a.ms.toFixed(2)} ms
            </small>
          )}
        </div>
        {a ? (
          <Results data={a} />
        ) : entry.notice ? (
          <p className="wl-notice">{entry.notice}</p>
        ) : (
          <p role="status" className="wl-progress">
            <LoaderCircle />
            Analysing recruitment text…
          </p>
        )}
      </section>
    </div>
  );
}
export default function WhatsAppLive() {
  const [status, setStatus] = useState<
    "Starting" | "Locked" | "Connecting" | "Connected" | "Reconnecting"
  >("Starting");
  const [current, setCurrent] = useState<Entry>(),
    [history, setHistory] = useState<Entry[]>([]),
    [last, setLast] = useState<number>();
  const [error, fail] = useState(""),
    [full, setFull] = useState(false),
    [busy, setBusy] = useState(false);
  const root = useRef<HTMLDivElement>(null),
    input = useRef<HTMLInputElement>(null);
  const [attempt, refresh] = useState(0);
  const online = status === "Connected";
  function reset() {
    setHistory([]);
    setCurrent(undefined);
    setLast(undefined);
  }
  useEffect(() => {
    document.title = "WhatsApp Live Scanner | AuthenticateJobs";
    const fullscreen = () =>
      setFull(document.fullscreenElement === root.current);
    document.addEventListener("fullscreenchange", fullscreen);
    let stopped = false,
      source: EventSource | undefined,
      timer: number | undefined,
      watch: number | undefined;
    function stop() {
      source?.close();
      source = undefined;
      window.clearTimeout(timer);
      window.clearTimeout(watch);
    }
    function lock() {
      stop();
      reset();
      setStatus("Locked");
      if (document.fullscreenElement) void document.exitFullscreen();
    }
    function retry() {
      if (stopped) return;
      stop();
      setStatus("Reconnecting");
      timer = window.setTimeout(connect, 1800);
    }
    function offline() {
      if (source) retry();
    }
    window.addEventListener("offline", offline);
    function beat() {
      window.clearTimeout(watch);
      watch = window.setTimeout(retry, 26000);
    }
    async function connect() {
      try {
        const code = await command("session");
        if (stopped) return;
        if (code === 401 || code === 403) return lock();
        if (code !== 204) return retry();
        source = new EventSource(base + "events");
        const stream = source;
        beat();
        stream.onerror = retry;
        stream.addEventListener("pulse", beat);
        stream.addEventListener("locked", lock);
        for (const name of ["snapshot", "incoming", "completed"]) {
          stream.addEventListener(name, (event) => {
            if (stopped || source !== stream) return;
            try {
              beat();
              const value = JSON.parse((event as MessageEvent).data);
              if (name === "snapshot") {
                const list = value as Entry[];
                setStatus("Connected");
                setHistory(list);
                setLast(list[0]?.at);
                setCurrent((old) =>
                  old &&
                  (old.analysis || old.notice) &&
                  list.some((e) => e.id === old.id) &&
                  list[0]?.at <= old.at
                    ? old
                    : list[0],
                );
              } else {
                const entry = value as Entry;
                setLast(entry.at);
                setCurrent(entry);
                if (name === "completed")
                  setHistory((prev) =>
                    [entry, ...prev.filter((e) => e.id !== entry.id)].slice(
                      0,
                      10,
                    ),
                  );
              }
            } catch {
              retry();
            }
          });
        }
      } catch {
        retry();
      }
    }
    void connect();
    const expiry = window.setInterval(() => {
      const cutoff = Date.now() - 15 * 60000;
      setHistory((h) => h.filter((v) => v.at > cutoff));
      setCurrent((v) => (v && v.at > cutoff ? v : undefined));
      setLast((t) => (t && t > cutoff ? t : undefined));
    }, 10000);
    return () => {
      stopped = true;
      stop();
      window.clearInterval(expiry);
      window.removeEventListener("offline", offline);
      document.removeEventListener("fullscreenchange", fullscreen);
    };
  }, [attempt]);
  async function unlock() {
    setBusy(true);
    fail("");
    try {
      const response = await command("unlock", input.current!.value);
      if (response === 204) {
        setStatus("Connecting");
        refresh((n) => n + 1);
      } else
        fail(
          response === 429
            ? "Too many attempts. Wait one minute."
            : "Check the private access code and try again.",
        );
    } catch {
      fail("Dashboard server unavailable. Please retry.");
    } finally {
      setBusy(false);
    }
  }
  async function manage(action: "lock" | "clear") {
    fail("");
    if (action === "lock") {
      reset();
      setStatus("Locked");
    }
    try {
      const result = await command(action);
      if (result === 401 || action === "lock") refresh((n) => n + 1);
      if (result !== 204) throw Error();
      reset();
    } catch {
      fail(
        "Could not confirm this action with the server. Retry when connected.",
      );
    }
  }
  async function present() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await root.current?.requestFullscreen();
    } catch {
      fail("Fullscreen is unavailable in this browser.");
    }
  }
  const locked = status === "Locked" || status === "Starting";
  return (
    <div className={"wl" + (full ? " presenting" : "")} ref={root}>
      <div className="wl-top">
        <Brand />
        <div className="wl-tools">
          <a href="/">
            <ArrowLeft size={16} />
            Scanner
          </a>
          {!locked && (
            <button onClick={() => manage("lock")}>
              <LockKeyhole size={16} />
              Lock
            </button>
          )}
        </div>
      </div>
      <main>
        {locked ? (
          <section className="wl-lock">
            <LockKeyhole size={32} />
            <h1>WhatsApp Live Scanner</h1>
            {status === "Starting" ? (
              <p role="status">Checking access…</p>
            ) : (
              <>
                <p>
                  Enter the private presentation code from the computer running
                  AuthenticateJobs.
                </p>
                <label>
                  Access code
                  <input
                    type="password"
                    autoComplete="off"
                    ref={input}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !busy) void unlock();
                    }}
                  />
                </label>
                <button className="primary" onClick={unlock} disabled={busy}>
                  Open live scanner
                </button>
              </>
            )}
          </section>
        ) : (
          <>
            <div className="wl-line wl-heading">
              <div>
                <div className="eyebrow">
                  <Radio size={17} />
                  WhatsApp submission · Live web preview
                </div>
                <h1>WhatsApp Live Scanner</h1>
              </div>
              <div className="wl-tools">
                <button onClick={() => manage("clear")}>
                  <RotateCcw size={17} />
                  Reset
                </button>
                <button className="wl-present" onClick={present}>
                  {full ? (
                    <>
                      <Minimize2 size={18} />
                      Exit fullscreen
                    </>
                  ) : (
                    <>
                      <Maximize2 size={18} />
                      Present fullscreen
                    </>
                  )}
                </button>
              </div>
            </div>
            <div className="wl-status" role="status">
              <b className={online ? "is-online" : ""}>
                <i />
                {status}
              </b>
              <span>
                <ScanLine />
                Engine {online ? "ready · 13 rules" : "unavailable"}
              </span>
              <span>
                <Clock3 />
                Last received {last ? time(last) : "—"}
              </span>
            </div>
            {!online && (
              <p role="alert" className="wl-note">
                Live updates paused. Retrying automatically.
              </p>
            )}
            <div className="wl-sr" aria-live="polite">
              {current?.analysis?.risk ||
                current?.notice ||
                (current ? "Analysing" : "Waiting")}
            </div>
            {current ? (
              <ScanView entry={current} clear={() => setCurrent(undefined)} />
            ) : (
              <Waiting online={online} />
            )}
            {!full && (
              <section className="wl-history">
                <div className="wl-line">
                  <h3>
                    <History size={19} />
                    Recent scans <small>{history.length} / 10</small>
                  </h3>
                  <div className="wl-tools">
                    <button
                      disabled={!current}
                      onClick={() => setCurrent(undefined)}
                    >
                      Clear current result
                    </button>
                    <button
                      disabled={!history.length}
                      onClick={() => manage("clear")}
                    >
                      <Trash2 size={15} />
                      Clear history
                    </button>
                  </div>
                </div>
                {history.length ? (
                  <div className="wl-list">
                    {history.map((entry) => (
                      <button
                        key={entry.id}
                        aria-pressed={current?.id === entry.id}
                        onClick={() => {
                          setCurrent(entry);
                          window.scrollTo(0, 0);
                        }}
                      >
                        <small>{time(entry.at)}</small>
                        <b>{entry.analysis?.company || "WhatsApp message"}</b>
                        <span
                          className={
                            entry.analysis
                              ? tone[entry.analysis.risk]
                              : "neutral"
                          }
                        >
                          {entry.analysis?.risk || "Message only"}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p>
                    Scans stay in this private session for up to 15 minutes.
                  </p>
                )}
              </section>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="wl-note">
            {error}
          </p>
        )}
      </main>
    </div>
  );
}
