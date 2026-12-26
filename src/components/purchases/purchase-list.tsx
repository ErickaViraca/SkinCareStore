"use client";

import AddOutlined from "@mui/icons-material/AddOutlined";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import Fab from "@mui/material/Fab";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { normalizeForSearch } from "@/components/catalog/taxonomy-filter";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchField } from "@/components/ui/search-field";
import { StatusChip } from "@/components/ui/status-chip";
import { type Cents, formatBs } from "@/domain/money";
import { formatIsoDate } from "@/lib/dates";

/** Lo que la lista muestra de cada compra (coincide con el DTO del servidor). */
interface PurchaseItem {
  readonly id: string;
  readonly purchaseDate: string;
  readonly supplierName: string;
  readonly invoiceNumber: string | null;
  readonly voided: boolean;
  readonly units: number;
  readonly totalCents: Cents;
}

const unitsText = (units: number): string => (units === 1 ? "1 unidad" : `${units} unidades`);

/** Compras registradas, de la más reciente a la más antigua, con buscador por proveedor o factura. */
export function PurchaseList({ purchases }: { readonly purchases: readonly PurchaseItem[] }): React.JSX.Element {
  const [query, setQuery] = useState("");
  const needle = normalizeForSearch(query);
  const visible = purchases.filter(
    (purchase) =>
      needle === "" || normalizeForSearch(`${purchase.supplierName} ${purchase.invoiceNumber ?? ""}`).includes(needle),
  );

  return (
    <Stack spacing={2.5}>
      <Box>
        <SearchField value={query} onChange={setQuery} placeholder="Buscar por proveedor o factura" />
      </Box>
      {visible.length === 0 ? (
        <EmptyState
          title={purchases.length === 0 ? "Todavía no hay compras" : "Sin resultados"}
          description={
            purchases.length === 0
              ? "Registra la primera con el botón “Nueva compra”."
              : "Ninguna compra coincide con la búsqueda."
          }
        />
      ) : (
        <>
          <DesktopTable purchases={visible} />
          <MobileCards purchases={visible} />
        </>
      )}
      <Fab
        color="primary"
        variant="extended"
        component={Link}
        href="/compras/nueva"
        sx={{ display: { md: "none" }, position: "fixed", right: 16, bottom: 80 }}
      >
        <AddOutlined sx={{ mr: 0.5 }} />
        Nueva
      </Fab>
    </Stack>
  );
}

function DesktopTable({ purchases }: { readonly purchases: readonly PurchaseItem[] }): React.JSX.Element {
  const router = useRouter();
  return (
    <Card sx={{ display: { xs: "none", md: "block" } }}>
      <Table>
        <TableHead>
          <TableRow>
            <TableCell>Fecha</TableCell>
            <TableCell>Proveedor</TableCell>
            <TableCell>Factura</TableCell>
            <TableCell align="right">Unidades</TableCell>
            <TableCell align="right">Total</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {purchases.map((purchase) => (
            <TableRow
              key={purchase.id}
              hover
              onClick={() => router.push(`/compras/${purchase.id}`)}
              sx={{ cursor: "pointer" }}
            >
              <TableCell>{formatIsoDate(purchase.purchaseDate)}</TableCell>
              <TableCell>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                  <Typography
                    variant="body2"
                    color={purchase.voided ? "text.secondary" : "text.primary"}
                    sx={{ fontWeight: 500 }}
                  >
                    {purchase.supplierName}
                  </Typography>
                  {purchase.voided && <StatusChip label="Anulada" />}
                </Box>
              </TableCell>
              <TableCell sx={{ color: "text.secondary" }}>{purchase.invoiceNumber ?? "—"}</TableCell>
              <TableCell align="right">{purchase.units}</TableCell>
              <TableCell align="right">{formatBs(purchase.totalCents)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}

function MobileCards({ purchases }: { readonly purchases: readonly PurchaseItem[] }): React.JSX.Element {
  return (
    <Stack spacing={1.5} useFlexGap sx={{ display: { md: "none" } }}>
      {purchases.map((purchase) => (
        <Card key={purchase.id}>
          <CardActionArea component={Link} href={`/compras/${purchase.id}`} sx={{ px: 2, py: 1.5 }}>
            <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
              <Typography sx={{ fontWeight: 500 }}>{purchase.supplierName}</Typography>
              <Typography>{formatBs(purchase.totalCents)}</Typography>
            </Box>
            <Typography variant="body2" color="text.secondary">
              {formatIsoDate(purchase.purchaseDate)} · {unitsText(purchase.units)}
              {purchase.voided ? " · Anulada" : ""}
            </Typography>
          </CardActionArea>
        </Card>
      ))}
    </Stack>
  );
}
