import { Link } from "react-router-dom";
import { Helmet } from "react-helmet";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { LeadDispatchPicker } from "@/components/admin/LeadDispatchPicker";
import { ArrowLeft, Send, ShieldCheck, Webhook, RotateCw } from "lucide-react";

type Row = { id: string; status: string; attempts: number; last_error: string | null; response_status: number | null; source_label: string | null; produit: string | null; sent_at: string | null; created_at: string; nom: string; email: string | null; phone: string | null; postal_code: string | null };
const LABEL: Record<string, string> = { sent: "Envoyé", failed: "En échec", pending: "En attente", sending: "En cours" };
const fmt = (d: string | null) => (d ? new Date(d).toLocaleString("fr-FR") : "—");

export default function AdminLeadApi() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["lead-dispatches"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_lead_dispatches" as never, { p_limit: 200 } as never);
      if (error) throw error;
      return data as unknown as { stats: Record<string, number> | null; rows: Row[] };
    },
  });
  const retry = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.rpc("retry_lead_dispatch" as never, { p_id: id } as never); if (error) throw error; },
    onSuccess: () => setTimeout(() => qc.invalidateQueries({ queryKey: ["lead-dispatches"] }), 3000),
  });
  const st = q.data?.stats ?? {};
  return (
    <div className="min-h-screen flex flex-col">
      <Helmet><title>Envoi automatique des prospects | Administration</title><meta name="robots" content="noindex" /></Helmet>
      <Header />
      <main className="flex-1 container mx-auto px-4 pt-24 pb-8 space-y-6">
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm"><Link to="/administration"><ArrowLeft className="h-4 w-4 mr-2" />Retour à l'administration</Link></Button>
          <Button asChild variant="outline" size="sm"><Link to="/admin/formulaires">Gestion des formulaires</Link></Button>
        </div>
        <div className="space-y-1">
          <div className="flex items-center gap-3"><h1 className="text-3xl font-bold">Envoi automatique des prospects</h1><Badge>Actif</Badge></div>
          <p className="text-muted-foreground">Chaque nouveau prospect (hors newsletter) est transmis à votre n8n dès son inscription, avec sa source et son produit.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <Card><CardHeader><Webhook className="h-6 w-6 text-primary" /><CardTitle className="text-lg">Destination</CardTitle><CardDescription>Webhook n8n FRH, source « SITEPRIME ».</CardDescription></CardHeader><CardContent className="text-sm text-muted-foreground break-all">n8n.digital-core.cloud/webhook/frh/vendors/lead</CardContent></Card>
          <Card><CardHeader><ShieldCheck className="h-6 w-6 text-primary" /><CardTitle className="text-lg">Sécurité</CardTitle><CardDescription>Envoi sortant uniquement, clé fournisseur chiffrée côté serveur.</CardDescription></CardHeader><CardContent className="text-sm text-muted-foreground">Aucune porte d'entrée vers vos données clients.</CardContent></Card>
          <Card><CardHeader><Send className="h-6 w-6 text-primary" /><CardTitle className="text-lg">Bilan</CardTitle><CardDescription>Échecs relancés automatiquement chaque heure (6 essais max).</CardDescription></CardHeader>
            <CardContent className="flex flex-wrap gap-2 text-sm">{["sent", "failed", "pending"].map(k => <Badge key={k} variant={k === "failed" ? "destructive" : "outline"}>{LABEL[k]} : {st[k] ?? 0}</Badge>)}</CardContent></Card>
        </div>
        <LeadDispatchPicker />
        <Card>
          <CardHeader><CardTitle className="text-lg">Historique des envois</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            {q.isLoading ? <p className="text-sm text-muted-foreground">Chargement…</p> : q.error ? <p className="text-sm text-destructive">Historique indisponible (accès super-admin requis).</p> : !q.data?.rows.length ? <p className="text-sm text-muted-foreground">Aucun envoi pour l'instant : les prochains prospects apparaîtront ici.</p> : (
              <table className="w-full text-sm">
                <thead><tr className="text-left text-muted-foreground border-b"><th className="py-2 pr-3">Date</th><th className="pr-3">Prospect</th><th className="pr-3">Source</th><th className="pr-3">Produit</th><th className="pr-3">Statut</th><th /></tr></thead>
                <tbody>{q.data.rows.map(r => (
                  <tr key={r.id} className="border-b align-top">
                    <td className="py-2 pr-3 whitespace-nowrap">{fmt(r.created_at)}</td>
                    <td className="pr-3">{r.nom || "—"}<div className="text-xs text-muted-foreground">{[r.email, r.phone, r.postal_code].filter(Boolean).join(" · ")}</div></td>
                    <td className="pr-3">{r.source_label ?? "—"}</td>
                    <td className="pr-3">{r.produit ?? "—"}</td>
                    <td className="pr-3"><Badge variant={r.status === "failed" ? "destructive" : r.status === "sent" ? "default" : "secondary"}>{LABEL[r.status] ?? r.status}</Badge>
                      {r.status === "sent" && <div className="text-xs text-muted-foreground">{fmt(r.sent_at)}</div>}
                      {r.last_error && <div className="text-xs text-destructive max-w-xs break-words">{r.response_status ? `Code ${r.response_status} : ` : ""}{r.last_error}</div>}</td>
                    <td>{r.status !== "sent" && r.status !== "sending" && <Button size="sm" variant="outline" disabled={retry.isPending} onClick={() => retry.mutate(r.id)}><RotateCw className="h-3 w-3 mr-1" />Renvoyer</Button>}</td>
                  </tr>))}</tbody>
              </table>)}
          </CardContent>
        </Card>
      </main>
      <Footer />
    </div>
  );
}
