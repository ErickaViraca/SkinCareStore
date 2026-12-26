import AddOutlined from "@mui/icons-material/AddOutlined";
import { Suspense } from "react";

import { PurchaseList } from "@/components/purchases/purchase-list";
import { LinkButton } from "@/components/ui/link-button";
import { ListSkeleton } from "@/components/ui/list-skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { loadPurchases } from "@/server/controllers/purchases.controller";

export const metadata = { title: "Compras · Soleil" };

export default function PurchasesPage(): React.JSX.Element {
  return (
    <>
      <PageHeader
        title="Compras"
        subtitle="Lo que entra al stock, con su costo real y cómo se pagó."
        actions={
          <LinkButton
            href="/compras/nueva"
            startIcon={<AddOutlined />}
            sx={{ display: { xs: "none", md: "inline-flex" } }}
          >
            Nueva compra
          </LinkButton>
        }
      />
      <Suspense fallback={<ListSkeleton />}>
        <PurchasesSection />
      </Suspense>
    </>
  );
}

async function PurchasesSection(): Promise<React.JSX.Element> {
  return <PurchaseList purchases={await loadPurchases()} />;
}
