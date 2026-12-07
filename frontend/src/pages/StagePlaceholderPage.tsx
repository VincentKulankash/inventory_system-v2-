import { Badge } from '../components/ui/Badge';
import { Card } from '../components/ui/Card';

interface StagePlaceholderPageProps {
  title: string;
  description: string;
}

/**
 * Temporary Stage 2 route placeholder so routing and layout can be verified
 * before Stage 3 implements the full feature pages.
 */
export function StagePlaceholderPage({ title, description }: StagePlaceholderPageProps) {
  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-foreground">{title}</h2>
        <Badge tone="neutral">Stage 2 Foundation Stub</Badge>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{description}</p>
    </Card>
  );
}
