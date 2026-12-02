import { Plus, Sparkles } from "lucide-react";
import { Button, Card } from "./ui";

export function EmptyState({ onCreate, trigger }: {
  onCreate(): void;
  trigger?: string;
}) {
  return (
    <main className="grid h-full place-items-center p-8">
      <Card className="max-w-md p-8 text-center shadow-[var(--pd-shadow-md)]">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-[var(--pd-accent)] to-[var(--pd-accent-hover)] text-[var(--pd-accent-foreground)] shadow-[var(--pd-shadow-sm)]">
          <Sparkles size={22} />
        </div>
        <h2 className="mt-5 text-xl font-semibold tracking-[-0.02em] text-[var(--pd-text)]">Create your first prompt</h2>
        <p className="mt-2 text-sm leading-6 text-[var(--pd-text-muted)]">
          Save reusable prompts{trigger !== undefined ? <>, trigger them with{" "}<code className="rounded-md bg-[var(--pd-bg-subtle)] px-1.5 py-0.5 whitespace-pre-wrap font-mono text-xs text-[var(--pd-text)] [overflow-wrap:anywhere]">{trigger}</code> in any text field</> : null}, and keep everything local to this browser.
        </p>
        <Button variant="primary" onClick={onCreate} className="mt-6">
          <Plus size={15} /> New prompt
        </Button>
      </Card>
    </main>
  );
}
