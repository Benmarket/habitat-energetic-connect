import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Plus, Edit, Trash2, Download, ExternalLink, Eye, Loader2, ChevronLeft, ChevronRight, ArrowUpDown, ArrowUp, ArrowDown, Search, Filter, FileText, TrendingUp, Clock, CheckCircle2, AlertCircle, Layers, Send } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useNavigate } from "react-router-dom";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import AllLeadsPanel from "@/components/admin/AllLeadsPanel";

type FormConfig = {
  id: string;
  name: string;
  form_identifier: string;
  description: string | null;
  webhook_url: string | null;
  webhook_enabled: boolean;
  send_confirmation_email: boolean;
  include_signup_link: boolean;
  fields_schema: any;
  created_at: string;
  updated_at: string;
};

type FormSubmission = {
  id: string;
  form_id: string;
  data: any;
  submitted_at: string;
  ip_address: string | null;
  user_agent: string | null;
  is_read: boolean;
  status: "new" | "in_progress" | "processed" | "converted";
};

export default function AdminForms() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [selectedForm, setSelectedForm] = useState<FormConfig | null>(null);
  const [isSubmissionsOpen, setIsSubmissionsOpen] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    form_identifier: "",
    description: "",
    webhook_url: "",
    webhook_enabled: false,
    send_confirmation_email: true,
    include_signup_link: true,
  });
  const [currentPage, setCurrentPage] = useState(1);
  const formsPerPage = 10;
  const [submissionsPage, setSubmissionsPage] = useState(1);
  const submissionsPerPage = 50;
  const [sortColumn, setSortColumn] = useState<string>("submitted_at");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedSubmissions, setSelectedSubmissions] = useState<Set<string>>(new Set());
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Fetch forms with pagination
  const { data: formsData, isLoading: loadingForms } = useQuery({
    queryKey: ["form-configurations", currentPage],
    queryFn: async () => {
      const from = (currentPage - 1) * formsPerPage;
      const to = from + formsPerPage - 1;

      const { data, error, count } = await supabase
        .from("form_configurations")
        .select("*", { count: "exact" })
        .order("created_at", { ascending: false })
        .range(from, to);
      
      if (error) throw error;
      return { forms: data as FormConfig[], totalCount: count || 0 };
    },
  });

  const forms = formsData?.forms || [];
  const totalPages = Math.ceil((formsData?.totalCount || 0) / formsPerPage);

  // Fetch submissions stats for all forms (total, unread, processed)
  const { data: formStats } = useQuery({
    queryKey: ["form-submissions-stats"],
    queryFn: async () => {
      const { data, error } = await supabase
        .rpc("get_admin_form_submission_stats");
      
      if (error) throw error;
      
      return data as Record<string, { total: number; unread: number; processed: number }>;
    },
    refetchInterval: 5000, // Refresh every 5 seconds
  });

  // For backwards compatibility
  const unreadCounts = formStats ? Object.fromEntries(
    Object.entries(formStats).map(([formId, stats]) => [formId, stats.unread])
  ) : {};

  // Fetch popups linked to forms
  const { data: formPopups } = useQuery({
    queryKey: ["form-popups"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("popups")
        .select("id, name, target_page, form_id, is_active");
      
      if (error) throw error;
      
      // Group popups by form_id
      const popupsByForm: Record<string, Array<{ id: string; name: string; target_page: string; is_active: boolean }>> = {};
      data.forEach((popup: any) => {
        if (popup.form_id) {
          if (!popupsByForm[popup.form_id]) {
            popupsByForm[popup.form_id] = [];
          }
          popupsByForm[popup.form_id].push({
            id: popup.id,
            name: popup.name,
            target_page: popup.target_page,
            is_active: popup.is_active,
          });
        }
      });
      
      return popupsByForm;
    },
  });

  // Fetch submissions for selected form
  const { data: submissions, isLoading: loadingSubmissions } = useQuery({
    queryKey: ["form-submissions", selectedForm?.id, selectedForm?.form_identifier],
    queryFn: async () => {
      if (!selectedForm) return [];
      
      // Special handling for newsletter form - fetch from newsletter_subscribers
      if (selectedForm.form_identifier === "newsletter") {
        const { data, error } = await supabase
          .from("newsletter_subscribers")
          .select("*")
          .order("subscribed_at", { ascending: false });
        if (error) throw error;
        
        // Transform newsletter_subscribers to match FormSubmission structure
        return (data || []).map((sub: any) => ({
          id: sub.id,
          form_id: selectedForm.id,
          data: { email: sub.email, source: sub.source, status: sub.status },
          submitted_at: sub.subscribed_at || sub.created_at,
          ip_address: null,
          user_agent: null,
          is_read: true,
          status: sub.status === "active" ? "processed" : "new",
        })) as FormSubmission[];
      }
      
      // Regular form submissions
      const { data, error } = await supabase
        .rpc("get_admin_form_submissions", { p_form_id: selectedForm.id });
      if (error) throw error;
      return data as FormSubmission[];
    },
    enabled: !!selectedForm,
  });

  // Create form mutation
  const createFormMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const { error } = await supabase.from("form_configurations").insert([data]);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["form-configurations"] });
      toast({ title: "Formulaire créé avec succès" });
      setIsCreateOpen(false);
      resetForm();
    },
    onError: (error: any) => {
      toast({
        title: "Erreur",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Update form mutation
  const updateFormMutation = useMutation({
    mutationFn: async (data: typeof formData & { id: string }) => {
      const { id, ...updateData } = data;
      const { error } = await supabase
        .from("form_configurations")
        .update(updateData)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["form-configurations"] });
      toast({ title: "Formulaire mis à jour avec succès" });
      setIsEditOpen(false);
      setSelectedForm(null);
      resetForm();
    },
    onError: (error: any) => {
      toast({
        title: "Erreur",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Delete form mutation
  const deleteFormMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("form_configurations").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["form-configurations"] });
      toast({ title: "Formulaire supprimé avec succès" });
    },
    onError: (error: any) => {
      toast({
        title: "Erreur",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Delete submission mutation
  const deleteSubmissionMutation = useMutation({
    mutationFn: async (id: string) => {
      // Check if this is a newsletter form
      if (selectedForm?.form_identifier === "newsletter") {
        const { error } = await supabase.from("newsletter_subscribers").delete().eq("id", id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("form_submissions").delete().eq("id", id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["form-submissions"] });
      queryClient.invalidateQueries({ queryKey: ["form-submissions-stats"] });
      toast({ title: "Soumission supprimée avec succès" });
    },
    onError: (error: any) => {
      toast({
        title: "Erreur",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Update submission status mutation
  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      // Check if this is a newsletter form
      if (selectedForm?.form_identifier === "newsletter") {
        const newsletterStatus = status === "processed" ? "active" : "inactive";
        const { error } = await supabase
          .from("newsletter_subscribers")
          .update({ status: newsletterStatus })
          .eq("id", id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("form_submissions")
          .update({ status })
          .eq("id", id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["form-submissions"] });
      queryClient.invalidateQueries({ queryKey: ["form-submissions-stats"] });
      toast({ title: "Statut mis à jour" });
    },
    onError: (error: any) => {
      toast({
        title: "Erreur",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const resetForm = () => {
    setFormData({
      name: "",
      form_identifier: "",
      description: "",
      webhook_url: "",
      webhook_enabled: false,
      send_confirmation_email: true,
      include_signup_link: true,
    });
  };

  const handleEdit = (form: FormConfig) => {
    setSelectedForm(form);
    setFormData({
      name: form.name,
      form_identifier: form.form_identifier,
      description: form.description || "",
      webhook_url: form.webhook_url || "",
      webhook_enabled: form.webhook_enabled,
      send_confirmation_email: form.send_confirmation_email ?? true,
      include_signup_link: form.include_signup_link ?? true,
    });
    setIsEditOpen(true);
  };

  const handleViewSubmissions = async (form: FormConfig) => {
    setSelectedForm(form);
    setIsSubmissionsOpen(true);
    setSubmissionsPage(1); // Reset to first page
    setSortColumn("submitted_at"); // Reset sort
    setSortDirection("desc");
    setSearchTerm(""); // Reset search
    setSelectedSubmissions(new Set()); // Reset selection
    setStatusFilter("all"); // Reset status filter
    
    // Marquer toutes les soumissions de ce formulaire comme lues
    const { error } = await supabase
      .from("form_submissions")
      .update({ is_read: true })
      .eq("form_id", form.id)
      .eq("is_read", false);
    
    if (error) {
      console.error("Erreur lors du marquage des soumissions comme lues:", error);
    } else {
      // Rafraîchir les compteurs
      queryClient.invalidateQueries({ queryKey: ["form-submissions-stats"] });
    }
  };

  const handleSort = (column: string) => {
    if (sortColumn === column) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortColumn(column);
      setSortDirection("asc");
    }
  };

  const toggleSubmissionSelection = (submissionId: string) => {
    const newSelected = new Set(selectedSubmissions);
    if (newSelected.has(submissionId)) {
      newSelected.delete(submissionId);
    } else {
      newSelected.add(submissionId);
    }
    setSelectedSubmissions(newSelected);
  };

  const toggleSelectAll = () => {
    if (selectedSubmissions.size === paginatedSubmissions.length) {
      setSelectedSubmissions(new Set());
    } else {
      const allIds = new Set(paginatedSubmissions.map(sub => sub.id));
      setSelectedSubmissions(allIds);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedSubmissions.size === 0) return;
    
    if (!window.confirm(`Êtes-vous sûr de vouloir supprimer ${selectedSubmissions.size} soumission(s) ?`)) {
      return;
    }

    try {
      const tableName = selectedForm?.form_identifier === "newsletter" 
        ? "newsletter_subscribers" 
        : "form_submissions";
      
      const deletePromises = Array.from(selectedSubmissions).map(id =>
        supabase.from(tableName).delete().eq("id", id)
      );
      
      await Promise.all(deletePromises);
      
      queryClient.invalidateQueries({ queryKey: ["form-submissions"] });
      queryClient.invalidateQueries({ queryKey: ["form-submissions-stats"] });
      setSelectedSubmissions(new Set());
      
      toast({
        title: "Succès",
        description: `${selectedSubmissions.size} soumission(s) supprimée(s)`,
      });
    } catch (error) {
      toast({
        title: "Erreur",
        description: "Erreur lors de la suppression",
        variant: "destructive",
      });
    }
  };

  const handleBulkExport = () => {
    if (selectedSubmissions.size === 0) return;

    const selectedData = sortedSubmissions.filter(sub => selectedSubmissions.has(sub.id));
    
    if (selectedData.length === 0) {
      toast({
        title: "Aucune donnée",
        description: "Aucune soumission sélectionnée à exporter",
        variant: "destructive",
      });
      return;
    }

    // Get all unique field names
    const allFields = new Set<string>();
    selectedData.forEach((sub) => {
      Object.keys(sub.data).forEach((key) => allFields.add(key));
    });

    // Create CSV header
    const headers = ["Date de soumission", "ID", ...Array.from(allFields)];
    const csvContent = [
      headers.join(","),
      ...selectedData.map((sub) => {
        const row = [
          new Date(sub.submitted_at).toLocaleString("fr-FR"),
          sub.id,
          ...Array.from(allFields).map((field) => {
            const value = sub.data[field] || "";
            return typeof value === "string" && (value.includes(",") || value.includes('"'))
              ? `"${value.replace(/"/g, '""')}"`
              : value;
          }),
        ];
        return row.join(",");
      }),
    ].join("\n");

    // Download CSV
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute(
      "download",
      `${selectedForm?.form_identifier}_selection_${new Date().toISOString().split("T")[0]}.csv`
    );
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    toast({ 
      title: "Export réussi", 
      description: `${selectedData.length} soumission(s) exportée(s) en CSV` 
    });
  };

  // Get status badge variant and label
  const getStatusBadge = (status: string) => {
    switch (status) {
      case "new":
        return { variant: "default" as const, label: "Nouveau", color: "bg-blue-500" };
      case "in_progress":
        return { variant: "secondary" as const, label: "En cours", color: "bg-orange-500" };
      case "processed":
        return { variant: "outline" as const, label: "Traité", color: "bg-green-500" };
      case "converted":
        return { variant: "outline" as const, label: "Converti", color: "bg-violet-500" };
      default:
        return { variant: "default" as const, label: status, color: "bg-gray-500" };
    }
  };

  // Filter submissions based on search term and status
  const filteredSubmissions = submissions ? submissions.filter((submission) => {
    // Search filter
    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase();
      const dataString = JSON.stringify(submission.data).toLowerCase();
      if (!dataString.includes(searchLower)) return false;
    }
    
    // Status filter
    if (statusFilter !== "all" && submission.status !== statusFilter) {
      return false;
    }
    
    return true;
  }) : [];

  const sortedSubmissions = filteredSubmissions.length > 0 ? [...filteredSubmissions].sort((a, b) => {
    let aValue = sortColumn === "submitted_at" ? a.submitted_at : a.data[sortColumn];
    let bValue = sortColumn === "submitted_at" ? b.submitted_at : b.data[sortColumn];
    
    if (sortColumn === "submitted_at") {
      aValue = new Date(aValue).getTime();
      bValue = new Date(bValue).getTime();
    }
    
    if (sortDirection === "asc") {
      return aValue > bValue ? 1 : -1;
    } else {
      return aValue < bValue ? 1 : -1;
    }
  }) : [];

  const paginatedSubmissions = sortedSubmissions.slice(
    (submissionsPage - 1) * submissionsPerPage,
    submissionsPage * submissionsPerPage
  );
  
  const totalSubmissionsPages = Math.ceil(sortedSubmissions.length / submissionsPerPage);

  // Get all field names from submissions
  // Get field label from schema or default labels
  const getFieldLabel = (fieldName: string): string => {
    // Default labels for common fields
    const defaultLabels: Record<string, string> = {
      firstName: "Prénom",
      lastName: "Nom",
      fullName: "Nom complet",
      email: "Email",
      phone: "Téléphone",
      postalCode: "Code postal",
      propertyType: "Type de bien",
      isOwner: "Propriétaire",
      heatingSystem: "Chauffage",
      installationType: "Installation",
      address: "Adresse",
      city: "Ville",
      message: "Message",
      subject: "Sujet",
      company: "Entreprise",
      region: "Région",
      latitude: "Latitude",
      longitude: "Longitude",
      consommationAnnuelle: "Conso. annuelle (kWh)",
      factureAnnuelle: "Facture annuelle (€)",
      tarifKwh: "Tarif kWh",
      compteur: "Compteur",
      monoTri: "Mono/Triphasé",
      typeChauffage: "Type chauffage",
      typeChauffageEau: "Chauffage eau",
      surfaceHabitat: "Surface habitat",
      equipments: "Équipements",
      orientationToiture: "Orientation toiture",
      typeToiture: "Type toiture",
      surfaceToiture: "Surface toiture",
      puissanceChoisie: "Puissance (kWc)",
      surplusChoice: "Gestion surplus",
      simulationCode: "Code simulation",
      factureMensuelle: "Facture actuelle (€/mois)",
      gainsAnnuels: "Gains (€/an)",
      contactStatus: "Coordonnées",
      deviceType: "Appareil",
      browser: "Navigateur",
      acceptCgu: "CGU acceptées",
      source: "Source",
      status: "Statut",
    };
    
    if (!selectedForm?.fields_schema) {
      return defaultLabels[fieldName] || fieldName;
    }
    // Handle both formats: array directly or { fields: [...] }
    const raw = selectedForm.fields_schema as any;
    const schema: Array<{ name: string; label: string }> = Array.isArray(raw) ? raw : (Array.isArray(raw?.fields) ? raw.fields : []);
    const field = schema.find((f) => f.name === fieldName);
    return field?.label || defaultLabels[fieldName] || fieldName;
  };

  // Format field value for display
  const formatFieldValue = (fieldName: string, value: any): string => {
    if (value === null || value === undefined) return "-";
    
    // Mapping for common values
    const valueLabels: Record<string, Record<string, string>> = {
      propertyType: { maison: "Maison", appartement: "Appartement" },
      isOwner: { oui: "Oui", non: "Non" },
      heatingSystem: { gaz: "Gaz", fuel: "Fuel", electrique: "Électrique", autres: "Autres" },
      installationType: { 
        "panneaux-photovoltaiques": "Panneaux photovoltaïques", 
        chauffage: "Chauffage", 
        isolation: "Isolation", 
        renovation: "Rénovation globale",
        "ne-sait-pas": "Ne sait pas"
      },
    };
    
    if (valueLabels[fieldName] && valueLabels[fieldName][value]) {
      return valueLabels[fieldName][value];
    }
    
    if (typeof value === "boolean") return value ? "Oui" : "Non";
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
  };

  const getFieldNames = (): string[] => {
    if (!submissions || submissions.length === 0) return [];
    const fields = new Set<string>();
    submissions.forEach((sub) => {
      Object.keys(sub.data).forEach((key) => {
        if (key !== '_attribution' && key !== 'deviceType' && key !== 'browser') fields.add(key);
      });
    });
    return Array.from(fields);
  };

  const handleExportCSV = () => {
    if (!submissions || submissions.length === 0) {
      toast({
        title: "Aucune donnée",
        description: "Aucune soumission à exporter",
        variant: "destructive",
      });
      return;
    }

    // Get all unique field names
    const allFields = new Set<string>();
    submissions.forEach((sub) => {
      Object.keys(sub.data).forEach((key) => {
        if (key !== '_attribution') allFields.add(key);
      });
    });
    // Add attribution columns for CSV export
    allFields.add('source_article');
    allFields.add('source_cta');
    allFields.add('source_page');
    allFields.add('source_referrer');

    // Create CSV header
    const headers = ["Date de soumission", "ID", ...Array.from(allFields)];
    const csvContent = [
      headers.join(","),
      ...submissions.map((sub) => {
        const row = [
          new Date(sub.submitted_at).toLocaleString("fr-FR"),
          sub.id,
          ...Array.from(allFields).map((field) => {
            let value: any;
            if (field.startsWith('source_')) {
              const attrKey = field.replace('source_', 'ref_');
              value = sub.data?._attribution?.[attrKey] || "";
            } else {
              value = sub.data[field] || "";
            }
            return typeof value === "string" && (value.includes(",") || value.includes('"'))
              ? `"${value.replace(/"/g, '""')}"`
              : value;
          }),
        ];
        return row.join(",");
      }),
    ].join("\n");

    // Download CSV
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute(
      "download",
      `${selectedForm?.form_identifier}_${new Date().toISOString().split("T")[0]}.csv`
    );
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    toast({ title: "Export réussi", description: "Les données ont été exportées en CSV" });
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 container mx-auto px-4 pt-24 pb-8">
        <div className="mb-6">
          <Button variant="outline" size="sm" onClick={() => navigate("/administration")}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Retour à l'administration
          </Button>
        </div>
        
        <div className="mb-6 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-3xl font-bold">Gestion des Formulaires</h1>
            <p className="text-muted-foreground">
              Configurez vos formulaires, exportez les données et connectez-les à vos outils
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="outline" onClick={() => navigate("/admin/api-prospects")}>
            <Send className="h-4 w-4 mr-2" />
            Envoi automatique des prospects
          </Button>
          <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                Nouveau formulaire
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>Créer un nouveau formulaire</DialogTitle>
                <DialogDescription>
                  Configurez un nouveau formulaire pour collecter des données
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div>
                  <Label htmlFor="name">Nom du formulaire</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="Contact, Inscription, Demande de devis..."
                  />
                </div>
                <div>
                  <Label htmlFor="identifier">Identifiant unique</Label>
                  <Input
                    id="identifier"
                    value={formData.form_identifier}
                    onChange={(e) =>
                      setFormData({ ...formData, form_identifier: e.target.value })
                    }
                    placeholder="contact-form, signup-form..."
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    Utilisez cet identifiant dans votre code pour connecter le formulaire
                  </p>
                </div>
                <div>
                  <Label htmlFor="description">Description (optionnel)</Label>
                  <Textarea
                    id="description"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Décrivez l'usage de ce formulaire..."
                  />
                </div>
                <div>
                  <Label htmlFor="webhook">URL Webhook (optionnel)</Label>
                  <Input
                    id="webhook"
                    value={formData.webhook_url}
                    onChange={(e) => setFormData({ ...formData, webhook_url: e.target.value })}
                    placeholder="https://hooks.zapier.com/..."
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    Zapier, Make, Google Sheets, CRM... Recevez les données en temps réel
                  </p>
                </div>
                <div className="flex items-center space-x-2">
                  <Switch
                    id="webhook-enabled"
                    checked={formData.webhook_enabled}
                    onCheckedChange={(checked) =>
                      setFormData({ ...formData, webhook_enabled: checked })
                    }
                  />
                  <Label htmlFor="webhook-enabled">Activer le webhook</Label>
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => setIsCreateOpen(false)}>
                    Annuler
                  </Button>
                  <Button
                    onClick={() => createFormMutation.mutate(formData)}
                    disabled={
                      !formData.name || !formData.form_identifier || createFormMutation.isPending
                    }
                  >
                    {createFormMutation.isPending && (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    )}
                    Créer
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
          </div>
        </div>

        <AllLeadsPanel />

        {loadingForms ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : forms && forms.length > 0 ? (
          <div className="grid gap-6">
            {forms.map((form, index) => {
              const isLandingPageForm = form.form_identifier.startsWith('lp-');
              const isHomeForm = form.form_identifier.includes('accueil');
              const isRgpdForm = form.form_identifier === 'desinscription-registre';
              const currentFormStats = formStats?.[form.id] || { total: 0, unread: 0, processed: 0 };
              const unreadCount = currentFormStats.unread;
              
              // Styles selon le type de formulaire
              const getFormStyles = () => {
                if (isRgpdForm) {
                  return {
                    gradient: 'bg-gradient-to-r from-red-600 to-rose-600',
                    iconBg: 'bg-red-100',
                    iconColor: 'text-red-600'
                  };
                }
                if (isLandingPageForm) {
                  if (form.form_identifier.includes('solaire')) {
                    return {
                      gradient: 'bg-gradient-to-r from-orange-500 to-orange-600',
                      iconBg: 'bg-orange-100',
                      iconColor: 'text-orange-600'
                    };
                  }
                  if (form.form_identifier.includes('isolation')) {
                    return {
                      gradient: 'bg-gradient-to-r from-blue-500 to-blue-600',
                      iconBg: 'bg-blue-100',
                      iconColor: 'text-blue-600'
                    };
                  }
                  if (form.form_identifier.includes('pac')) {
                    return {
                      gradient: 'bg-gradient-to-r from-green-500 to-green-600',
                      iconBg: 'bg-green-100',
                      iconColor: 'text-green-600'
                    };
                  }
                  if (form.form_identifier.includes('reno')) {
                    return {
                      gradient: 'bg-gradient-to-r from-purple-500 to-purple-600',
                      iconBg: 'bg-purple-100',
                      iconColor: 'text-purple-600'
                    };
                  }
                }
                if (isHomeForm) {
                  return {
                    gradient: 'bg-gradient-to-r from-emerald-500 to-emerald-600',
                    iconBg: 'bg-emerald-100',
                    iconColor: 'text-emerald-600'
                  };
                }
                return {
                  gradient: 'bg-gradient-to-r from-slate-500 to-slate-600',
                  iconBg: 'bg-slate-100',
                  iconColor: 'text-slate-600'
                };
              };
              
              const styles = getFormStyles();
              
              return (
                <Card 
                  key={form.id} 
                  className="group hover:shadow-xl transition-all duration-300 overflow-hidden border-2 hover:border-primary/30 animate-fade-in"
                  style={{ animationDelay: `${index * 50}ms` }}
                >
                  <div className={`h-2 ${styles.gradient}`} />
                  
                  <CardHeader className="pb-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <div className={`w-12 h-12 rounded-xl ${styles.iconBg} flex items-center justify-center group-hover:scale-110 transition-transform`}>
                            <FileText className={`w-6 h-6 ${styles.iconColor}`} />
                          </div>
                          <div>
                            <CardTitle className="text-xl group-hover:text-primary transition-colors">
                              {form.name}
                            </CardTitle>
                            <CardDescription className="flex items-center gap-2 mt-1 flex-wrap">
                              <code className="text-xs bg-muted px-2 py-0.5 rounded">
                                {form.form_identifier}
                              </code>
                              {isRgpdForm && (
                                <Badge className="gap-1 bg-red-600 text-white border-red-700 animate-pulse">
                                  ⚠ PRIORITAIRE RGPD
                                </Badge>
                              )}
                              {form.webhook_enabled && (
                                <Badge variant="secondary" className="gap-1">
                                  <ExternalLink className="h-3 w-3" />
                                  Webhook
                                </Badge>
                              )}
                              {form.form_identifier.includes('multistep') && (
                                <Badge variant="outline" className="gap-1 bg-blue-50 text-blue-700 border-blue-200">
                                  Multi-étapes
                                </Badge>
                              )}
                              {form.form_identifier.includes('onestep') && (
                                <Badge variant="outline" className="gap-1 bg-green-50 text-green-700 border-green-200">
                                  Rapide
                                </Badge>
                              )}
                              {/* Popup count indicator */}
                              {formPopups?.[form.id] && formPopups[form.id].length > 0 && (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Badge variant="outline" className="gap-1 bg-pink-50 text-pink-700 border-pink-200 cursor-help">
                                      <Layers className="h-3 w-3" />
                                      {formPopups[form.id].length} pop-up{formPopups[form.id].length > 1 ? 's' : ''}
                                    </Badge>
                                  </TooltipTrigger>
                                  <TooltipContent side="top" className="max-w-xs">
                                    <p className="font-semibold mb-1">Utilisé dans :</p>
                                    <ul className="text-xs space-y-1">
                                      {formPopups[form.id].map((popup) => (
                                        <li key={popup.id} className="flex items-center gap-2">
                                          <span className={`w-2 h-2 rounded-full ${popup.is_active ? 'bg-green-500' : 'bg-gray-300'}`} />
                                          <span>{popup.name}</span>
                                          <span className="text-muted-foreground">({popup.target_page})</span>
                                        </li>
                                      ))}
                                    </ul>
                                  </TooltipContent>
                                </Tooltip>
                              )}
                            </CardDescription>
                          </div>
                        </div>
                        
                        {form.description && (
                          <p className="text-sm text-muted-foreground mt-3 pl-15">
                            {form.description}
                          </p>
                        )}
                      </div>
                      
                      <div className="flex flex-col gap-2">
                        <Button 
                          variant="outline" 
                          size="sm" 
                          onClick={() => handleViewSubmissions(form)}
                          className="relative gap-2 hover:bg-primary/10 hover:border-primary transition-colors min-w-[140px]"
                        >
                          <Eye className="h-4 w-4" />
                          Soumissions
                          {unreadCount > 0 && (
                            <Badge 
                              variant="destructive" 
                              className="h-5 min-w-5 rounded-full px-1.5 text-xs font-bold animate-pulse"
                            >
                              {unreadCount}
                            </Badge>
                          )}
                        </Button>
                        
                        <div className="flex gap-2">
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => handleEdit(form)}
                            className="hover:bg-blue-50 hover:text-blue-600 transition-colors"
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              if (
                                window.confirm(
                                  "Êtes-vous sûr de vouloir supprimer ce formulaire et toutes ses soumissions ?"
                                )
                              ) {
                                deleteFormMutation.mutate(form.id);
                              }
                            }}
                            className="hover:bg-red-50 hover:text-red-600 transition-colors"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </CardHeader>
                  
                  {/* Stats Section */}
                  <CardContent className="pt-0">
                    <div className="grid grid-cols-3 gap-3 pt-4 border-t">
                      <div className="flex items-center gap-2">
                        <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                          <TrendingUp className="w-5 h-5 text-blue-600" />
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Total</p>
                          <p className="text-lg font-bold">{currentFormStats.total}</p>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-2">
                        <div className="w-10 h-10 bg-orange-100 rounded-lg flex items-center justify-center">
                          <Clock className="w-5 h-5 text-orange-600" />
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">En attente</p>
                          <p className="text-lg font-bold">{unreadCount}</p>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-2">
                        <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
                          <CheckCircle2 className="w-5 h-5 text-green-600" />
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Traités</p>
                          <p className="text-lg font-bold">{currentFormStats.processed}</p>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
            
            {totalPages > 1 && (
              <div className="flex items-center justify-between mt-6 px-2">
                <div className="text-sm text-muted-foreground font-medium">
                  Page {currentPage} sur {totalPages} • {formsData?.totalCount} formulaire{(formsData?.totalCount || 0) > 1 ? 's' : ''} au total
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="gap-1"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Précédent
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="gap-1"
                  >
                    Suivant
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <Card className="border-2 border-dashed">
            <CardContent className="py-16 text-center">
              <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                <FileText className="w-10 h-10 text-primary" />
              </div>
              <h3 className="text-xl font-semibold mb-2">Aucun formulaire configuré</h3>
              <p className="text-muted-foreground mb-6 max-w-md mx-auto">
                Créez votre premier formulaire pour commencer à collecter des données de vos visiteurs
              </p>
              <Button onClick={() => setIsCreateOpen(true)} size="lg" className="gap-2">
                <Plus className="h-5 w-5" />
                Créer mon premier formulaire
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Edit Dialog */}
        <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Modifier le formulaire</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="edit-name">Nom du formulaire</Label>
                <Input
                  id="edit-name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="edit-identifier">Identifiant unique</Label>
                <Input
                  id="edit-identifier"
                  value={formData.form_identifier}
                  onChange={(e) => setFormData({ ...formData, form_identifier: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="edit-description">Description</Label>
                <Textarea
                  id="edit-description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="edit-webhook">URL Webhook</Label>
                <Input
                  id="edit-webhook"
                  value={formData.webhook_url}
                  onChange={(e) => setFormData({ ...formData, webhook_url: e.target.value })}
                />
              </div>
              <div className="flex items-center space-x-2">
                <Switch
                  id="edit-webhook-enabled"
                  checked={formData.webhook_enabled}
                  onCheckedChange={(checked) =>
                    setFormData({ ...formData, webhook_enabled: checked })
                  }
                />
                <Label htmlFor="edit-webhook-enabled">Activer le webhook</Label>
              </div>

              <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
                <div className="flex items-center space-x-2">
                  <Switch
                    id="edit-send-email"
                    checked={formData.send_confirmation_email}
                    onCheckedChange={(checked) =>
                      setFormData({
                        ...formData,
                        send_confirmation_email: checked,
                        include_signup_link: checked ? formData.include_signup_link : false,
                      })
                    }
                  />
                  <Label htmlFor="edit-send-email" className="font-medium">
                    📧 Envoyer un email de confirmation
                  </Label>
                </div>
                <p className="text-xs text-muted-foreground ml-10">
                  Email automatique de remerciement envoyé au lead avec récap de sa demande.
                </p>
                {formData.send_confirmation_email && (
                  <div className="flex items-start space-x-2 pt-2 border-t">
                    <Switch
                      id="edit-signup-link"
                      checked={formData.include_signup_link}
                      onCheckedChange={(checked) =>
                        setFormData({ ...formData, include_signup_link: checked })
                      }
                    />
                    <div>
                      <Label htmlFor="edit-signup-link" className="font-medium">
                        ✨ Inclure un lien d'inscription espace membre
                      </Label>
                      <p className="text-xs text-muted-foreground mt-1">
                        Lien magique unique (valable 7j) pour créer un compte en un clic.
                        Si le lead existe déjà, un lien de connexion est utilisé à la place.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setIsEditOpen(false)}>
                  Annuler
                </Button>
                <Button
                  onClick={() =>
                    selectedForm &&
                    updateFormMutation.mutate({ ...formData, id: selectedForm.id })
                  }
                  disabled={updateFormMutation.isPending}
                >
                  {updateFormMutation.isPending && (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  )}
                  Enregistrer
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Submissions Dialog */}
        <Dialog open={isSubmissionsOpen} onOpenChange={setIsSubmissionsOpen}>
          <DialogContent className="max-w-[95vw] max-h-[90vh] overflow-hidden flex flex-col">
            <DialogHeader className="flex-shrink-0">
              <div className="flex items-center justify-between">
                <DialogTitle>Soumissions - {selectedForm?.name}</DialogTitle>
                <div className="flex gap-2">
                  {selectedSubmissions.size > 0 && (
                    <>
                      <Button variant="outline" size="sm" onClick={handleBulkExport}>
                        <Download className="h-4 w-4 mr-2" />
                        Exporter ({selectedSubmissions.size})
                      </Button>
                      <Button variant="destructive" size="sm" onClick={handleBulkDelete}>
                        <Trash2 className="h-4 w-4 mr-2" />
                        Supprimer ({selectedSubmissions.size})
                      </Button>
                    </>
                  )}
                  <Button variant="outline" size="sm" onClick={handleExportCSV}>
                    <Download className="h-4 w-4 mr-2" />
                    Exporter tout
                  </Button>
                </div>
              </div>
              <DialogDescription className="text-left">
                {sortedSubmissions.length} soumission(s) {searchTerm && `trouvée(s) sur ${submissions?.length || 0}`}
                {selectedSubmissions.size > 0 && ` • ${selectedSubmissions.size} sélectionnée(s)`}
              </DialogDescription>
              
              {/* Search and filters */}
              <div className="flex gap-2 mt-4">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Rechercher par email, nom, téléphone..."
                    value={searchTerm}
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                      setSubmissionsPage(1);
                    }}
                    className="pl-9"
                  />
                </div>
                <Select value={statusFilter} onValueChange={(value) => {
                  setStatusFilter(value);
                  setSubmissionsPage(1);
                }}>
                  <SelectTrigger className="w-[180px]">
                    <Filter className="h-4 w-4 mr-2" />
                    <SelectValue placeholder="Tous les statuts" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tous les statuts</SelectItem>
                    <SelectItem value="new">Nouveau</SelectItem>
                    <SelectItem value="in_progress">En cours</SelectItem>
                    <SelectItem value="processed">Traité</SelectItem>
                    <SelectItem value="converted">Converti</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </DialogHeader>
            
            {loadingSubmissions ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : sortedSubmissions.length > 0 ? (
              <div className="flex-1 overflow-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[50px]">
                        <input
                          type="checkbox"
                          checked={selectedSubmissions.size === paginatedSubmissions.length && paginatedSubmissions.length > 0}
                          onChange={toggleSelectAll}
                          className="cursor-pointer h-4 w-4"
                        />
                      </TableHead>
                      <TableHead 
                        className="cursor-pointer hover:bg-muted/50 whitespace-nowrap"
                        onClick={() => handleSort("submitted_at")}
                      >
                        <div className="flex items-center gap-1">
                          Date
                          {sortColumn === "submitted_at" ? (
                            sortDirection === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
                          ) : (
                            <ArrowUpDown className="h-3 w-3 opacity-30" />
                          )}
                        </div>
                      </TableHead>
                      {getFieldNames().map((field) => (
                        <TableHead 
                          key={field}
                          className="cursor-pointer hover:bg-muted/50 whitespace-nowrap"
                          onClick={() => handleSort(field)}
                        >
                          <div className="flex items-center gap-1">
                            {getFieldLabel(field)}
                            {sortColumn === field ? (
                              sortDirection === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
                            ) : (
                              <ArrowUpDown className="h-3 w-3 opacity-30" />
                            )}
                          </div>
                        </TableHead>
                      ))}
                      <TableHead className="min-w-48">Informations de visite</TableHead>
                      <TableHead className="w-[150px]">Source trafic</TableHead>
                      <TableHead className="w-[150px]">Statut</TableHead>
                      <TableHead className="w-[50px]"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedSubmissions.map((submission) => (
                      <TableRow key={submission.id} className="hover:bg-muted/30">
                        <TableCell>
                          <input
                            type="checkbox"
                            checked={selectedSubmissions.has(submission.id)}
                            onChange={() => toggleSubmissionSelection(submission.id)}
                            className="cursor-pointer h-4 w-4"
                          />
                        </TableCell>
                        <TableCell className="font-mono text-xs whitespace-nowrap">
                          {new Date(submission.submitted_at).toLocaleString("fr-FR")}
                        </TableCell>
                        {getFieldNames().map((field) => (
                          <TableCell key={field} className="max-w-[200px] truncate">
                            {field === 'simulationCode' && submission.data[field] ? <Button variant="link" className="h-auto p-0 text-xs" title={String(submission.data[field])} onClick={() => { setIsSubmissionsOpen(false); navigate(`/admin/simulations-utilisateurs?reference=${encodeURIComponent(submission.data[field])}`); }}>{formatFieldValue(field, submission.data[field])}</Button> : formatFieldValue(field, submission.data[field])}
                          </TableCell>
                        ))}
                        <TableCell className="text-xs max-w-64">
                          <div className="space-y-1 break-words">
                            <p><span className="text-muted-foreground">IP : </span>{submission.ip_address || 'Non enregistrée'}</p>
                            <p><span className="text-muted-foreground">Appareil : </span>{submission.data?.deviceType || 'Non enregistré'}</p>
                            <p><span className="text-muted-foreground">Navigateur : </span>{submission.data?.browser || 'Non enregistré'}</p>
                          </div>
                        </TableCell>
                        <TableCell className="max-w-[200px]">
                          {submission.data?._attribution ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <div className="space-y-0.5">
                                  {submission.data._attribution.ref_article && (
                                    <Badge variant="outline" className="text-[10px] block w-fit">
                                      📄 {submission.data._attribution.ref_article}
                                    </Badge>
                                  )}
                                  {submission.data._attribution.ref_cta && (
                                    <Badge variant="secondary" className="text-[10px] block w-fit">
                                      🔗 {submission.data._attribution.ref_cta}
                                    </Badge>
                                  )}
                                  {!submission.data._attribution.ref_article && !submission.data._attribution.ref_cta && (
                                    <span className="text-xs text-muted-foreground">Direct</span>
                                  )}
                                </div>
                              </TooltipTrigger>
                              <TooltipContent side="left" className="max-w-xs">
                                <div className="text-xs space-y-1">
                                  <p><strong>Article:</strong> {submission.data._attribution.ref_article || 'N/A'}</p>
                                  <p><strong>CTA:</strong> {submission.data._attribution.ref_cta || 'N/A'}</p>
                                  <p><strong>Page:</strong> {submission.data._attribution.ref_page || 'N/A'}</p>
                                  <p><strong>Referrer:</strong> {submission.data._attribution.ref_referrer || 'N/A'}</p>
                                </div>
                              </TooltipContent>
                            </Tooltip>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Select 
                            value={submission.status} 
                            onValueChange={(value) => 
                              updateStatusMutation.mutate({ id: submission.id, status: value })
                            }
                          >
                            <SelectTrigger className="w-[140px] h-8">
                              <SelectValue>
                                <Badge className={getStatusBadge(submission.status).color}>
                                  {getStatusBadge(submission.status).label}
                                </Badge>
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="new">
                                <Badge className="bg-blue-500">Nouveau</Badge>
                              </SelectItem>
                              <SelectItem value="in_progress">
                                <Badge className="bg-orange-500">En cours</Badge>
                              </SelectItem>
                              <SelectItem value="processed">
                                <Badge className="bg-green-500">Traité</Badge>
                              </SelectItem>
                              <SelectItem value="converted">
                                <Badge className="bg-violet-500">Converti</Badge>
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              if (
                                window.confirm(
                                  "Êtes-vous sûr de vouloir supprimer cette soumission ?"
                                )
                              ) {
                                deleteSubmissionMutation.mutate(submission.id);
                              }
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                
                {totalSubmissionsPages > 1 && (
                  <div className="flex items-center justify-between px-2 py-4 border-t">
                    <div className="text-sm text-muted-foreground">
                      Page {submissionsPage} sur {totalSubmissionsPages}
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSubmissionsPage((p) => Math.max(1, p - 1))}
                        disabled={submissionsPage === 1}
                      >
                        <ChevronLeft className="h-4 w-4 mr-1" />
                        Précédent
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSubmissionsPage((p) => Math.min(totalSubmissionsPages, p + 1))}
                        disabled={submissionsPage === totalSubmissionsPages}
                      >
                        Suivant
                        <ChevronRight className="h-4 w-4 ml-1" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                {searchTerm ? "Aucun résultat pour cette recherche" : "Aucune soumission pour ce formulaire"}
              </div>
            )}
          </DialogContent>
        </Dialog>
      </main>
      <Footer />
    </div>
  );
}
