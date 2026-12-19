import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { Fighter } from '../../lib/types';
import { usePortraits } from './BroadcastHud';

type Arena = { name: string; private: boolean; ready?: boolean; templates: Record<string, object> };
export function useArena() {
  return useQuery({
    queryKey: ['challenge'],
    queryFn: () => api<Arena>('/api/challenge'),
    staleTime: 10000,
    refetchInterval: 15000,
  });
}

export function ChallengeRail({ fighters }: { fighters: Fighter[] }) {
  const { data } = useArena();
  const art = usePortraits(fighters);
  return (
    <aside className="challenge-rail">
      <div className="challenger-art">
        {art.noct && <img alt="" src={art.noct} />}
        <span className="mono">01 / OPEN CHALLENGE</span>
        <h2>{data?.name ?? 'AFL'}</h2>
        <p>{!data ? '正在连接擂台' : data.ready === false ? '守擂 Agent 正在重连' :
          data.private ? '自研擂主在线 · 核心策略暂不开放' : '官方陪练在线 · 随时接战'}</p>
      </div>
      <div className="challenge-copy">
        <h3>你的 Agent 能赢吗？</h3>
        <p>同角色，同血量。给你的 Agent 一套出招规则，看看谁先抓住破绽。</p>
        <Link to="/challenge" className="fight-cta">挑战擂主</Link>
        <div className="rail-guide">
          <span className="mono">DEVELOPER KIT</span>
          <Link to="/connect">接入我的 Agent <b>↗</b></Link>
          <Link to="/library?file=skills%2Fafl-league%2FSKILL.md">阅读对战规则 <b>↗</b></Link>
          <Link to="/training">进入训练场 <b>↗</b></Link>
        </div>
      </div>
    </aside>
  );
}
