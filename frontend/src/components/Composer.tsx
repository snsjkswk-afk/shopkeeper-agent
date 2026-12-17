import { ArrowUp, Square, Database, X } from "lucide-react";
import type { RefObject } from "react";

type Props = {
  input: RefObject<HTMLTextAreaElement | null>;
  value: string;
  disabled: boolean;
  isStreaming: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onStop: () => void;
};

export function Composer({input, value, disabled, isStreaming, onChange, onSubmit, onStop}: Props) {
  return <form className="composer" onSubmit={event => {
    event.preventDefault();
    if (!disabled) onSubmit();
  }}>
    <textarea ref={input} rows={2} aria-label="输入问题" placeholder="输入你想了解的数据问题，例如：上个月各品类的销售额是多少？"
      value={value} onChange={event => onChange(event.target.value)}
      onKeyDown={event => {
        if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
          event.preventDefault();
          if (!disabled) onSubmit();
        }
      }}/>
    <div>
      <span><Database/>电商数仓</span>
      {value && <button type="button" title="清空输入" onClick={() => {onChange(""); input.current?.focus();}}><X/></button>}
      <small>Enter 发送 · Shift + Enter 换行</small>
      {isStreaming ? <button key="stop" type="button" className="send" aria-label="停止" onClick={onStop}><Square/></button> :
        <button key="send" className="send" aria-label="发送" disabled={disabled}><ArrowUp/></button>}
    </div>
  </form>;
}
