import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { CalorieView } from "@/lib/body-data";
import { formatNumber } from "@/lib/format";

const kg = (value: number) => formatNumber(Math.round(value * 10) / 10);
const kcal = (value: number) => formatNumber(Math.round(value));
const KIND_LABEL = { LOSE: "Похудение", GAIN: "Набор массы" } as const;

/**
 * Today's calorie budget for a body-weight goal: target + burned in workouts − eaten, the weight
 * trend, and how the target was worked out. Asks for the profile until it can count.
 */
export function CalorieCard({ view, profileHref }: { view: CalorieView; profileHref: string }) {
  const { goal, plan, weight, today } = view;
  return (
    <Card>
      <CardHeader className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="text-lg font-semibold">Калории сегодня</CardTitle>
          <Badge variant="secondary">{KIND_LABEL[goal.kind]}</Badge>
        </div>
        <CardDescription>
          Цель «{goal.title}»
          {weight && (
            <>
              {" "}
              · вес {kg(weight.trend)} кг в среднем за 7 дней
              {weight.weekAgo !== null && <WeekChange change={weight.trend - weight.weekAgo} />}
            </>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {plan ? (
          <Budget target={plan.target} burned={today.burned} eaten={today.eaten} />
        ) : (
          <Missing view={view} profileHref={profileHref} />
        )}

        {plan?.tooFast && (
          <Alert>
            <TriangleAlert />
            <AlertDescription>
              К концу плана нужно {goal.kind === "LOSE" ? "сбрасывать" : "набирать"} {kg(plan.neededRate)} кг в неделю — быстрее
              безопасного темпа. Норма рассчитана на {kg(plan.plannedRate)} кг в неделю: так цель может не успеть к сроку, её
              можно поправить{" "}
              <Link href={`/goals/${goal.id}`} className="underline underline-offset-2">
                на странице цели
              </Link>
              .
            </AlertDescription>
          </Alert>
        )}

        {plan && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            {plan.reached
              ? `Цель достигнута — норма на поддержание веса, ${kcal(plan.maintenance)} ккал.`
              : `Расход без тренировок ≈ ${kcal(plan.maintenance)} ккал в день, норма на ${kcal(Math.abs(plan.maintenance - plan.target))} ${
                  goal.kind === "LOSE" ? "меньше" : "больше"
                } — это ≈ ${kg(plan.plannedRate)} кг в неделю.`}{" "}
            Белок {plan.protein[0]}–{plan.protein[1]} г в день. Тренировки с указанными калориями добавляются к норме. Оценка по
            формуле Миффлина–Сан Жеора, пересчитывается с весом; это не медицинская рекомендация.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function WeekChange({ change }: { change: number }) {
  const rounded = Math.round(change * 10) / 10;
  if (rounded === 0) return <>, за неделю без изменений</>;
  return (
    <>
      , {rounded > 0 ? "+" : "−"}
      {formatNumber(Math.abs(rounded))} за неделю
    </>
  );
}

function Budget({ target, burned, eaten }: { target: number; burned: number; eaten: number | null }) {
  const budget = target + burned;
  const left = budget - (eaten ?? 0);
  const share = Math.min((eaten ?? 0) / budget, 1);
  return (
    <div className="flex flex-col gap-2">
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-3xl font-semibold tracking-tight tabular-nums">{kcal(Math.abs(left))}</span>
        <span className="text-muted-foreground">{left >= 0 ? "ккал осталось" : "ккал сверх нормы"}</span>
      </p>
      <div
        className="h-2 overflow-hidden rounded-full bg-muted"
        role="meter"
        aria-label="Съедено от нормы"
        aria-valuemin={0}
        aria-valuemax={budget}
        aria-valuenow={eaten ?? 0}
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${share * 100}%` }} />
      </div>
      <dl className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <div className="flex gap-1">
          <dt className="text-muted-foreground">Норма</dt>
          <dd className="tabular-nums">{kcal(target)}</dd>
        </div>
        <div className="flex gap-1">
          <dt className="text-muted-foreground">Тренировки</dt>
          <dd className="tabular-nums">+{kcal(burned)}</dd>
        </div>
        <div className="flex gap-1">
          <dt className="text-muted-foreground">Съедено</dt>
          <dd className="tabular-nums">{eaten === null ? "не внесено" : kcal(eaten)}</dd>
        </div>
      </dl>
    </div>
  );
}

function Missing({ view, profileHref }: { view: CalorieView; profileHref: string }) {
  if (view.missing === "age") {
    return (
      <p className="text-sm text-muted-foreground">
        Норму калорий для младше 18 лет не считаем: в этом возрасте питание лучше обсуждать с врачом.
      </p>
    );
  }
  if (view.missing === "weight") {
    return <p className="text-sm text-muted-foreground">Внеси вес в дневник — по нему посчитаю дневную норму.</p>;
  }
  return (
    <p className="text-sm text-muted-foreground">
      Чтобы посчитать дневную норму,{" "}
      <Link href={profileHref} className="text-foreground underline underline-offset-2">
        укажи рост, год рождения, пол и активность
      </Link>
      .
    </p>
  );
}
