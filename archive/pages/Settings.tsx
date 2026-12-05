import { AlertTriangle, Download, RotateCcw, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { TextField } from "../components/fields";
import { PageHeader } from "../components/layout";
import { formatPrecise } from "../components/money";
import { AmountField, Button, Card, CardHeader, Note, NumberField, Segmented, Select, Toggle } from "../components/ui";
import { BOOST_MAX_HOURS, CURRENCY_OPTIONS, DEFAULT_RATES, PARCELS } from "../lib/config";
import { buildBackup, buildCollectionsCsv, buildPortfolioCsv, collectionsFromCsv, downloadText } from "../lib/export";
import { parseAtto } from "../lib/money";
import { createDefaultState, useApp, type ThemeMode } from "../lib/store";

export default function SettingsPage() {
  const app = useApp();
  const { state, summary, patchSettings, patchCurrency, setRate, patchBoost, patchAtlasBucks, replaceState, importCollections, resetAll } = app;
  const { settings } = state;
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [presetText, setPresetText] = useState(settings.boostPresets.join(", "));

  // Keep the text in step when presets change elsewhere (import, reset, other tab).
  useEffect(() => {
    setPresetText((text) => {
      const parsed = text.split(/[,\s]+/).map(Number).filter((v) => Number.isFinite(v) && v >= 1);
      return parsed.join(",") === settings.boostPresets.join(",") ? text : settings.boostPresets.join(", ");
    });
  }, [settings.boostPresets]);

  const stamp = new Date().toISOString().slice(0, 10);

  const onImport = async (file: File) => {
    try {
      const text = await file.text();
      if (file.name.toLowerCase().endsWith(".csv")) {
        const records = collectionsFromCsv(text);
        if (!records.length) throw new Error("No collection rows found in that CSV.");
        importCollections(records);
        setMessage({ tone: "ok", text: `Imported ${records.length} collection rows (duplicates skipped).` });
      } else {
        const parsed = JSON.parse(text) as unknown;
        const candidate = typeof parsed === "object" && parsed !== null && "state" in parsed ? (parsed as { state: unknown }).state : parsed;
        if (typeof candidate !== "object" || candidate === null || !("portfolio" in candidate)) throw new Error("That file is not an Atlas Earth dashboard backup.");
        replaceState(candidate);
        setMessage({ tone: "ok", text: "Backup restored." });
      }
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Import failed." });
    }
  };

  const savePresets = (text: string) => {
    setPresetText(text);
    const values = text
      .split(/[,\s]+/)
      .map(Number)
      .filter((v) => Number.isFinite(v) && v >= 1 && v <= 10_000)
      .slice(0, 12);
    patchSettings({ boostPresets: [...new Set(values)] });
  };

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Configuration" title="Settings" description="Everything is stored in this browser only. No account and no server." />

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Appearance & currency" />
          <div className="space-y-4 p-5">
            <div>
              <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle">Theme</span>
              <div className="mt-1.5">
                <Segmented<ThemeMode>
                  value={settings.theme}
                  onChange={(theme) => patchSettings({ theme })}
                  options={[
                    { value: "dark", label: "Dark" },
                    { value: "light", label: "Light" },
                    { value: "system", label: "System" },
                  ]}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Select
                label="Display currency"
                value={settings.currency.code}
                onChange={(code) => {
                  const option = CURRENCY_OPTIONS.find((o) => o.code === code)!;
                  patchCurrency({ code, symbol: option.symbol, ...(code === "USD" ? { perUsd: 1 } : {}) });
                }}
                options={CURRENCY_OPTIONS.map((o) => ({ value: o.code, label: `${o.code} · ${o.label}` }))}
              />
              <NumberField
                label={`${settings.currency.code} per 1 USD`}
                value={settings.currency.perUsd}
                onChange={(perUsd) => patchCurrency({ perUsd })}
                min={0.0001}
                max={100_000}
                decimals={4}
              />
              <NumberField label="Readable decimals" value={settings.currency.decimals} onChange={(decimals) => patchCurrency({ decimals })} min={0} max={6} steppers />
            </div>
            <Note>Rent is paid in USD. Other currencies are a display conversion at the rate you enter; there is no live exchange-rate feed.</Note>
          </div>
        </Card>

        <Card>
          <CardHeader title="Calculation preferences" />
          <div className="space-y-4 p-5">
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Days in a month" value={settings.monthDays} onChange={(monthDays) => patchSettings({ monthDays })} min={28} max={31} steppers />
              <NumberField label="Days in a year" value={settings.yearDays} onChange={(yearDays) => patchSettings({ yearDays })} min={360} max={366} steppers />
            </div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[12.5px] text-fg">Live-updating estimates</p>
                <p className="text-[11px] text-muted">Tick accrual and timers while the app is open.</p>
              </div>
              <Toggle checked={settings.liveTicks} onChange={(liveTicks) => patchSettings({ liveTicks })} label="Live updates" />
            </div>
            <NumberField label="Update interval" value={settings.tickMs} onChange={(tickMs) => patchSettings({ tickMs })} min={250} max={10_000} step={250} suffix="ms" steppers />
            <Note>Money is calculated with exact integer arithmetic at 1e-18 USD resolution. Multipliers are exact to 0.001×.</Note>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Parcel rent rates"
            subtitle="USD per parcel per second. Defaults are the published Atlas Earth base rates."
            actions={
              <Button size="sm" icon={<RotateCcw className="size-3" />} onClick={() => PARCELS.forEach((p) => setRate(p.id, DEFAULT_RATES[p.id]))}>
                Defaults
              </Button>
            }
          />
          <div className="grid gap-3 p-5 sm:grid-cols-2">
            {PARCELS.map((parcel) => {
              const raw = state.portfolio.rates[parcel.id];
              const parsed = parseAtto(raw);
              const invalid = parsed === null || parsed < 0n;
              return (
                <AmountField
                  key={parcel.id}
                  label={parcel.label}
                  prefix="$"
                  value={raw}
                  onChange={(value) => setRate(parcel.id, value)}
                  hint={
                    invalid ? (
                      <span className="text-danger">Invalid — using default {DEFAULT_RATES[parcel.id]}</span>
                    ) : raw === DEFAULT_RATES[parcel.id] ? (
                      "default"
                    ) : (
                      <span className="text-warn">custom · default {DEFAULT_RATES[parcel.id]}</span>
                    )
                  }
                />
              );
            })}
          </div>
          <p className="border-t border-line px-5 py-3 font-mono text-[10.5px] text-subtle">Current base rent: {formatPrecise(summary.basePerSecond)}/s</p>
        </Card>

        <Card>
          <CardHeader title="Boost & parcel pricing" />
          <div className="space-y-4 p-5">
            <TextField label="Boost quick-pick multipliers" value={presetText} onChange={savePresets} placeholder="e.g. 2, 5, 10, 30" />
            <p className="-mt-2 text-[10.5px] text-subtle">Shortcuts in boost inputs. They are your own values, not official tiers.</p>
            <div className="grid grid-cols-2 gap-3">
              <NumberField
                label="Boost duration"
                value={state.boost.durationHours}
                onChange={(durationHours) => patchBoost((p) => ({ ...p, durationHours, refreshThresholdHours: Math.min(p.refreshThresholdHours, durationHours) }))}
                min={0.25}
                max={BOOST_MAX_HOURS}
                decimals={2}
                suffix="h"
              />
              <NumberField
                label="Refresh when left"
                value={state.boost.refreshThresholdHours}
                onChange={(refreshThresholdHours) => patchBoost({ refreshThresholdHours })}
                min={0}
                max={state.boost.durationHours}
                decimals={2}
                suffix="h"
              />
            </div>
            <NumberField label="Atlas Bucks per parcel" value={state.atlasBucks.pricePerParcel} onChange={(pricePerParcel) => patchAtlasBucks({ pricePerParcel })} max={1_000_000} decimals={2} />
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader title="Data" subtitle="Back up, move to another browser, or start over." />
        <div className="space-y-4 p-5">
          <div className="flex flex-wrap gap-2">
            <Button icon={<Download className="size-3.5" />} onClick={() => downloadText(`atlas-earth-backup-${stamp}.json`, "application/json", buildBackup(state))}>
              Full backup (JSON)
            </Button>
            <Button icon={<Download className="size-3.5" />} onClick={() => downloadText(`atlas-collections-${stamp}.csv`, "text/csv", buildCollectionsCsv(state))}>
              Collections (CSV)
            </Button>
            <Button icon={<Download className="size-3.5" />} onClick={() => downloadText(`atlas-portfolio-${stamp}.csv`, "text/csv", buildPortfolioCsv(state, summary))}>
              Portfolio (CSV)
            </Button>
            <Button icon={<Upload className="size-3.5" />} onClick={() => fileRef.current?.click()}>
              Import JSON / CSV
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,.csv,application/json,text/csv"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void onImport(file);
                event.target.value = "";
              }}
            />
          </div>
          {message ? <p className={message.tone === "ok" ? "text-[12px] text-accent" : "text-[12px] text-danger"}>{message.text}</p> : null}
          <p className="text-[11px] text-muted">A JSON backup replaces all current data. A collections CSV adds rows to your history.</p>

          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
            {confirmReset ? (
              <>
                <span className="flex items-center gap-1.5 text-[12px] text-danger">
                  <AlertTriangle className="size-3.5" /> Delete all parcels, history, ledger and settings? This cannot be undone.
                </span>
                <Button
                  variant="danger"
                  onClick={() => {
                    resetAll();
                    setPresetText(createDefaultState().settings.boostPresets.join(", "));
                    setConfirmReset(false);
                    setMessage({ tone: "ok", text: "All data reset." });
                  }}
                >
                  Yes, reset everything
                </Button>
                <Button variant="ghost" onClick={() => setConfirmReset(false)}>
                  Cancel
                </Button>
              </>
            ) : (
              <Button variant="danger" icon={<RotateCcw className="size-3.5" />} onClick={() => setConfirmReset(true)}>
                Reset application data
              </Button>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
