import { passportStatus } from "../lib/calc";
import { formatCount } from "../lib/money";
import { useApp } from "../lib/store";
import { NumberField } from "./ui";

/** Badge count input. The bonus tier comes from the shared passport utility in calc.ts. */
export function BadgeField() {
  const { state, patchBonus } = useApp();
  const bonus = state.portfolio.bonus;
  const status = passportStatus(bonus);

  return (
    <NumberField
      label="Location badges owned"
      value={bonus.badges}
      onChange={(badges) => patchBonus({ badges })}
      max={1_000_000}
      steppers
      hint={
        <>
          <span className={status.percent > 0 ? "text-accent" : undefined}>+{status.percent}% rent bonus</span>
          {status.next
            ? ` · +${status.next.percent}% at ${formatCount(status.next.minBadges)} badge${status.next.minBadges === 1 ? "" : "s"}`
            : " · top tier"}
        </>
      }
    />
  );
}
