import { Suspense } from "react";

import { SuppliersManager } from "@/components/suppliers/suppliers-manager";
import { ListSkeleton } from "@/components/ui/list-skeleton";
import { PageHeader } from "@/components/ui/page-header";
import {
  archiveSupplierAction,
  createSupplierAction,
  restoreSupplierAction,
  updateSupplierAction,
} from "@/server/controllers/suppliers.actions";
import { loadSuppliers } from "@/server/controllers/suppliers.controller";

export const metadata = { title: "Proveedores · Soleil" };

const ACTIONS = {
  create: createSupplierAction,
  update: updateSupplierAction,
  archive: archiveSupplierAction,
  restore: restoreSupplierAction,
};

export default function SuppliersPage(): React.JSX.Element {
  return (
    <>
      <PageHeader title="Proveedores" subtitle="A quién le compran. Se eligen al registrar una compra." />
      <Suspense fallback={<ListSkeleton rows={4} />}>
        <SuppliersSection />
      </Suspense>
    </>
  );
}

async function SuppliersSection(): Promise<React.JSX.Element> {
  return <SuppliersManager suppliers={await loadSuppliers()} actions={ACTIONS} />;
}
