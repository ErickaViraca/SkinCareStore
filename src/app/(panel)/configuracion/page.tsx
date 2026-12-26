import { Suspense } from "react";

import { StoreMarginForm } from "@/components/settings/store-margin-form";
import { ListSkeleton } from "@/components/ui/list-skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { updateStoreMarginAction } from "@/server/controllers/settings.actions";
import { loadStoreMargin } from "@/server/controllers/settings.controller";

export const metadata = { title: "Configuración · Soleil" };

export default function SettingsPage(): React.JSX.Element {
  return (
    <>
      <PageHeader title="Configuración" subtitle="Reglas de la tienda que usa todo el panel." />
      <Suspense fallback={<ListSkeleton rows={2} />}>
        <StoreMarginSection />
      </Suspense>
    </>
  );
}

async function StoreMarginSection(): Promise<React.JSX.Element> {
  const margin = await loadStoreMargin();
  return <StoreMarginForm initial={margin} save={updateStoreMarginAction} />;
}
