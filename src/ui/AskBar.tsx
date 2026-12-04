import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { LEVELS, type Level } from '../core';
import { effectiveProfile, useApp, type AgentId } from '../store';
import { fetchAgents, requestDesign, type AgentStatus } from './agentClient';
import { listen, speak, speechSupported } from './speech';

/** Text + voice input that asks the local AI agent for a new (or changed) design. */
export function AskBar({ modify = false }: { modify?: boolean }) {
  const s = useApp();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [listening, setListening] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [agents, setAgents] = useState<AgentStatus | null>(null);
  const stopRef = useRef<() => void>(() => {});
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    fetchAgents().then(setAgents);
  }, []);

  useEffect(() => {
    if (!busy) return;
    let i = 0;
    setStatus(t.thinking[0]);
    const timer = setInterval(() => setStatus(t.thinking[++i % t.thinking.length]), 2500);
    return () => clearInterval(timer);
  }, [busy]);

  async function submit(value = text) {
    const request = value.trim();
    if (!request || busy) return;
    setBusy(true);
    setError('');
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      await requestDesign(
        {
          agent: s.agent,
          request,
          currentDesign: modify ? s.plan?.design : undefined,
          level: modify && s.plan ? s.plan.level : s.level,
          inventory: s.inventory,
          profile: effectiveProfile(s.brandId, s.calibration[s.brandId]),
          locale: t.lang,
        },
        (e) => {
          if (e.type === 'status') {
            setReviewing(e.text === 'reviewing');
          } else if (e.type === 'result') {
            s.openDesign(e.design, e.reply);
            if (s.autoSpeak) speak(e.reply);
            setText('');
          } else if (e.type === 'error') {
            setError(`${t.aiFailed}（${e.text}）`);
          }
        },
        ctrl.signal,
      );
    } catch (err) {
      if ((err as Error).name !== 'AbortError') setError(t.aiFailed);
    } finally {
      setBusy(false);
      setReviewing(false);
    }
  }

  function toggleMic() {
    if (listening) {
      stopRef.current();
      return;
    }
    if (!speechSupported()) {
      setError(t.micUnsupported);
      return;
    }
    setListening(true);
    let last = '';
    stopRef.current = listen(
      (said, final) => {
        last = said;
        setText(said);
        if (final) stopRef.current();
      },
      () => {
        setListening(false);
        if (last.trim()) submit(last);
      },
    );
  }

  const ready = agents?.[s.agent] ?? false;

  return (
    <div className={`ask ${modify ? 'ask-modify' : ''}`}>
      <div className="ask-row">
        <button className={`mic ${listening ? 'on' : ''}`} onClick={toggleMic} disabled={busy} aria-label={t.micStart}>
          {listening ? '👂' : '🎤'}
        </button>
        <input
          className="ask-input"
          value={text}
          placeholder={modify ? t.changeIt : t.askPlaceholder}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          disabled={busy}
        />
        {busy ? (
          <button className="btn ghost" onClick={() => abortRef.current?.abort()}>
            ✋
          </button>
        ) : (
          <button className="btn primary" onClick={() => submit()} disabled={!text.trim()}>
            {modify ? t.changeButton : t.askButton}
          </button>
        )}
      </div>
      {!modify && (
        <div className="ask-meta">
          <span>{t.difficulty}：</span>
          {LEVELS.map((l) => (
            <label key={l.level} className={`chip ${s.level === l.level ? 'sel' : ''}`}>
              <input type="radio" name="level" checked={s.level === l.level} onChange={() => s.setSettings({ level: l.level as Level })} />
              {t.levelLabel(l.level)} <em>{t.ages(l.ages)}</em>
            </label>
          ))}
        </div>
      )}
      <div className="ask-meta">
        <span>{t.agent}：</span>
        {(['claude', 'codex'] as AgentId[]).map((id) => (
          <label key={id} className={`chip ${s.agent === id ? 'sel' : ''}`}>
            <input type="radio" name="agent" checked={s.agent === id} onChange={() => s.setSettings({ agent: id })} />
            {id === 'claude' ? 'Claude' : 'Codex'}
            {agents && !agents[id] && <em> · {t.agentOffline}</em>}
          </label>
        ))}
        {listening && <span className="hint">{t.micListening}</span>}
        {busy && <span className="hint pulse">{reviewing ? t.reviewing : status}</span>}
        {!busy && agents && !ready && <span className="hint warn">{s.agent === 'codex' ? 'npm i -g @openai/codex' : '請安裝 Claude Code'}</span>}
      </div>
      {error && <div className="ask-error">{error}</div>}
    </div>
  );
}
