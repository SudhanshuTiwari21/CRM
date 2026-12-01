import { notFound } from "next/navigation";
import Link from "next/link";
import { Header } from "@/components/layout/header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EditDmcDialog } from "@/components/dmcs/edit-dmc-dialog";
import { getDmcProfile } from "@/lib/services/dmc.service";
import { ArrowLeft } from "lucide-react";

type Props = { params: Promise<{ id: string }> };

export default async function DmcDetailPage({ params }: Props) {
  const { id } = await params;
  const dmc = await getDmcProfile(id);
  if (!dmc) notFound();

  return (
    <div>
      <Header
        title={dmc.name}
        description={dmc.operationsEmail}
        actions={
          <div className="flex gap-2">
            <EditDmcDialog dmc={dmc} />
            <Button asChild variant="outline">
              <Link href="/dmcs">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back
              </Link>
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Contacts</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>
              <span className="text-muted-foreground">Operations:</span>{" "}
              {dmc.operationsEmail}
            </p>
            <p>
              <span className="text-muted-foreground">Sales person:</span>{" "}
              {dmc.salesPerson || "—"}
            </p>
            <p>
              <span className="text-muted-foreground">Other emails:</span>{" "}
              {dmc.emails.length ? dmc.emails.join(", ") : "—"}
            </p>
            {dmc.notes ? (
              <p className="pt-2 whitespace-pre-wrap text-muted-foreground">{dmc.notes}</p>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Countries offered</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {dmc.countries.map((name, i) => (
              <Badge key={`${dmc.countryCodes[i]}-${name}`} variant="secondary">
                {name} ({dmc.countryCodes[i]})
              </Badge>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
