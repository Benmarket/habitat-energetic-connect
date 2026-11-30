import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, AlertTriangle, Lightbulb } from 'lucide-react';
import { buildSolarFunnel, solarFunnelAdvice, type SolarFunnelRaw } from '@/lib/solar-funnel';

const PERIODS = [{ v: '7', l: '7 jours' }, { v: '30', l: '30 jours' }, { v: '90', l: '90 jours' }, { v: '365', l: '12 mois' }];

export default function SolarFunnelStats() {
  const [params, setParams] = useSearchParams();
  const days = params.get('periode') ?? '30';
  const { data, isLoading, error } = useQuery({
    queryKey: ['solar-funnel', days],
    queryFn: async () => {
      const end = new Date(); const start = new Date(end.getTime() - Number(days) * 86400000);
      const { data, error } = await supabase.rpc('get_solar_funnel_stats', { p_start: start.toISOString(), p_end: end.toISOString() });
      if (error) throw error;
      return data as unknown as SolarFunnelRaw & { saved: number; saved_with_lead: number };
    },
  });
  const rows = data ? buildSolarFunnel(data) : [];
  const advice = solarFunnelAdvice(rows);
  const conversion = rows.length ? rows.at(-1)!.pctOfOpened : 0;
  return <Card className="mb-8"><CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3"><CardTitle className="text-lg">Entonnoir de conversion</CardTitle>
    <div className="flex gap-1" role="group" aria-label="Période">{PERIODS.map(p => <button key={p.v} type="button" onClick={() => { const n = new URLSearchParams(params); n.set('periode', p.v); setParams(n, { replace: true }); }} className={`px-3 py-1 rounded-full text-sm border ${days === p.v ? 'bg-primary text-primary-foreground border-primary' : 'hover:bg-muted'}`}>{p.l}</button>)}</div></CardHeader>
    <CardContent>{isLoading ? <Loader2 className="animate-spin" /> : error ? <p role="alert" className="text-destructive">Impossible de charger les statistiques.</p> : <>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <Kpi label="Visites du simulateur" value={rows[0].count} />
        <Kpi label="Résultats affichés" value={rows[10].count} />
        <Kpi label="Contacts laissés" value={rows[11].count} />
        <Kpi label="Conversion globale" value={`${conversion} %`} />
      </div>
      <ol className="space-y-1.5">{rows.map(r => <li key={r.key} className="grid grid-cols-[9rem_1fr_6.5rem] sm:grid-cols-[12rem_1fr_8rem] items-center gap-2 text-sm">
        <span className="truncate">{r.label}</span>
        <div className="h-6 bg-muted rounded overflow-hidden"><div className={`h-full rounded ${r.key === 'contact' ? 'bg-green-600' : 'bg-primary'}`} style={{ width: `${Math.max(r.pctOfOpened, r.count ? 1 : 0)}%` }} /></div>
        <span className="text-right tabular-nums">{r.count} <span className={r.dropFromPrevious >= 30 ? 'text-destructive font-semibold' : 'text-muted-foreground'}>{r.dropFromPrevious ? `−${r.dropFromPrevious} %` : ''}</span></span>
      </li>)}</ol>
      <p className="text-xs text-muted-foreground mt-2">« −X % » = part des visiteurs perdus par rapport à la ligne précédente. Les visites antérieures à la dernière réorganisation des étapes peuvent être classées sous un ancien ordre.</p>
      <div className="mt-6 space-y-3"><h3 className="font-semibold flex items-center gap-2"><Lightbulb className="w-4 h-4" />Recommandations</h3>
        {advice.map(a => <div key={a.title} className={`p-3 rounded-lg border ${a.level === 'high' ? 'border-destructive/40 bg-destructive/5' : 'bg-muted/40'}`}><p className="font-medium flex items-center gap-2">{a.level === 'high' && <AlertTriangle className="w-4 h-4 text-destructive" />}{a.title}</p><p className="text-sm text-muted-foreground mt-1">{a.text}</p></div>)}
      </div></>}
    </CardContent></Card>;
}

function Kpi({ label, value }: { label: string; value: string | number }) {
  return <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="text-2xl font-bold tabular-nums">{value}</p></div>;
}
