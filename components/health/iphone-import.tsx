"use client";

import { useState, useTransition } from "react";
import { Check, Copy, KeyRound, Loader2 } from "lucide-react";
import { createImportKey, revokeImportKey } from "@/app/health/actions";
import { Button } from "@/components/ui/button";

type KeyInfo = { prefix: string; createdAt: string; lastUsedAt: string | null } | null;

const dateTime = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

const EXAMPLE = `{
  "date": "2026-12-11",
  "steps": 9400,
  "activeCalories": 520,
  "weight": 80.6,
  "sleepMinutes": 430,
  "workouts": [
    { "type": "Running", "minutes": 32, "calories": 310 }
  ]
}`;

/** The import key for the iPhone Shortcut, and how to build the Shortcut. */
export function IphoneImport({ keyInfo, endpoint }: { keyInfo: KeyInfo; endpoint: string }) {
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const create = () =>
    startTransition(async () => {
      const result = await createImportKey();
      if (result.token) {
        setToken(result.token);
        setError(null);
      } else setError(result.error ?? "Не получилось создать ключ");
    });
  const revoke = () =>
    startTransition(async () => {
      await revokeImportKey();
      setToken(null);
    });

  return (
    <div className="flex flex-col gap-5 text-sm">
      <p className="text-muted-foreground">
        Mi Fitness пишет шаги, сон, вес и тренировки в приложение «Здоровье» на iPhone. «Быстрая команда» раз в день
        отправляет итоги дня сюда: дневник заполняется сам, вручную остаются еда и энергия.
      </p>

      <div className="flex flex-col gap-2 rounded-lg bg-muted/60 p-3">
        <p className="flex items-center gap-2 font-medium">
          <KeyRound className="size-4" /> Личный ключ
        </p>
        {token ? (
          <>
            <p className="text-muted-foreground">Скопируй сейчас — больше он показан не будет:</p>
            <CopyLine value={token} label="Скопировать ключ" />
          </>
        ) : keyInfo ? (
          <p className="text-muted-foreground">
            Ключ <code className="font-mono text-foreground">{keyInfo.prefix}…</code> создан{" "}
            {dateTime.format(new Date(keyInfo.createdAt))}
            {" · "}
            {keyInfo.lastUsedAt ? `последний импорт ${dateTime.format(new Date(keyInfo.lastUsedAt))}` : "импортов ещё не было"}
          </p>
        ) : (
          <p className="text-muted-foreground">Ключа ещё нет. Он нужен команде, чтобы данные попали именно в твой дневник.</p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant={keyInfo || token ? "outline" : "default"} onClick={create} disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            {keyInfo || token ? "Создать новый ключ" : "Создать ключ"}
          </Button>
          {(keyInfo || token) && (
            <Button type="button" size="sm" variant="ghost" onClick={revoke} disabled={pending}>
              Отозвать
            </Button>
          )}
        </div>
        {(keyInfo || token) && (
          <p className="text-xs text-muted-foreground">Новый ключ заменяет старый: команду с прежним ключом придётся обновить.</p>
        )}
        {error && (
          <p className="text-xs text-destructive" role="alert">
            {error}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <p className="font-medium">Адрес для команды</p>
        <CopyLine value={endpoint} label="Скопировать адрес" />
      </div>

      <details className="group rounded-lg ring-1 ring-foreground/8">
        <summary className="cursor-pointer px-3 py-2 font-medium select-none">Как собрать команду в «Командах»</summary>
        <ol className="flex list-decimal flex-col gap-2 px-3 pb-3 pl-8 text-muted-foreground">
          <li>
            В Mi Fitness в разделе сторонних данных включи Apple Здоровье и разреши запись шагов, сна, веса и тренировок.
          </li>
          <li>
            В «Командах» создай новую команду. Для каждого показателя добавь действие <b>«Найти образцы здоровья»</b> (Find
            Health Samples) с датой начала «сегодня»:
            <ul className="mt-1 flex list-disc flex-col gap-1 pl-5">
              <li>
                <b>Шаги</b> → затем <b>«Вычислить статистику»</b> → Сумма.
              </li>
              <li>
                <b>Активная энергия</b> → «Вычислить статистику» → Сумма.
              </li>
              <li>
                <b>Вес</b> → сортировка по дате, сначала новые, ограничение 1.
              </li>
              <li>
                <b>Анализ сна</b> за последние сутки, только фазы сна (не «В кровати») → длительность → Сумма в минутах.
                Сон можно добавить позже: начни с шагов и веса.
              </li>
            </ul>
          </li>
          <li>
            <b>«Форматировать дату»</b>: текущая дата, формат «Пользовательский» — <code className="font-mono">yyyy-MM-dd</code>.
          </li>
          <li>
            <b>«Получить содержимое URL»</b>: адрес выше, метод POST, заголовок <code className="font-mono">Authorization</code>{" "}
            со значением <code className="font-mono">Bearer ключ</code>, тело запроса — JSON с полями{" "}
            <code className="font-mono">date</code> (текст), <code className="font-mono">steps</code>,{" "}
            <code className="font-mono">activeCalories</code>, <code className="font-mono">weight</code>,{" "}
            <code className="font-mono">sleepMinutes</code> (числа). Пустые поля можно не добавлять.
          </li>
          <li>
            <b>«Показать уведомление»</b> с результатом — в ответе будет «Сохранено — …» или понятная ошибка.
          </li>
          <li>
            Вкладка «Автоматизация» → «Время суток», например 22:00, ежедневно → «Запускать сразу» → эта команда.
          </li>
        </ol>
        <div className="flex flex-col gap-1 px-3 pb-3">
          <p className="text-xs text-muted-foreground">
            Пример тела запроса. Повторная отправка того же дня ничего не дублирует, а поля, которых нет в запросе, не
            стираются. Можно прислать и несколько дней: <code className="font-mono">{`{ "days": [ … ] }`}</code>.
          </p>
          <pre className="overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs text-foreground">{EXAMPLE}</pre>
        </div>
      </details>
    </div>
  );
}

function CopyLine({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <code className="min-w-0 flex-1 truncate rounded-md bg-background px-2 py-1.5 font-mono text-xs ring-1 ring-foreground/10">
        {value}
      </code>
      <Button
        type="button"
        size="icon"
        variant="outline"
        aria-label={label}
        onClick={async () => {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? <Check /> : <Copy />}
      </Button>
    </div>
  );
}
