import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

import { formatBs } from "@/domain/money";

import { type LiveSummary } from "./purchase-draft";

/** Total de la compra y unidades que entran al stock. */
export function PurchaseSummaryCard({ summary }: { readonly summary: LiveSummary | null }): React.JSX.Element {
  return (
    <Card>
      <CardContent sx={{ p: { xs: 2, md: 3 } }}>
        <Stack direction="row" spacing={4} useFlexGap sx={{ flexWrap: "wrap", justifyContent: "flex-end" }}>
          <Figure label="Unidades que entran" value={summary ? String(summary.units) : "—"} />
          <Figure label="Total de la compra" value={summary ? formatBs(summary.total) : "—"} />
        </Stack>
      </CardContent>
    </Card>
  );
}

function Figure({ label, value }: { readonly label: string; readonly value: string }): React.JSX.Element {
  return (
    <div>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="h2" component="p">
        {value}
      </Typography>
    </div>
  );
}
