import { ArrowUpRight, ChartColumn, Package, Trophy, Users, RefreshCw, Lightbulb } from "lucide-react";
import { useState, type ReactNode } from "react";

const topics = [
  {icon: ChartColumn, title: "销售分析", questions: ["2025 年第一季度各大区 GMV 排名如何？", "2025 年各月的销售额变化趋势如何？"]},
  {icon: Package, title: "商品分析", questions: ["2025 年 3 月各品类的销量和销售额是多少？", "2025 年第一季度销量最高的 10 个商品是哪些？"]},
  {icon: Trophy, title: "热销排行", questions: ["华东地区 2025 年第一季度销售额前 5 的商品有哪些？", "2025 年 3 月销售额排名前 5 的品类有哪些？"]},
  {icon: Users, title: "会员分析", questions: ["2025 年第一季度各会员等级的订单数和销售额是多少？", "2025 年 3 月各会员等级的客单价是多少？"]},
];

function Assistant() {
  return <svg className="assistant" viewBox="0 0 140 92" aria-hidden="true">
    <defs>
      <linearGradient id="blue" x2=".4" y2="1"><stop stopColor="#78cbff"/><stop offset=".6" stopColor="#3976ff"/><stop offset="1" stopColor="#2040cd"/></linearGradient>
      <radialGradient id="shell" cx=".4" cy=".25" r=".8"><stop stopColor="white"/><stop offset=".62" stopColor="#f3faff"/><stop offset="1" stopColor="#96baff"/></radialGradient>
    </defs>
    <g fill="url(#blue)">
      <path d="M119 9Q120 20 130 21Q120 23 119 33Q117 23 108 21Q117 20 119 9M18 43Q19 51 26 52Q19 53 18 61Q17 53 10 52Q17 51 18 43"/>
      <g transform="rotate(-7 70 48)">
        <path d="M70 24V12" stroke="#387cff" strokeWidth="4"/><circle cx="70" cy="10" r="6"/>
        <rect x="26" y="40" width="88" height="26" rx="12"/>
        <rect x="32" y="19" width="76" height="62" rx="28" fill="url(#shell)" stroke="#c2dbff"/>
        <rect x="40" y="32" width="60" height="38" rx="18" fill="#132e67" stroke="white" strokeWidth="2"/>
        <path d="M56 45v9m28-9v9" stroke="#6cefff" strokeWidth="6" strokeLinecap="round"/>
        <path d="M65 56q5 6 10 0" stroke="white" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
      </g>
    </g>
  </svg>;
}

export function EmptyState({children, onSelect}: {children: ReactNode; onSelect: (q: string) => void}) {
  const [batch, setBatch] = useState(0);
  return <div className="welcome">
    <Assistant/>
    <h1>你好，我是<span>电商问数助手</span></h1>
    <p>用自然语言提问，快速了解销售、商品和会员数据</p>
    {children}
    <h2><Lightbulb/>试试这样问<button onClick={() => setBatch(1 - batch)}><RefreshCw/>换一批</button></h2>
    <div className="examples">
      {topics.map(({icon: Icon, title, questions}) =>
        <button key={title} onClick={() => onSelect(questions[batch])}>
          <i><Icon/></i><b>{title}</b><ArrowUpRight/>
          <span>{questions[batch]}</span>
        </button>)}
    </div>
  </div>;
}
