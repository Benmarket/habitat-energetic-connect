import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Send, Eye, Pencil } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { buildLeadPayload, estimateRegion, phoneDisplay } from "../../../supabase/functions/_shared/lead-payload";

type Candidate = {
  id: string; first_name: string | null; last_name: string | null; email: string | null; phone: string | null; postal_code: string | null; city: string | null;
  needs: string[] | null; attribution: Record<string, unknown> | null; consent: Record<string, unknown> | null; created_at: string;
  sim: { reference?: string; device_type?: string | null; browser?: string | null; ip_address?: string | null; snapshot?: { inputs?: Record<string, unknown>; optimal?: Record<string, unknown> } } | null;
  address?: string | null; property_type?: string | null; is_owner?: boolean | null; lead_status?: string | null; notes?: string | null; updated_at?: string; dup_count?: number; countries?: string[] | null; form_name?: string | null;
  dispatch_status: string | null; last_error: string | null; response_status: number | null; sent_at: string | null;
};
const STATUS: Record<string, string> = { sent: "Envoyé", failed: "En échec", pending: "En attente", sending: "En cours" };
const FILTERS = [["all", "Tous"], ["form", "Formulaires"], ["sim", "Simulateur"], ["unsent", "Non envoyés"]] as const;
type Filter = typeof FILTERS[number][0];

const LABELS: Record<string, string> = {
  page_path: "Page d'inscription", current_url: "URL au moment de l'envoi", landing_url: "Page d'arrivée sur le site", referrer_source: "Provenance", referrer_url: "Site précédent",
  utm_source: "utm_source", utm_medium: "utm_medium", utm_campaign: "utm_campaign", utm_content: "utm_content", utm_term: "utm_term", gclid: "gclid", gbraid: "gbraid", wbraid: "wbraid", fbclid: "fbclid",
  popup_name: "Popup", popup_id: "Popup (id)", region_context: "Région du site", visitor_id: "Identifiant visiteur", copied_from: "Copie de la fiche",
  form_rgpd: "Case consentement cochée", terms_accepted: "Conditions acceptées", cookies: "Cookies", cookies_at: "Cookies (date)", timestamp: "Consentement (date)", version: "Version consentement", purpose: "Objet du consentement",
};
const val = (v: unknown) => v === null || v === undefined || v === "" ? null : typeof v === "boolean" ? (v ? "Oui" : "Non") : typeof v === "object" ? JSON.stringify(v) : String(v);

const guessOf = (r: Candidate) => estimateRegion({ postal_code: r.postal_code, phone: r.phone, region_context: r.attribution?.region_context, countries: r.countries });
function RegionLine({ r }: { r: Candidate }) {
  const g = guessOf(r);
  const cpOk = /^\d{5}$/.test(r.postal_code ?? "") && !/^0{2}/.test(r.postal_code ?? "");
  if (!g) return <span className="text-xs text-destructive">Région inconnue</span>;
  return <span className={`text-xs ${cpOk ? "text-muted-foreground" : "text-amber-600"}`}>{g.region}{cpOk ? "" : ` (CP non valable, d'après ${g.via})`}</span>;
}

export function DupBadge({ n }: { n?: number }) {
  if (!n || n < 2) return null;
  return <Badge variant="destructive" className="ml-1" title={`Ce prospect (même email ou téléphone) existe ${n} fois en base`}>x{n}</Badge>;
}

function LeadFullInfo({ r }: { r: Candidate }) {
  const groups: [string, [string, unknown][]][] = [
    ["Fiche", [["Prénom", r.first_name], ["Nom", r.last_name], ["Email", r.email], ["Téléphone", phoneDisplay(r.phone)], ["Adresse", r.address], ["Code postal", r.postal_code], ["Ville", r.city],
      ["Logement", r.property_type], ["Propriétaire", r.is_owner], ["Projets", r.needs?.join(", ")], ["Statut", r.lead_status], ["Notes", r.notes],
      ["Reçu le", new Date(r.created_at).toLocaleString("fr-FR")], ["Fois en base (email ou tél.)", r.dup_count], ["Région estimée", (() => { const g = guessOf(r); return g ? `${g.region} (d'après ${g.via})` : "Inconnue"; })()], ["Connexions depuis", r.countries?.join(", ")]]],
    ["Origine et campagne", Object.entries(r.attribution ?? {}).map(([k, v]) => [LABELS[k] ?? k, v])],
    ["Consentement", Object.entries(r.consent ?? {}).map(([k, v]) => [LABELS[k] ?? k, v])],
    ["Simulation", r.sim ? [["Référence", r.sim.reference], ["Appareil", r.sim.device_type], ["Navigateur", r.sim.browser], ["Adresse IP", r.sim.ip_address],
      ...Object.entries(r.sim.snapshot?.inputs ?? {}).map(([k, v]) => [k, v] as [string, unknown])] : []],
  ];
  return (
    <div className="space-y-3 rounded-md border bg-muted/30 p-3 max-h-72 overflow-y-auto">
      {groups.map(([title, items]) => {
        const shown = items.filter(([, v]) => val(v) !== null);
        if (!shown.length) return null;
        return <div key={title}><p className="text-xs font-semibold uppercase text-muted-foreground mb-1">{title}</p>
          <dl className="grid grid-cols-[auto,1fr] gap-x-3 gap-y-0.5 text-xs">{shown.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd className="break-all">{val(v)}</dd></div>)}</dl></div>;
      })}
    </div>
  );
}

type FormSub = { form_name: string; form_identifier: string; submitted_at: string; data: Record<string, unknown>; status: string } | null;
function FormSubmissionDialog({ lead, onClose }: { lead: Candidate | null; onClose: () => void }) {
  const q = useQuery({
    queryKey: ["lead-form-submission", lead?.id],
    enabled: !!lead,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_lead_form_submission" as never, { p_lead_id: lead!.id } as never);
      if (error) throw error;
      return data as unknown as FormSub;
    },
  });
  return (
    <Dialog open={!!lead} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        {lead && <>
          <DialogHeader>
            <DialogTitle>{lead.sim ? "Simulation solaire" : "Formulaire de contact"}{q.data ? ` · ${q.data.form_name}` : ""}</DialogTitle>
            <DialogDescription>Ce que le prospect a envoyé{q.data ? ` le ${new Date(q.data.submitted_at).toLocaleString("fr-FR")}` : ""}.</DialogDescription>
          </DialogHeader>
          {q.isLoading ? <p className="text-sm text-muted-foreground">Chargement…</p> : q.error ? <p className="text-sm text-destructive">Formulaire indisponible.</p> : q.data ? (
            <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-1 text-sm">
              {Object.entries(q.data.data).filter(([k, v]) => !k.startsWith("_") && val(v) !== null).map(([k, v]) => <div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd className="break-words">{/phone|tel/i.test(k) ? phoneDisplay(String(v)) : val(v)}</dd></div>)}
            </dl>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">Ce formulaire n'a pas été archivé à part : voici ce que le prospect a saisi, tel qu'enregistré.</p>
              <LeadFullInfo r={lead} />
            </>
          )}
        </>}
      </DialogContent>
    </Dialog>
  );
}

export function LeadDispatchPicker({ title = "Envoyer des prospects manuellement", description = "Choisissez un formulaire ou une simulation, ouvrez-le pour voir ce qui part vers n8n, puis envoyez-le seul ou en groupe." }: { title?: string; description?: string } = {}) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<Candidate | null>(null);
  const [edit, setEdit] = useState<Candidate | null>(null);
  const [formOf, setFormOf] = useState<Candidate | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const startEdit = (r: Candidate) => {
    setOpen(null); setEdit(r);
    setForm({ first_name: r.first_name ?? "", last_name: r.last_name ?? "", email: r.email ?? "", phone: phoneDisplay(r.phone) || "", postal_code: r.postal_code ?? "", city: r.city ?? "", needs: (r.needs ?? []).join(", ") });
  };
  const copy = useMutation({
    mutationFn: async () => {
      if (!edit) return;
      const changes = { ...form, needs: form.needs.split(",").map(x => x.trim()).filter(Boolean) };
      const { error } = await supabase.rpc("create_corrected_lead" as never, { p_source: edit.id, p_changes: changes } as never);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Nouvelle fiche créée", description: "La fiche d'origine est conservée telle quelle. Envoyez la copie quand vous voulez." });
      setEdit(null); qc.invalidateQueries({ queryKey: ["lead-dispatch-candidates"] });
    },
    onError: (e: Error) => toast({ title: "Création impossible", description: /email/i.test(e.message) ? "Email invalide." : /phone/i.test(e.message) ? "Téléphone invalide." : "Accès super-admin requis.", variant: "destructive" }),
  });

  const q = useQuery({
    queryKey: ["lead-dispatch-candidates"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_lead_dispatch_candidates" as never, { p_limit: 300 } as never);
      if (error) throw error;
      return (data ?? []) as unknown as Candidate[];
    },
  });
  const rows = useMemo(() => (q.data ?? []).filter(r =>
    filter === "all" ? true : filter === "sim" ? !!r.sim : filter === "form" ? !r.sim : r.dispatch_status !== "sent"), [q.data, filter]);

  const send = useMutation({
    mutationFn: async (ids: string[]) => {
      const { data, error } = await supabase.rpc("enqueue_lead_dispatches" as never, { p_ids: ids } as never);
      if (error) throw error;
      return data as unknown as number;
    },
    onSuccess: n => {
      toast({ title: `${n} prospect(s) en cours d'envoi`, description: "Le statut se met à jour dans quelques secondes." });
      setSelected(new Set()); setOpen(null);
      const refresh = () => { qc.invalidateQueries({ queryKey: ["lead-dispatch-candidates"] }); qc.invalidateQueries({ queryKey: ["lead-dispatches"] }); };
      setTimeout(refresh, 4000); setTimeout(refresh, 12000);
    },
    onError: () => toast({ title: "Envoi impossible", description: "Accès super-admin requis ou trop de prospects sélectionnés (200 max).", variant: "destructive" }),
  });

  const toggle = (id: string) => setSelected(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const allChecked = rows.length > 0 && rows.every(r => selected.has(r.id));
  const preview = open ? buildLeadPayload(open, open.sim, "•••• (clé chiffrée)", open.countries ?? [], open.form_name) : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{title}{q.data ? ` (${q.data.length})` : ""}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {FILTERS.map(([k, l]) => <Button key={k} size="sm" variant={filter === k ? "default" : "outline"} onClick={() => setFilter(k)}>{l}</Button>)}
          <Button size="sm" className="ml-auto" disabled={!selected.size || send.isPending} onClick={() => send.mutate([...selected])}>
            <Send className="h-4 w-4 mr-2" />Envoyer la sélection ({selected.size})
          </Button>
        </div>
        <div className="overflow-x-auto max-h-[480px] overflow-y-auto border rounded-md">
          {q.isLoading ? <p className="p-3 text-sm text-muted-foreground">Chargement…</p> : q.error ? <p className="p-3 text-sm text-destructive">Liste indisponible (accès super-admin requis).</p> : !rows.length ? <p className="p-3 text-sm text-muted-foreground">Aucun prospect dans ce filtre.</p> : (
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-background"><tr className="text-left text-muted-foreground border-b">
                <th className="p-2"><Checkbox aria-label="Tout sélectionner" checked={allChecked} onCheckedChange={() => setSelected(allChecked ? new Set() : new Set(rows.map(r => r.id)))} /></th>
                <th className="p-2">Date</th><th className="p-2">Prospect</th><th className="p-2">Type</th><th className="p-2">Statut n8n</th><th className="p-2" />
              </tr></thead>
              <tbody>{rows.map(r => (
                <tr key={r.id} className="border-b">
                  <td className="p-2"><Checkbox aria-label={`Sélectionner ${r.email ?? r.phone}`} checked={selected.has(r.id)} onCheckedChange={() => toggle(r.id)} /></td>
                  <td className="p-2 whitespace-nowrap">{new Date(r.created_at).toLocaleDateString("fr-FR")}</td>
                  <td className="p-2">{[r.first_name, r.last_name].filter(Boolean).join(" ") || "—"}<DupBadge n={r.dup_count} /><div className="text-xs text-muted-foreground">{[r.email, phoneDisplay(r.phone), r.postal_code].filter(Boolean).join(" · ")}</div><RegionLine r={r} /></td>
                  <td className="p-2"><button type="button" title="Voir le formulaire envoyé" onClick={() => setFormOf(r)}><Badge variant="outline" className="cursor-pointer hover:bg-muted">{r.sim ? "Simulateur" : "Formulaire"}</Badge></button>{r.attribution?.copied_from ? <Badge variant="secondary" className="ml-1">Copie corrigée</Badge> : null}</td>
                  <td className="p-2">{r.dispatch_status ? <Badge variant={r.dispatch_status === "failed" ? "destructive" : r.dispatch_status === "sent" ? "default" : "secondary"}>{STATUS[r.dispatch_status] ?? r.dispatch_status}</Badge> : <span className="text-xs text-muted-foreground">Jamais envoyé</span>}</td>
                  <td className="p-2 whitespace-nowrap"><Button size="sm" variant="ghost" onClick={() => setOpen(r)}><Eye className="h-4 w-4 mr-1" />Ouvrir</Button><Button size="icon" variant="ghost" aria-label="Corriger le prospect" title="Corriger (crée une nouvelle fiche)" onClick={() => startEdit(r)}><Pencil className="h-4 w-4" /></Button></td>
                </tr>))}</tbody>
            </table>)}
        </div>
      </CardContent>

      <Dialog open={!!open} onOpenChange={o => !o && setOpen(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          {open && preview && <>
            <DialogHeader>
              <DialogTitle>{[open.first_name, open.last_name].filter(Boolean).join(" ") || open.email || "Prospect"}<DupBadge n={open.dup_count} /></DialogTitle>
              <DialogDescription>{preview.source} · {preview.produit} · reçu le {new Date(open.created_at).toLocaleString("fr-FR")}</DialogDescription>
            </DialogHeader>
            {open.last_error && <p className="text-sm text-destructive">Dernier refus n8n{open.response_status ? ` (code ${open.response_status})` : ""} : {open.last_error}</p>}
            {open.dispatch_status === "sent" && open.sent_at && <p className="text-sm text-muted-foreground">Déjà envoyé le {new Date(open.sent_at).toLocaleString("fr-FR")}.</p>}
            <details><summary className="text-sm font-medium cursor-pointer">Toutes les informations du prospect</summary><div className="mt-2"><LeadFullInfo r={open} /></div></details>
            <div>
              <p className="text-sm font-medium mb-2">Données envoyées à n8n</p>
              <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-1 text-sm">
                {Object.entries(preview.payload).map(([k, v]) => <div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd className="break-words">{v}</dd></div>)}
              </dl>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(null)}>Fermer</Button>
              <Button variant="outline" onClick={() => startEdit(open)}><Pencil className="h-4 w-4 mr-2" />Corriger</Button>
              <Button disabled={send.isPending || open.dispatch_status === "sending"} onClick={() => send.mutate([open.id])}><Send className="h-4 w-4 mr-2" />{open.dispatch_status === "sent" ? "Renvoyer" : "Envoyer"}</Button>
            </DialogFooter>
          </>}
        </DialogContent>
      </Dialog>

      <FormSubmissionDialog lead={formOf} onClose={() => setFormOf(null)} />

      <Dialog open={!!edit} onOpenChange={o => !o && setEdit(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Corriger le prospect{edit && <DupBadge n={edit.dup_count} />}</DialogTitle>
            <DialogDescription>La fiche d'origine ne sera jamais modifiée : une nouvelle fiche est créée avec ses informations et vos corrections (source et consentement conservés).</DialogDescription>
          </DialogHeader>
          {edit && <><p className="text-sm font-medium">Toutes les informations de la fiche d'origine</p><LeadFullInfo r={edit} /></>}
          <p className="text-sm font-medium">Vos corrections</p>
          {edit && <p className="text-xs text-muted-foreground">Région estimée : <RegionLine r={edit} />. Mettez un vrai code postal si vous le connaissez, il fera foi.</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            {([["first_name","Prénom"],["last_name","Nom"],["email","Email"],["phone","Téléphone"],["postal_code","Code postal"],["city","Ville"],["needs","Projets (séparés par des virgules)"]] as const).map(([k, l]) => (
              <div key={k} className={k === "needs" || k === "email" ? "sm:col-span-2 space-y-1" : "space-y-1"}>
                <Label htmlFor={`edit-${k}`}>{l}</Label>
                <Input id={`edit-${k}`} value={form[k] ?? ""} onChange={e => setForm(f => ({ ...f, [k]: e.target.value }))} />
              </div>))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEdit(null)}>Annuler</Button>
            <Button disabled={copy.isPending} onClick={() => copy.mutate()}>Créer la fiche corrigée</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
