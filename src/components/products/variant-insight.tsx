"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import MuiLink from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import Link from "next/link";
import { useState } from "react";

import { StatusChip } from "@/components/ui/status-chip";
import { type Cents, formatBs } from "@/domain/money";
import { formatIsoDate } from "@/lib/dates";

import {
  type HistoryItem,
  type LotItem,
  type MarginItem,
  lotDetails,
  lotSource,
  marginText,
  movementDate,
  movementText,
  priceChangeText,
} from "./variant-insight-data";
import { type VariantItem, variantLabel } from "./variants-section";

interface VariantInsightProps {
  readonly variant: VariantItem;
  readonly history: HistoryItem;
  readonly storeMargin: MarginItem;
}

/** Panel de la variante elegida (boceto 4a.4): precio, lotes e historial. */
export function VariantInsight({ variant, history, storeMargin }: VariantInsightProps): React.JSX.Element {
  const label = variantLabel(variant);
  return (
    <Stack spacing={2.5}>
      <PriceCard label={label} variant={variant} storeMargin={storeMargin} />
      <LotsCard label={label} lots={history.lots} />
      <HistoryCard label={label} history={history} />
    </Stack>
  );
}

const bs = (amount: number): string => formatBs(amount as Cents);
const NUMBER = { fontVariantNumeric: "tabular-nums" } as const;

function Line({
  label,
  value,
  strong = false,
}: {
  readonly label: string;
  readonly value: string;
  readonly strong?: boolean;
}): React.JSX.Element {
  return (
    <Box
      sx={{
        display: "flex",
        justifyContent: "space-between",
        gap: 2,
        py: 1,
        borderBottom: 1,
        borderColor: "divider",
        "&:last-of-type": { border: 0 },
      }}
    >
      <Typography color="text.secondary">{label}</Typography>
      <Typography sx={{ ...NUMBER, fontWeight: 600, textAlign: "right", fontSize: strong ? "1.15rem" : undefined }}>
        {value}
      </Typography>
    </Box>
  );
}

function PanelCard({
  title,
  children,
}: {
  readonly title: string;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  return (
    <Card>
      <CardContent sx={{ p: { xs: 2, md: 3 } }}>
        <Typography variant="h2" sx={{ mb: 1.5 }}>
          {title}
        </Typography>
        {children}
      </CardContent>
    </Card>
  );
}

function PriceCard({
  label,
  variant,
  storeMargin,
}: {
  readonly label: string;
  readonly variant: VariantItem;
  readonly storeMargin: MarginItem;
}): React.JSX.Element {
  const own = variant.marginMode
    ? { mode: variant.marginMode, pct: variant.marginPct, fixedCents: variant.marginFixedCents }
    : null;
  return (
    <PanelCard title={`Precio · ${label}`}>
      <Line
        label="Costo promedio del stock"
        value={variant.averageCostCents === null ? "Sin compras" : bs(variant.averageCostCents)}
      />
      <Line label="Margen" value={marginText(own, storeMargin)} />
      <Line label="Precio mínimo" value={variant.minimumPriceCents === null ? "—" : bs(variant.minimumPriceCents)} />
      <Line label="Precio de venta" value={bs(variant.salePriceCents)} strong />
      <Alert severity={variant.minimumPriceCents === null ? "info" : "warning"} icon={false} sx={{ mt: 1.5 }}>
        {variant.minimumPriceCents === null ? (
          "El precio mínimo aparece cuando se registre la primera compra."
        ) : (
          <>
            <strong>El precio no puede ser menor a {bs(variant.minimumPriceCents)}.</strong> Si entra un lote más caro,
            sube solo y te avisa.
          </>
        )}
      </Alert>
    </PanelCard>
  );
}

function LotsCard({ label, lots }: { readonly label: string; readonly lots: readonly LotItem[] }): React.JSX.Element {
  const [showEmpty, setShowEmpty] = useState(false);
  const active = lots.filter((lot) => lot.remaining > 0);
  const empty = lots.length - active.length;
  const shown = showEmpty ? lots : active;
  return (
    <PanelCard title={`Lotes · ${label}`}>
      {shown.length === 0 && <Typography color="text.secondary">No hay unidades en stock.</Typography>}
      {shown.map((lot) => (
        <LotRow key={lot.id} lot={lot} />
      ))}
      <Box
        sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1, mt: 1, flexWrap: "wrap" }}
      >
        <Typography variant="body2" color="text.secondary">
          Se vende primero el que vence antes.
        </Typography>
        {empty > 0 && (
          <Button size="small" color="secondary" onClick={() => setShowEmpty((value) => !value)}>
            {showEmpty ? "Ocultar anteriores" : `Ver anteriores (${empty})`}
          </Button>
        )}
      </Box>
    </PanelCard>
  );
}

function LotRow({ lot }: { readonly lot: LotItem }): React.JSX.Element {
  return (
    <Box
      sx={{
        display: "flex",
        justifyContent: "space-between",
        gap: 2,
        py: 1.25,
        borderBottom: 1,
        borderColor: "divider",
        opacity: lot.remaining > 0 ? 1 : 0.6,
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontWeight: 600 }}>
          <MuiLink component={Link} href={`/compras/${lot.purchaseId}`} color="secondary">
            {lotSource(lot)}
          </MuiLink>
          <Typography component="span" color="text.secondary" sx={{ fontWeight: 400 }}>
            {" "}
            · {formatIsoDate(lot.purchaseDate)}
          </Typography>
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {lotDetails(lot)}
        </Typography>
      </Box>
      <Box sx={{ textAlign: "right", flexShrink: 0 }}>
        <Typography sx={NUMBER}>
          <strong>{lot.remaining}</strong>{" "}
          <Typography component="span" color="text.secondary">
            de {lot.received}
          </Typography>
        </Typography>
        {lot.expired && lot.remaining > 0 && <StatusChip label="Vencido" />}
      </Box>
    </Box>
  );
}

type HistoryTab = "movements" | "prices";

function HistoryCard({ label, history }: { readonly label: string; readonly history: HistoryItem }): React.JSX.Element {
  const [tab, setTab] = useState<HistoryTab>("movements");
  return (
    <PanelCard title={`Historial · ${label}`}>
      <Tabs value={tab} onChange={(_, value: HistoryTab) => setTab(value)} variant="fullWidth" sx={{ mb: 1 }}>
        <Tab value="movements" label="Movimientos" />
        <Tab value="prices" label="Precios" />
      </Tabs>
      {tab === "movements" ? <MovementList history={history} /> : <PriceChangeList history={history} />}
    </PanelCard>
  );
}

function HistoryRow({
  date,
  text,
  amount,
}: {
  readonly date: string;
  readonly text: React.ReactNode;
  readonly amount?: number;
}): React.JSX.Element {
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: "88px 1fr auto",
        gap: 1,
        py: 1,
        borderBottom: 1,
        borderColor: "divider",
      }}
    >
      <Typography variant="body2" color="text.secondary" sx={NUMBER}>
        {date}
      </Typography>
      <Typography variant="body2">{text}</Typography>
      {amount !== undefined && (
        <Typography
          variant="body2"
          sx={{ ...NUMBER, fontWeight: 700, color: amount > 0 ? "secondary.main" : "error.main" }}
        >
          {amount > 0 ? `+${amount}` : `−${Math.abs(amount)}`}
        </Typography>
      )}
    </Box>
  );
}

function MovementList({ history }: { readonly history: HistoryItem }): React.JSX.Element {
  if (history.movements.length === 0)
    return <Typography color="text.secondary">Todavía no hay movimientos.</Typography>;
  return (
    <>
      {history.movements.map((movement) => (
        <HistoryRow
          key={movement.id}
          date={movementDate(movement.createdAt)}
          amount={movement.quantity}
          text={
            movement.purchaseId ? (
              <MuiLink component={Link} href={`/compras/${movement.purchaseId}`} color="secondary">
                {movementText(movement)}
              </MuiLink>
            ) : (
              movementText(movement)
            )
          }
        />
      ))}
    </>
  );
}

function PriceChangeList({ history }: { readonly history: HistoryItem }): React.JSX.Element {
  if (history.priceChanges.length === 0)
    return <Typography color="text.secondary">El precio no cambió desde que se cargó.</Typography>;
  return (
    <>
      {history.priceChanges.map((change) => (
        <HistoryRow key={change.id} date={movementDate(change.createdAt)} text={priceChangeText(change)} />
      ))}
    </>
  );
}
