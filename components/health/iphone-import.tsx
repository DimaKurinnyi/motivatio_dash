"use client";

import { useState, useTransition } from "react";
import { Check, Copy, KeyRound, Loader2 } from "lucide-react";
import { createImportKey, revokeImportKey } from "@/app/health/actions";
import { Button } from "@/components/ui/button";

type KeyInfo = { prefix: string; createdAt: string; lastUsedAt: string | null } | null;

const dateTime = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

const EXAMPLE = `{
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

      <ShortcutGuide />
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

/** Tap-by-tap: the smallest Shortcut that works (steps and weight), then automation and extras. */
function ShortcutGuide() {
  return (
    <div className="flex flex-col gap-4 rounded-lg p-3 ring-1 ring-foreground/8">
      <p className="font-medium">Как собрать команду — по шагам</p>
      <p className="text-muted-foreground">
        Сначала соберём самый простой вариант: шаги и вес. Занимает минут десять. Названия кнопок в разных версиях iOS
        немного отличаются — ориентируйся по смыслу.
      </p>

      <Step n={0} title="Проверь, что данные с браслета доходят до iPhone">
        Открой приложение «Здоровье» → «Обзор» → «Шаги». Если там пусто, в Mi Fitness найди настройку подключения к «Apple
        Здоровье» (обычно в профиле, в разделе сторонних приложений или данных) и разреши запись.
      </Step>

      <Step n={1} title="Создай пустую команду">
        Открой приложение «Команды» (иконка с двумя цветными квадратами; если его нет — оно бесплатно в App Store). Внизу
        вкладка «Команды» → вверху справа <b>+</b>.
      </Step>

      <Step n={2} title="Добавь действие «Найти образцы здоровья» для шагов">
        Внизу экрана поле <b>«Поиск действий»</b> (или кнопка «Добавить действие»). Набери <Kbd>здоровь</Kbd>. В списке
        выбери действие, которое начинается со слова <b>«Найти…»</b> — не «Записать…». По-английски оно называется{" "}
        <i>Find Health Samples</i>.
        <ul className="mt-2 flex list-disc flex-col gap-1 pl-5">
          <li>
            В появившемся блоке нажми на синее слово с типом данных и выбери <b>«Шаги»</b>.
          </li>
          <li>
            Дата начала — <b>«Сегодня»</b> (если стоит другое, нажми на неё и поменяй).
          </li>
          <li>
            <b>«Группировать по»</b> → <b>«День»</b>: тогда получится одна сумма шагов за день. Если такого пункта не видно,
            нажми «Показать больше» в блоке.
          </li>
        </ul>
        <Hint>
          Поиск ничего не находит? Действия «Здоровья» есть только на iPhone (не на iPad) и только если приложение
          «Здоровье» не удалено.
        </Hint>
      </Step>

      <Step n={3} title="Ещё раз то же действие — для веса">
        Снова «Поиск действий» → <Kbd>здоровь</Kbd> → «Найти…». Тип — <b>«Вес»</b>. Нажми «Показать больше»:{" "}
        <b>«Сортировать по»</b> → «Дата начала», <b>«Порядок»</b> → «Сначала новые», включи <b>«Ограничение»</b> → 1. Дату
        начала можно поставить «за последние 7 дней».
        <Hint>Нет умных весов — пропусти этот шаг, вес можно вносить вручную на сайте.</Hint>
      </Step>

      <Step n={4} title="Отправь данные на сайт">
        «Поиск действий» → <Kbd>URL</Kbd> → <b>«Получить содержимое URL»</b>.
        <ul className="mt-2 flex list-disc flex-col gap-1 pl-5">
          <li>Нажми на синее «URL» и вставь адрес из поля выше.</li>
          <li>
            Нажми «Показать больше» (или стрелку ›). <b>Метод</b> → <b>POST</b>.
          </li>
          <li>
            <b>Заголовки</b> → «Добавить новый заголовок»: слева <Kbd>Authorization</Kbd>, справа <Kbd>Bearer </Kbd> и сразу
            за пробелом вставь свой ключ.
          </li>
          <li>
            <b>Текст запроса</b> → <b>JSON</b>. «Добавить новое поле» → <b>«Текст»</b>: ключ <Kbd>steps</Kbd>, в значение
            подставь переменную из шага 2 — она появится над клавиатурой как «Образцы здоровья».
          </li>
          <li>
            Ещё одно поле «Текст»: ключ <Kbd>weight</Kbd>, значение — переменная из шага 3.
          </li>
        </ul>
        <Hint>
          Если после подстановки переменная выглядит как «Образцы здоровья», нажми на неё и выбери <b>«Значение»</b>. Тип поля
          — именно «Текст»: сайт сам достанет число из «9 400 шагов». Дату присылать не нужно — берётся сегодняшняя.
        </Hint>
      </Step>

      <Step n={5} title="Покажи ответ">
        «Поиск действий» → <b>«Показать уведомление»</b>, в текст подставь переменную <b>«Содержимое URL»</b>.
      </Step>

      <Step n={6} title="Запусти один раз вручную">
        Назови команду, например «Здоровье → Цели», и нажми ▶︎ внизу. iPhone спросит доступ к данным «Здоровья» — разреши
        шаги и вес. В уведомлении должно быть <b>«Сохранено — …»</b>, а на этой странице — сегодняшние шаги. Если пришла
        ошибка, в ней написано, что не так.
      </Step>

      <Step n={7} title="Запускай автоматически каждый вечер">
        Вкладка <b>«Автоматизация»</b> → <b>+</b> → <b>«Время суток»</b> → 22:00, «Ежедневно» → выбери{" "}
        <b>«Запускать сразу»</b> (иначе iPhone будет каждый раз спрашивать) → «Далее» → твоя команда.
      </Step>

      <details className="text-muted-foreground">
        <summary className="cursor-pointer font-medium text-foreground select-none">
          Потом: активные калории, сон и тренировки
        </summary>
        <div className="mt-2 flex flex-col gap-2">
          <p>
            Добавь ещё «Найти образцы здоровья» и поле в JSON с нужным ключом: <Kbd>activeCalories</Kbd> — тип «Активная
            энергия», сегодня, группировать по дню; <Kbd>sleepMinutes</Kbd> — тип «Анализ сна» (сложнее: фазы сна нужно
            отделить от «В кровати», можно начать без него). Поля, которых нет в запросе, на сайте не стираются, повторная
            отправка ничего не дублирует. Полный формат:
          </p>
          <pre className="overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs text-foreground">{EXAMPLE}</pre>
        </div>
      </details>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="flex gap-3">
      <span
        aria-hidden
        className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold tabular-nums"
      >
        {n}
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="font-medium">{title}</h3>
        <div className="text-muted-foreground">{children}</div>
      </div>
    </section>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs text-foreground">{children}</code>;
}

function Hint({ children }: { children: React.ReactNode }) {
  return <p className="mt-2 rounded-md bg-muted/60 px-2 py-1.5 text-xs">{children}</p>;
}
