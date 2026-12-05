import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRoom } from '../store/room';
import { tx, useT } from '../i18n';

export function Chat({ dark }: { dark?: boolean }) {
  const chat = useRoom((s) => s.chat);
  const send = useRoom((s) => s.sendChat);
  const [text, setText] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const tt = useT();

  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight });
  }, [chat.length]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    setText('');
    try {
      await send(t);
    } catch {
      setText(t);
    }
  }

  return (
    <div className="chat-box">
      <div className="chat-messages" ref={box} aria-live="polite" aria-label={tt('Room chat')}>
        {chat.length === 0 && <p className="sys">{tt('Say hi to the table!')}</p>}
        {chat.map((m) =>
          m.system ? (
            <p key={m.id} className="sys" style={dark ? { color: 'var(--cream-3)' } : undefined}>
              {tx(m.text)}
            </p>
          ) : (
            <p key={m.id}>
              <strong>{m.displayName}:</strong> {m.text}
            </p>
          ),
        )}
      </div>
      <form className="row" style={{ gap: 4, marginTop: 6, flexWrap: 'nowrap' }} onSubmit={submit}>
        <label htmlFor="chat-input" className="sr-only">
          {tt('Chat message')}
        </label>
        <input
          id="chat-input"
          className="px-input grow"
          style={{ fontSize: 14, padding: '6px 8px' }}
          maxLength={200}
          placeholder={tt('Message...')}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="px-btn sm" disabled={!text.trim()}>
          {tt('Send')}
        </button>
      </form>
    </div>
  );
}
