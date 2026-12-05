import { formatMultiplier } from "../lib/money";
import { useApp } from "../lib/store";
import { NumberField, Toggle, cx } from "./ui";

/** Shared boost inputs. The boost is only applied when the user turns it on. */
export function BoostControls({ showCoverage = true }: { showCoverage?: boolean }) {
  const { state, patchBoost } = useApp();
  const { boost } = state;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[12.5px] text-fg">Apply a rent boost</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
            Off means every estimate is base rent. Never assumed on.
          </p>
        </div>
        <Toggle checked={boost.enabled} onChange={(enabled) => patchBoost({ enabled })} label="Apply rent boost" />
      </div>

      <div className={cx("space-y-4 transition-opacity", !boost.enabled && "opacity-50")}>
        <NumberField
          label="Multiplier shown in game"
          value={boost.multiplier}
          onChange={(multiplier) => patchBoost({ multiplier })}
          min={1}
          max={10_000}
          step={1}
          decimals={2}
          suffix="×"
          steppers
          hint="Enter the boost multiplier Atlas Earth displays for your account. Tiers depend on parcel count and events."
        />
        {state.settings.boostPresets.length ? (
          <div className="flex flex-wrap gap-1.5">
            {state.settings.boostPresets.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => patchBoost({ multiplier: preset, enabled: true })}
                className={cx(
                  "rounded-md border px-2 py-1 font-mono text-[10.5px] transition-colors",
                  boost.enabled && boost.multiplier === preset
                    ? "border-transparent bg-fg text-canvas"
                    : "border-line text-muted hover:border-line-strong hover:text-fg",
                )}
              >
                {formatMultiplier(preset)}
              </button>
            ))}
          </div>
        ) : null}

        {showCoverage ? (
          <NumberField
            label="Boosted hours per day (model)"
            value={boost.hoursPerDay}
            onChange={(hoursPerDay) => patchBoost({ hoursPerDay })}
            min={0}
            max={24}
            step={1}
            decimals={2}
            suffix="h"
            steppers
            hint="24 h means you keep the boost refreshed around the clock. The Boost Manager can work this out from your schedule."
          />
        ) : null}
      </div>
    </div>
  );
}
