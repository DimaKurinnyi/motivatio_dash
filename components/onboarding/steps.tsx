import { cn } from "@/lib/utils";

const STEPS = ["Цели", "Вопросы", "План"];

export function OnboardingSteps({ current, steps = STEPS }: { current: 1 | 2 | 3; steps?: string[] }) {
  return (
    <ol className="mb-6 flex flex-wrap items-center gap-2 text-sm">
      {steps.map((label, i) => {
        const step = i + 1;
        return (
          <li key={label} className="flex items-center gap-2">
            <span
              className={cn(
                "flex size-6 items-center justify-center rounded-full border text-xs font-medium",
                step === current && "border-primary bg-primary text-primary-foreground",
                step < current && "border-primary text-primary",
              )}
            >
              {step}
            </span>
            <span className={cn(step === current ? "font-medium" : "text-muted-foreground")}>{label}</span>
            {step < steps.length && <span className="mx-1 h-px w-6 bg-border" />}
          </li>
        );
      })}
    </ol>
  );
}
