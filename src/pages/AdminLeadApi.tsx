import { Link } from "react-router-dom";
import { Helmet } from "react-helmet";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Send, ShieldCheck, Webhook, ListChecks } from "lucide-react";

const SOURCES = ["Simulateur solaire", "Formulaire pied de page", "Popups", "Landings régionales", "Autres formulaires"];

export default function AdminLeadApi() {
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
          <div className="flex items-center gap-3"><h1 className="text-3xl font-bold">Envoi automatique des prospects</h1><Badge variant="secondary">En préparation</Badge></div>
          <p className="text-muted-foreground">API prospects : chaque nouveau lead est transmis à votre outil externe (n8n), avec sa source.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <Card><CardHeader><Webhook className="h-6 w-6 text-primary" /><CardTitle className="text-lg">Destination</CardTitle><CardDescription>Adresse de réception (webhook n8n) et clé fournisseur.</CardDescription></CardHeader><CardContent className="text-sm text-muted-foreground">Non configurée pour l'instant.</CardContent></Card>
          <Card><CardHeader><ShieldCheck className="h-6 w-6 text-primary" /><CardTitle className="text-lg">Sécurité</CardTitle><CardDescription>Envoi sortant uniquement : aucune porte d'entrée vers vos données clients.</CardDescription></CardHeader><CardContent className="text-sm text-muted-foreground">La clé reste stockée côté serveur, jamais dans le navigateur.</CardContent></Card>
          <Card><CardHeader><Send className="h-6 w-6 text-primary" /><CardTitle className="text-lg">Historique des envois</CardTitle><CardDescription>Statut de chaque lead : envoyé, en échec, renvoyé.</CardDescription></CardHeader><CardContent className="text-sm text-muted-foreground">Aucun envoi pour l'instant.</CardContent></Card>
        </div>
        <Card><CardHeader><ListChecks className="h-6 w-6 text-primary" /><CardTitle className="text-lg">Sources transmises</CardTitle></CardHeader><CardContent className="flex flex-wrap gap-2">{SOURCES.map(s => <Badge key={s} variant="outline">{s}</Badge>)}</CardContent></Card>
      </main>
      <Footer />
    </div>
  );
}
