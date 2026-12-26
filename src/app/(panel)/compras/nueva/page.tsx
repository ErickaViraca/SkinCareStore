import { Suspense } from "react";

import { PurchaseForm } from "@/components/purchases/purchase-form";
import { ListSkeleton } from "@/components/ui/list-skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { todayInBolivia } from "@/lib/dates";
import { registerPurchaseAction } from "@/server/controllers/purchases.actions";
import { loadPurchaseFormOptions } from "@/server/controllers/purchases.controller";

export const metadata = { title: "Nueva compra · Soleil" };

export default function NewPurchasePage(): React.JSX.Element {
  return (
    <>
      <PageHeader title="Nueva compra" subtitle="Proveedor, productos y con qué dinero se pagó." />
      <Suspense fallback={<ListSkeleton rows={3} />}>
        <NewPurchaseSection />
      </Suspense>
    </>
  );
}

async function NewPurchaseSection(): Promise<React.JSX.Element> {
  const options = await loadPurchaseFormOptions();
  return <PurchaseForm options={options} today={todayInBolivia()} register={registerPurchaseAction} />;
}
