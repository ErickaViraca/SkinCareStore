import { Suspense } from "react";

import { PurchaseDetail } from "@/components/purchases/purchase-detail";
import { ListSkeleton } from "@/components/ui/list-skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { formatIsoDate } from "@/lib/dates";
import { loadPurchase } from "@/server/controllers/purchases.controller";

export const metadata = { title: "Compra · Soleil" };

export default function PurchasePage(props: Readonly<PageProps<"/compras/[id]">>): React.JSX.Element {
  return (
    <Suspense fallback={<ListSkeleton rows={4} />}>
      <PurchaseSection {...props} />
    </Suspense>
  );
}

async function PurchaseSection({
  params,
  searchParams,
}: Readonly<PageProps<"/compras/[id]">>): Promise<React.JSX.Element> {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const purchase = await loadPurchase(id);
  const raised = Number(typeof query.precios === "string" ? query.precios : 0) || 0;
  return (
    <>
      <PageHeader title={purchase.supplierName} subtitle={`Compras › ${formatIsoDate(purchase.purchaseDate)}`} />
      <PurchaseDetail purchase={purchase} raised={raised} />
    </>
  );
}
