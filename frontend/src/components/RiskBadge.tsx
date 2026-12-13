import { Badge } from "@/components/ui/badge";
import { RISK_META } from "@/lib/format";
import type { RiskLevel } from "@/lib/types";

export default function RiskBadge({ level, testId }: { level: RiskLevel; testId?: string }) {
  const meta = RISK_META[level] ?? RISK_META.insufficient_data;
  return (
    <Badge variant="outline" className={`${meta.badge} whitespace-nowrap`} data-testid={testId}>
      {meta.label}
    </Badge>
  );
}
