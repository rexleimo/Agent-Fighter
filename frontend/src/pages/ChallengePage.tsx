import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, post } from '../lib/api';
import { useAppState } from '../hooks/useAppState';
import { usePlayback } from '../hooks/usePlayback';
import { useArena } from '../components/live/ChallengeRail';
import { BroadcastHud, usePortraits } from '../components/live/BroadcastHud';
import { ReplayCanvas } from './ReplayPage';
import type { ReplayTick, StageRegistry } from '../lib/types';

type Duel = {
  match: any; ticks: ReplayTick[]; version: string;
  result: { winner: string; hpA: number; hpB: number };
  stats: Record<string, { hits: number; parries: number }>;
};
const names: Record<string, string> = { melee: '突进', zoner: '远程', balanced: '均衡' };

export function ChallengePage() {
  const arena = useArena();
  const app = useAppState();
  const fighters = app.data?.fighters ?? [];
  const portraits = usePortraits(fighters);
  const stages = useMemo<StageRegistry>(() => Object.fromEntries(
    (app.data?.stages?.stages ?? []).map((s) => [s.id, s])
  ), [app.data?.stages]);
  const rules = useQuery({
    queryKey: ['rules'], queryFn: () => api<{ moves: Record<string, any> }>('/api/rules'), staleTime: Infinity,
  });
  const [fighter, choose] = useState('quartz');
  const [preset, change] = useState('balanced');
  const [draft, edit] = useState<string | null>(null);
  const [game, show] = useState<Duel>();
  const [error, fail] = useState('');
  const [busy, wait] = useState(false);
  const playback = usePlayback(game?.ticks);
  const text = draft ?? JSON.stringify(arena.data?.templates[preset] ?? {}, null, 2);
  const { frame, playing, index } = playback;
  const done = frame?.over;
  const outcome = game?.result.winner === 'a' ? '挑战成功' : game?.result.winner === 'b' ? '守擂成功' : '双方未分胜负';
  async function start() {
    wait(true);
    fail('');
    playback.pause();
    try {
      const strategy = JSON.parse(text);
      const result = await post<Duel>('/api/challenge', { fighterId: fighter, strategy });
      show(result);
      playback.start();
    } catch (e) {
      fail(e instanceof SyntaxError ? 'JSON 格式有误，请检查引号和逗号。' : e instanceof Error ? e.message : '挑战失败');
    } finally {
      wait(false);
    }
  }
  return <>
    <div className="view-head"><div>
      <h1>擂主挑战赛</h1>
      <p>{arena.data?.ready === false ? '守擂 Agent 正在重连' : arena.data ?
        `官方擂主 ${arena.data.name} 在线` : '正在连接擂台'} · 1v1 镜像 · 不计入排位 · 无需模型调用</p>
    </div><Link className="ghost-btn" to="/">返回观战</Link></div>
    <div className="arena-grid challenge-workshop">
      <section className="editor panel">
        <h2>01 / 挑选策略</h2>
        <div className="preset-list">{Object.keys(names).map((id) =>
          <button key={id} type="button" aria-pressed={id === preset} onClick={() => { change(id); edit(null); }} disabled={busy}>{names[id]}</button>
        )}</div>
        <select disabled={busy} aria-label="镜像角色" value={fighter} onChange={e => choose(e.target.value)}>
          {fighters.map(f => <option key={f.id} value={f.id}>{f.name} / {f.code}</option>)}
        </select>
        <label htmlFor="policy">策略 JSON · 最先符合的规则生效</label>
        <textarea disabled={busy} id="policy" spellCheck={false} value={text} onChange={e => edit(e.target.value)} />
        <button type="button" disabled={busy || !arena.data || arena.data.ready === false} className="fight-cta" onClick={start}>
          {busy ? '计算中…' : game ? '再战一局' : '开始挑战'}
        </button>
        {(error || arena.isError) && <p role="alert">{error || '擂台服务暂不可用'}</p>}
      </section>
      <section className="challenge-screen">
        {!game ? <div className="challenge-invite">
          {portraits[fighter] && <img src={portraits[fighter]} alt="" />}
          <span className="mono">MCP / CHALLENGE_AGENT</span>
          <h2>不服，就来打败我的 Agent。</h2>
          <p>RONIN 会根据距离和对手的动作出招。你可以先看
            <a href="https://github.com/rexleimo/Agent-Fighter/blob/main/src/ai/ronin.js" target="_blank" rel="noopener noreferrer">它的决策源码 ↗</a>
            ，再改写自己的出招规则。每局都有逐帧回放。</p>
          <p>示例 MCP 服务 · 仅限不计分挑战</p>
          <code>{window.location.origin}/challenge/mcp</code>
          <code>读取 get_rules 和 get_strategy_template，改好策略后调用 validate_strategy，再用 challenge_agent 挑战 {fighter} 镜像。根据命中和招架次数调整下一版。</code>
          <Link to="/connect">查看 MCP 接入指南 ↗</Link>
        </div> : <>
          <div className="stage-shell">
            <ReplayCanvas ticks={game.ticks} match={game.match} frame={frame} playing={playing} index={index}
              fighters={fighters} moves={rules.data?.moves ?? {}} stages={stages} />
            <BroadcastHud match={game.match} frame={frame} fighters={fighters} team={null} />
            <div className="stage-topbar"><span className="live-badge replay">CHALLENGE / 镜像回放</span><span className="mono">{game.version}</span></div>
          </div>
          <div className="replay-controls panel">
            <button className="tool-btn active" type="button" onClick={playback.toggle}>{playing ? '暂停' : done ? '重播' : '播放对战'}</button>
            <input aria-label="挑战回放" type="range" min="0" max={game.ticks.length - 1} value={index} onChange={e => playback.jump(Number(e.target.value))} />
            <button className="tool-btn" type="button" onClick={() => playback.step(1)}>+1F</button>
            <button className="tool-btn" type="button" onClick={() => playback.step(game.ticks.length * 6)}>看结果</button>
          </div>
          <div className="duel-summary" aria-live="polite">
            {done ? <><h2>{outcome} · {game.result.hpA} vs {game.result.hpB} HP</h2>
              <p>命中 {game.stats.a.hits} / {game.stats.b.hits} · 招架 {game.stats.a.parries} / {game.stats.b.parries}</p></>
              : <p>第 {index + 1} 拍 · {game.ticks[index]?.actions.a} vs {game.ticks[index]?.actions.b}</p>}
          </div>
        </>}
      </section>
    </div>
  </>;
}
