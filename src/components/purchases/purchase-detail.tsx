import Alert from "@mui/material/Alert";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import MuiLink from "@mui/material/Link";
import Link from "next/link";

import { variantLabel } from "@/components/products/variants-section";
import { StatusChip } from "@/components/ui/status-chip";
import { type Cents, formatBs } from "@/domain/money";
import { type VariantColor } from "@/domain/variant-color";
import { type Mutation } from "@/lib/action-state";
import { formatIsoDate } from "@/lib/dates";
import { VOID_REASON_LABELS, type VoidReasonCode } from "@/lib/void-reasons";

import { PurchaseActions } from "./void-purchase";

/** Lo que muestra la ficha de una compra (coincide con el DTO del servidor). */
interface PurchaseDetailItem {
  readonly purchaseDate: string;
  readonly supplierName: string;
  readonly invoiceNumber: string | null;
  readonly voided: boolean;
  readonly id: string;
  readonly voidReason: VoidReasonCode | null;
  readonly voidComment: string | null;
  readonly refundAccountName: string | null;
  readonly storePaidCents: Cents;
  readonly voidBlockedReason: string | null;
  readonly notes: string | null;
  readonly units: number;
  readonly shippingCents: Cents;
  readonly totalCents: Cents;
  readonly lots: readonly {
    readonly id: string;
    readonly productId: string;
    readonly productName: string;
    readonly brandName: string;
    readonly sku: string;
    readonly color: VariantColor | null;
    readonly shade: string | null;
    readonly presentation: string | null;
    readonly quantity: number;
    readonly freeQuantity: number;
    readonly isGift: boolean;
    readonly unitPriceCents: Cents;
    readonly landedUnitCostCents: Cents;
    readonly lotCode: string | null;
    readonly expiresOn: string | null;
  }[];
  readonly payments: readonly {
    readonly source: "account" | "partner";
    readonly payerName: string;
    readonly amountCents: Cents;
  }[];
}

/** "N precios subieron…" después de registrar (viene en la dirección). */
function raisedMessage(raised: number): string | null {
  if (raised <= 0) return null;
  return raised === 1
    ? "1 precio subió al nuevo mínimo. Está marcado “precio subido, revisar” en Productos."
    : `${raised} precios subieron al nuevo mínimo. Están marcados “precio subido, revisar” en Productos.`;
}

/** "Compra anulada: El pedido no llegó — comentario. Bs 150,00 volvieron a Caja." */
function voidedText(purchase: PurchaseDetailItem): string {
  const reason = purchase.voidReason ? `: ${VOID_REASON_LABELS[purchase.voidReason]}` : "";
  const comment = purchase.voidComment ? ` — ${purchase.voidComment}` : "";
  const refund = purchase.refundAccountName
    ? ` ${formatBs(purchase.storePaidCents)} volvieron a ${purchase.refundAccountName}.`
    : "";
  return `Compra anulada${reason}${comment}.${refund}`;
}

/** Ficha de una compra: datos, lotes con su costo real y cómo se pagó (§3.3). */
interface PurchaseDetailProps {
  readonly purchase: PurchaseDetailItem;
  readonly raised: number;
  readonly accounts: readonly { readonly id: string; readonly name: string }[];
  readonly voidAction: Mutation;
}

export function PurchaseDetail({ purchase, raised, accounts, voidAction }: PurchaseDetailProps): React.JSX.Element {
  const notice = purchase.voided ? null : raisedMessage(raised);
  return (
    <Stack spacing={2.5}>
      {notice && <Alert severity="info">{notice}</Alert>}
      {purchase.voided && <Alert severity="warning">{voidedText(purchase)}</Alert>}
      <Card>
        <CardContent sx={{ p: { xs: 2, md: 3 } }}>
          <Grid container spacing={2}>
            <Fact label="Proveedor" value={purchase.supplierName} />
            <Fact label="Fecha" value={formatIsoDate(purchase.purchaseDate)} />
            <Fact label="Factura o nota" value={purchase.invoiceNumber ?? "—"} />
            <Fact label="Envío" value={formatBs(purchase.shippingCents)} />
            <Fact label="Unidades" value={String(purchase.units)} />
            <Fact label="Total" value={formatBs(purchase.totalCents)} />
            {purchase.notes && <Fact label="Notas" value={purchase.notes} wide />}
          </Grid>
        </CardContent>
      </Card>
      <LotsTable lots={purchase.lots} />
      {purchase.payments.length > 0 && <PaymentsCard payments={purchase.payments} />}
      {!purchase.voided && (
        <PurchaseActions
          purchaseId={purchase.id}
          units={purchase.units}
          storePaidCents={purchase.storePaidCents}
          accounts={accounts}
          voidAction={voidAction}
          blockedReason={purchase.voidBlockedReason}
        />
      )}
    </Stack>
  );
}

function Fact({
  label,
  value,
  wide = false,
}: {
  readonly label: string;
  readonly value: string;
  readonly wide?: boolean;
}): React.JSX.Element {
  return (
    <Grid size={wide ? 12 : { xs: 6, md: 4 }}>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography>{value}</Typography>
    </Grid>
  );
}

function LotsTable({ lots }: { readonly lots: PurchaseDetailItem["lots"] }): React.JSX.Element {
  return (
    <Card sx={{ overflowX: "auto" }}>
      <Table>
        <TableHead>
          <TableRow>
            <TableCell>Producto</TableCell>
            <TableCell align="right">Cantidad</TableCell>
            <TableCell align="right">Precio unitario</TableCell>
            <TableCell align="right">Costo real</TableCell>
            <TableCell>Vence</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {lots.map((lot) => (
            <TableRow key={lot.id}>
              <TableCell>
                <Typography variant="overline" component="div" sx={{ lineHeight: 1.4 }}>
                  {lot.brandName}
                </Typography>
                <MuiLink
                  component={Link}
                  href={`/productos/${lot.productId}`}
                  color="text.primary"
                  sx={{ fontWeight: 500 }}
                >
                  {lot.productName}
                </MuiLink>
                <Typography variant="body2" color="text.secondary">
                  {variantLabel(lot)} · {lot.sku}
                  {lot.lotCode ? ` · Lote ${lot.lotCode}` : ""}
                </Typography>
              </TableCell>
              <TableCell align="right">
                {lot.quantity}
                {lot.freeQuantity > 0 ? ` + ${lot.freeQuantity}` : ""}
                {lot.isGift && (
                  <>
                    {" "}
                    <StatusChip label="Regalo" tone="highlight" />
                  </>
                )}
              </TableCell>
              <TableCell align="right">{formatBs(lot.unitPriceCents)}</TableCell>
              <TableCell align="right">{formatBs(lot.landedUnitCostCents)}</TableCell>
              <TableCell>{lot.expiresOn ? formatIsoDate(lot.expiresOn) : "—"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}

function PaymentsCard({ payments }: { readonly payments: PurchaseDetailItem["payments"] }): React.JSX.Element {
  return (
    <Card>
      <CardContent sx={{ p: { xs: 2, md: 3 } }}>
        <Typography variant="h2" sx={{ mb: 2 }}>
          ¿Con qué dinero se pagó?
        </Typography>
        <Stack spacing={1}>
          {payments.map((payment) => (
            <Stack
              key={`${payment.source}-${payment.payerName}`}
              direction="row"
              sx={{ justifyContent: "space-between" }}
            >
              <Typography>
                {payment.source === "partner" ? `${payment.payerName} (aporte de capital)` : payment.payerName}
              </Typography>
              <Typography>{formatBs(payment.amountCents)}</Typography>
            </Stack>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}
