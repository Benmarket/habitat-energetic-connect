import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckCircle2, Loader2, ShieldAlert } from "lucide-react";

type Status = "loading" | "done" | "error";

export default function NewsletterConfirm() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [status, setStatus] = useState<Status>("loading");
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    supabase.functions
      .invoke("newsletter-confirm", { body: { token } })
      .then(({ data, error }) => setStatus(!error && data?.success ? "done" : "error"))
      .catch(() => setStatus("error"));
  }, [token]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/30 p-4">
      <Helmet>
        <title>Confirmation newsletter | Prime Énergies</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <Card className="max-w-md w-full text-center">
        <CardHeader>
          <CardTitle>Newsletter Prime Énergies</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {status === "loading" && (
            <p className="flex items-center justify-center gap-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Confirmation en cours…
            </p>
          )}
          {status === "done" && (
            <>
              <CheckCircle2 className="h-10 w-10 mx-auto text-green-600" />
              <p className="font-medium">Votre inscription à la newsletter est confirmée.</p>
              <p className="text-sm text-muted-foreground">Merci ! Vous recevrez nos prochaines actualités.</p>
            </>
          )}
          {status === "error" && (
            <>
              <ShieldAlert className="h-10 w-10 mx-auto text-amber-600" />
              <p className="font-medium">Ce lien n'est plus valide.</p>
              <p className="text-sm text-muted-foreground">
                Il a peut-être déjà été utilisé : votre inscription est alors déjà confirmée.
              </p>
            </>
          )}
          <Button asChild variant="outline"><Link to="/">Retour à l'accueil</Link></Button>
        </CardContent>
      </Card>
    </div>
  );
}
