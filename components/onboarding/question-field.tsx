"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Answer } from "@/lib/onboarding";
import { cn } from "@/lib/utils";

type Props = {
  text: string;
  options: string[];
  allowFreeText: boolean;
  answer: Answer | undefined;
  onChange: (answer: Answer) => void;
};

export function QuestionField({ text, options, allowFreeText, answer, onChange }: Props) {
  const value = answer?.skipped ? "" : (answer?.value ?? "");
  const isOption = options.includes(value);

  return (
    <fieldset className="flex flex-col gap-3 rounded-xl border bg-background p-4">
      <legend className="sr-only">{text}</legend>
      <p className="font-medium">{text}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <Button
            key={option}
            type="button"
            size="sm"
            variant={value === option ? "default" : "outline"}
            aria-pressed={value === option}
            onClick={() => onChange({ value: value === option ? "" : option, skipped: false })}
          >
            {option}
          </Button>
        ))}
      </div>
      {allowFreeText && (
        <Input
          value={isOption ? "" : value}
          onChange={(e) => onChange({ value: e.target.value, skipped: false })}
          placeholder="Или напиши свой ответ"
          maxLength={500}
        />
      )}
      <div className="flex items-center justify-between gap-2">
        <span className={cn("text-xs text-muted-foreground", !answer?.skipped && "invisible")}>
          Пропущено — ИИ сделает осторожное допущение и покажет его в плане.
        </span>
        <Button
          type="button"
          size="xs"
          variant="ghost"
          onClick={() => onChange({ value: "", skipped: !answer?.skipped })}
        >
          {answer?.skipped ? "Ответить" : "Пропустить"}
        </Button>
      </div>
    </fieldset>
  );
}
