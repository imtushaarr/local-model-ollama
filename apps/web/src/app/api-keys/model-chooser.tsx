import { KeyRound } from "lucide-react";
import { Button, Card } from "@/components/ui";
import type { ModelOption } from "@/lib/api";

/** The models selected in Integrations, grouped by connection. */
export function ModelChooser({
  models,
  chosen,
  onChange,
  disabled,
  onCreate,
}: {
  models: ModelOption[];
  chosen: Set<string>;
  onChange: (chosen: Set<string>) => void;
  disabled: boolean;
  onCreate: () => void;
}) {
  if (models.length === 0) return null;
  const connections = Map.groupBy(models, (model) => model.providerName);

  return (
    <Card
      title="Your models"
      description="Tick the models a new key should reach"
      action={
        <Button variant="primary" disabled={disabled || chosen.size === 0} onClick={onCreate}>
          <KeyRound className="size-4" aria-hidden />
          {chosen.size ? `Create key for ${chosen.size}` : "Create key"}
        </Button>
      }
    >
      <div className="space-y-4">
        {[...connections].map(([connection, list]) => (
          <fieldset key={connection}>
            <legend className="mb-2 text-sm font-semibold">{connection}</legend>
            <div className="flex flex-wrap gap-2">
              {list.map((model) => (
                <label
                  key={model.id}
                  className="flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm has-checked:border-accent has-checked:bg-raised"
                >
                  <input
                    type="checkbox"
                    checked={chosen.has(model.id)}
                    onChange={(event) => {
                      const next = new Set(chosen);
                      if (event.target.checked) next.add(model.id);
                      else next.delete(model.id);
                      onChange(next);
                    }}
                  />
                  {model.displayName ?? model.name}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
    </Card>
  );
}
