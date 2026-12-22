import { useMemo, useRef, useState } from "react";
import "./App.css";
import "./raceDay.css";
import RaceDay from "./RaceDay";
import { calculateMileRecovery, milePositions, calculatePace, formatSeconds, generateSplits, KM_PER_MILE, parseTimeInput } from "./paceMath";

import { RACE_PRESETS, matchingPresetKilometers } from "./distancePresets";

const RECOVERY_DEFAULTS = { distanceDone: "0.25", totalDistance: "1", currentPace: "10:15", goalPace: "9:00" };
const SOLVE_OPTIONS = [
  { value: "time", label: "Finish time" },
  { value: "pace", label: "Pace" },
  { value: "distance", label: "Distance" },
];

function CalculatorInput(props) {
  const selectOnFirstClick = useRef(false);

  return <input {...props}
    onFocus={(event) => {
      selectOnFirstClick.current = true;
      event.currentTarget.select();
    }}
    onClick={(event) => {
      // iOS places the caret after focus; select again after the initial tap.
      // Later taps retain normal caret placement.
      if (selectOnFirstClick.current) {
        event.currentTarget.select();
        selectOnFirstClick.current = false;
      }
    }}
    onBlur={() => { selectOnFirstClick.current = false; }}
  />;
}

function Field({ label, hint, children }) {
  return (
    <label className="field">
      <span className="field-label">{label}{hint && <span className="field-hint">{hint}</span>}</span>
      {children}
    </label>
  );
}

function TimeField({ label, hint, value, onChange, disabled = false, includeHours = false, readOnly = false }) {
  const units = includeHours ? ["hours", "minutes", "seconds"] : ["minutes", "seconds"];
  const rawParts = value ? value.split(":") : [];
  const parts = includeHours && rawParts.length === 2
    ? ["0", ...rawParts]
    : !includeHours && rawParts.length === 3
      ? [String(Number(rawParts[0]) * 60 + Number(rawParts[1])), rawParts[2]]
      : rawParts;

  const updatePart = (index, nextValue) => {
    if (!/^\d*$/.test(nextValue)) return;
    const next = units.map((_, i) => parts[i] ?? "");
    next[index] = nextValue;
    onChange({ target: { value: next.join(":") } });
  };

  return (
    <fieldset className="field time-field" disabled={disabled}>
      <legend className="field-label">{label}{hint && <span className="field-hint">{hint}</span>}</legend>
      {disabled ? <div className="time-calculated">Calculated</div> : (
        <div className="time-parts">
          {units.map((unit, index) => (
            <label className="time-part" key={unit}>
              <span>{unit === "hours" ? "hr" : unit === "minutes" ? "min" : "sec"}</span>
              <CalculatorInput className="time-input" type="text" inputMode="numeric"
                aria-label={`${label} ${unit}`} placeholder="00" readOnly={readOnly}
                maxLength={unit === "seconds" || (includeHours && unit === "minutes") ? 2 : undefined}
                value={parts[index] ?? ""} onChange={(event) => updatePart(index, event.target.value)} />
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}

function TimeHint() {
  return <p className="format-hint">Enter minutes and seconds separately. For 8:50, enter 8 min and 50 sec.</p>;
}

function Summary({ label, value }) {
  return <div className="summary-item"><span>{label}</span><strong>{value}</strong></div>;
}

function EmptyResult({ text }) {
  return <div className="empty-result"><span aria-hidden="true">⏱</span><p>{text}</p></div>;
}

function MileRecovery({ raceSplit }) {
  const distance = raceSplit?.splitDistance ?? 1;
  const [step, setStep] = useState("quarters");
  const options = milePositions(step, distance);
  const [position, setPosition] = useState(() => milePositions("quarters", distance)[0] ?? 0);
  const [current, setCurrent] = useState(raceSplit?.values.currentPace ?? RECOVERY_DEFAULTS.currentPace);
  const [goal, setGoal] = useState(RECOVERY_DEFAULTS.goalPace);
  const [calculated, setCalculated] = useState(false);
  const update = (setter) => (event) => {
    setter(event.target.value);
    setCalculated(false);
  };
  const changeStep = (event) => {
    const next = event.target.value;
    const choices = milePositions(next, distance);
    setStep(next);
    setPosition(choices.includes(position) ? position : (choices[0] ?? 0));
    setCalculated(false);
  };
  const goalPace = raceSplit?.splitPace ?? parseTimeInput(goal);
  const result = calculated
    ? calculateMileRecovery({ distance, position, currentPace: parseTimeInput(current), goalPace })
    : null;

  return <>
    <p className="race-note">{raceSplit ? raceSplit.label + " · " : ""}Target: {raceSplit?.partial ? "race finish (" + distance.toFixed(3) + " mi split)" : "next mile marker (1 mi split)"}</p>
    <div className="two-column-fields">
      <Field label="Position in this split">
        <select className="number-input recovery-select" value={position} onChange={(event) => { setPosition(Number(event.target.value)); setCalculated(false); }}>
          <option value={0}>At split start</option>
          {options.map((choice) => <option key={choice} value={choice}>{choice.toFixed(2)} mi</option>)}
        </select>
      </Field>
      <Field label="Position increments">
        <select className="number-input recovery-select" value={step} onChange={changeStep}>
          <option value="quarters">0.25 mi (quarters)</option>
          <option value="fine">0.15 mi</option>
        </select>
      </Field>
      <TimeField label="Current split avg pace" value={current} onChange={update(setCurrent)} />
      <TimeField label="Split goal pace" value={raceSplit?.values.goalPace ?? goal} readOnly={Boolean(raceSplit)} onChange={update(setGoal)} />
    </div>
    <p className="format-hint">Use your average for this split, including the stop, not your race average.</p>
    <button className="primary-button" onClick={() => setCalculated(true)}>Find my split catch-up pace</button>
    <div className={`result-panel ${result?.error ? "result-panel-error" : ""}`} aria-live="polite">
      {!result && <EmptyResult text="Your needed pace to the marker will appear here" />}
      {result?.error && <p className="error-message">{result.error}</p>}
      {result && !result.error && <div className="result-content">
        <p className="eyebrow">Run the remaining {result.remaining < 0.01 ? result.remaining.toFixed(3) : result.remaining.toFixed(2)} mi at</p>
        <p className="hero-result">{result.neededPace < 1 ? "<0:01" : formatSeconds(result.neededPace)}</p>
        <p className="result-unit">per mile</p>
        <div className="summary-grid"><Summary label="Split elapsed" value={formatSeconds(result.elapsed)} /><Summary label="Split target" value={formatSeconds(result.target)} /></div>
        {result.neededPace < goalPace && <p className="recovery-note">Faster than goal. Don’t force the pace after a stop.</p>}
      </div>}
    </div>
  </>;
}

function RecoveryCalculator({ raceSplit, onReturnToRace }) {
  const [mode, setMode] = useState(raceSplit ? "race" : "mile");
  const [values, setValues] = useState(raceSplit?.values ?? RECOVERY_DEFAULTS);
  const [calculated, setCalculated] = useState(false);

  const update = (key, value) => {
    setValues((current) => ({ ...current, [key]: value }));
    setCalculated(false);
  };

  const distanceDone = Number(values.distanceDone);
  const totalDistance = raceSplit?.distance ?? Number(values.totalDistance);
  const currentPace = parseTimeInput(values.currentPace);
  const goalPace = parseTimeInput(values.goalPace);
  let result = null;
  let error = null;

  if (calculated) {
    const remaining = totalDistance - distanceDone;
    if (!Number.isFinite(distanceDone) || !Number.isFinite(totalDistance)) {
      error = "Check your distance values.";
    } else if (distanceDone < 0 || remaining <= 0) {
      error = "Miles run must be less than total distance.";
    } else if (currentPace === null || goalPace === null || currentPace <= 0 || goalPace <= 0) {
      error = "Check your pace format.";
    } else {
      const timeSpentSeconds = distanceDone * currentPace;
      const totalAllowedSeconds = raceSplit?.goalSeconds ?? totalDistance * goalPace;
      const timeRemainingSeconds = totalAllowedSeconds - timeSpentSeconds;
      if (timeRemainingSeconds <= 0) {
        error = "Not possible — you’ve already exceeded your goal time.";
      } else {
        const neededPace = timeRemainingSeconds / remaining;
        result = { neededPace, remaining, timeSpentSeconds, totalAllowedSeconds, fasterThanGoal: neededPace < goalPace };
      }
    }
  }

  return (
    <section className="calculator-card" aria-labelledby="page-title">
      {raceSplit && <div className="race-context"><p className="race-note">{raceSplit.label} target: {raceSplit.values.goalPace}/mi · Locked finish goal {formatSeconds(raceSplit.goalSeconds)}. Replace the prefilled average with your actual watch pace if it differs.</p><button className="secondary-button" onClick={onReturnToRace}>Back to race plan</button></div>}
      <div className="segmented-control recovery-scope" role="group" aria-label="Recovery target">
        <button className={mode === "mile" ? "active" : ""} aria-pressed={mode === "mile"} onClick={() => setMode("mile")}>Current mile</button>
        <button className={mode === "race" ? "active" : ""} aria-pressed={mode === "race"} onClick={() => setMode("race")}>Whole race</button>
      </div>
      <div hidden={mode !== "mile"}><MileRecovery raceSplit={raceSplit} /></div>
      <div hidden={mode !== "race"}>
      <div className="two-column-fields">
        <Field label="Miles run so far"><CalculatorInput className="number-input" type="number" inputMode="decimal" min="0" step="0.01" value={values.distanceDone} onChange={(event) => update("distanceDone", event.target.value)} /></Field>
        <Field label="Total race miles"><CalculatorInput className="number-input" type="number" inputMode="decimal" min="0" step="0.01" readOnly={Boolean(raceSplit)} value={values.totalDistance} onChange={(event) => update("totalDistance", event.target.value)} /></Field>
        <TimeField label="Current avg pace" value={values.currentPace} onChange={(event) => update("currentPace", event.target.value)} />
        <TimeField label="Goal pace" value={values.goalPace} readOnly={Boolean(raceSplit)} onChange={(event) => update("goalPace", event.target.value)} />
      </div>
      <TimeHint />
      <button className="primary-button" onClick={() => setCalculated(true)}>Find my catch-up pace</button>

      <div className={`result-panel ${error ? "result-panel-error" : ""}`} aria-live="polite">
        {!calculated && <EmptyResult text="Your needed pace will appear here" />}
        {calculated && error && <p className="error-message">{error}</p>}
        {result && (
          <div className="result-content">
            <p className="eyebrow">Run your next {result.remaining.toFixed(2)} mi at</p>
            <p className={`hero-result ${result.fasterThanGoal ? "hero-result-green" : ""}`}>{formatSeconds(result.neededPace)}</p>
            <p className="result-unit">per mile</p>
            <div className="summary-grid">
              <Summary label="Time banked" value={formatSeconds(result.timeSpentSeconds)} />
              <Summary label="Total allowed" value={formatSeconds(result.totalAllowedSeconds)} />
            </div>
            {result.fasterThanGoal && <p className="recovery-note">↑ Faster than goal — ease into it gradually</p>}
          </div>
        )}
      </div>
      </div>
    </section>
  );
}

function PaceCalculator() {
  const [solveFor, setSolveFor] = useState("time");
  const [unit, setUnit] = useState("mi");
  const [distance, setDistance] = useState("10");
  const [time, setTime] = useState("");
  const [pace, setPace] = useState("8:00");
  const [result, setResult] = useState(null);
  const [presetKilometers, setPresetKilometers] = useState(null);
  const selectedPreset = solveFor === "distance"
    ? null
    : presetKilometers;
  const unitName = unit === "mi" ? "mile" : "kilometer";
  const unitAbbreviation = unit === "mi" ? "mi" : "km";
  const resultLabel = SOLVE_OPTIONS.find((option) => option.value === solveFor)?.label;
  const splits = useMemo(() => result && !result.error ? generateSplits(result.distance, result.paceSeconds) : [], [result]);

  const update = (setter) => (event) => {
    setter(event.target.value);
    setResult(null);
  };

  const changeSolveFor = (next) => {
    setSolveFor(next);
    if (next === "distance") setPresetKilometers(null);
    setResult(null);
  };

  const changeUnit = (nextUnit) => {
    if (nextUnit === unit) return;
    const toKilometers = nextUnit === "km";
    const distanceValue = presetKilometers === null
      ? Number(distance)
      : (toKilometers ? presetKilometers : presetKilometers / KM_PER_MILE);
    const paceValue = parseTimeInput(pace);
    if (Number.isFinite(distanceValue) && distanceValue > 0) {
      const convertedDistance = presetKilometers === null
        ? (toKilometers ? distanceValue * KM_PER_MILE : distanceValue / KM_PER_MILE)
        : distanceValue;
      setDistance(convertedDistance.toFixed(2).replace(/\.00$/, ""));
    }
    if (paceValue !== null && paceValue > 0) {
      setPace(formatSeconds(toKilometers ? paceValue / KM_PER_MILE : paceValue * KM_PER_MILE));
    }
    setUnit(nextUnit);
    setResult(null);
  };

  const applyPreset = (kilometers) => {
    const converted = unit === "km" ? kilometers : kilometers / KM_PER_MILE;
    setDistance(converted.toFixed(converted < 10 ? 2 : 1).replace(/\.0+$/, ""));
    setPresetKilometers(kilometers);
    setResult(null);
  };

  const updateDistance = (event) => {
    setDistance(event.target.value);
    setPresetKilometers(matchingPresetKilometers(event.target.value, unit));
    setResult(null);
  };

  const calculate = () => {
    setResult(calculatePace({
      solveFor,
      distance: presetKilometers === null
        ? Number(distance)
        : (unit === "km" ? presetKilometers : presetKilometers / KM_PER_MILE),
      timeSeconds: parseTimeInput(time),
      paceSeconds: parseTimeInput(pace),
    }));
  };

  const reset = () => {
    setSolveFor("time");
    setUnit("mi");
    setDistance("10");
    setTime("");
    setPace("8:00");
    setPresetKilometers(null);
    setResult(null);
  };

  return (
    <section className="calculator-card pace-card" aria-labelledby="page-title">
      <div className="section-heading">
        <p className="eyebrow">Choose what you want to find</p>
        <div className="segmented-control" role="group" aria-label="Solve for">
          {SOLVE_OPTIONS.map((option) => <button key={option.value} className={solveFor === option.value ? "active" : ""} onClick={() => changeSolveFor(option.value)}>{option.label}</button>)}
        </div>
      </div>

      <div className="unit-row">
        <span className="field-label">Units</span>
        <div className="unit-toggle" role="group" aria-label="Distance unit">
          <button className={unit === "mi" ? "active" : ""} onClick={() => changeUnit("mi")}>Miles</button>
          <button className={unit === "km" ? "active" : ""} onClick={() => changeUnit("km")}>Kilometers</button>
        </div>
      </div>

      <div className="preset-row" role="group" aria-label="Race distance presets">
        {RACE_PRESETS.map((preset) => <button key={preset.label}
          aria-pressed={selectedPreset === preset.kilometers}
          disabled={solveFor === "distance"}
          onClick={() => applyPreset(preset.kilometers)}>{preset.label}</button>)}
      </div>

      <div className="calculator-fields">
        <Field label="Distance" hint={unitAbbreviation}><CalculatorInput className="number-input" type="number" inputMode="decimal" min="0" step="0.01" value={solveFor === "distance" ? "" : distance} disabled={solveFor === "distance"} placeholder={solveFor === "distance" ? "Calculated" : "10"} onChange={updateDistance} /></Field>
        <TimeField label="Finish time" includeHours value={solveFor === "time" ? "" : time} disabled={solveFor === "time"} onChange={update(setTime)} />
        <TimeField label="Pace" hint={`per ${unitName}`} value={solveFor === "pace" ? "" : pace} disabled={solveFor === "pace"} onChange={update(setPace)} />
      </div>
      <TimeHint />

      <div className="button-row">
        <button className="primary-button" onClick={calculate}>Calculate {resultLabel}</button>
        <button className="secondary-button" onClick={reset}>Reset</button>
      </div>

      <div className={`result-panel pace-result-panel ${result?.error ? "result-panel-error" : ""}`} aria-live="polite">
        {!result && <EmptyResult text="Your result and splits will appear here" />}
        {result?.error && <p className="error-message">{result.error}</p>}
        {result && !result.error && (
          <div className="result-content">
            <p className="eyebrow">{resultLabel}</p>
            <p className="hero-result">{solveFor === "distance" ? result.distance.toFixed(2).replace(/\.00$/, "") : formatSeconds(solveFor === "time" ? result.timeSeconds : result.paceSeconds)}</p>
            <p className="result-unit">{solveFor === "distance" ? unitAbbreviation : solveFor === "pace" ? `per ${unitName}` : `${result.distance.toFixed(2).replace(/\.00$/, "")} ${unitAbbreviation}`}</p>
            <div className="summary-grid three-columns">
              <Summary label="Distance" value={`${result.distance.toFixed(2).replace(/\.00$/, "")} ${unitAbbreviation}`} />
              <Summary label="Finish" value={formatSeconds(result.timeSeconds)} />
              <Summary label="Pace" value={`${formatSeconds(result.paceSeconds)}/${unitAbbreviation}`} />
            </div>
          </div>
        )}
      </div>

      {splits.length > 0 && (
        <div className="splits-section">
          <div className="splits-heading"><div><p className="eyebrow">Even splits</p><h2>Every {unitName}</h2></div><span>{splits.length} splits</span></div>
          <div className="splits-table-wrap">
            <table className="splits-table">
              <thead><tr><th>{unitAbbreviation}</th><th>Split</th><th>Elapsed</th></tr></thead>
              <tbody>{splits.map((split) => <tr key={split.marker}><td>{split.marker.toFixed(split.segmentDistance < 1 ? 2 : 0)}</td><td>{formatSeconds(split.splitSeconds)}</td><td>{formatSeconds(split.elapsedSeconds)}</td></tr>)}</tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState(() => new URLSearchParams(window.location.search).get("mode") === "race" ? "race" : "recovery");
  const [raceSplit, setRaceSplit] = useState(null);

  const loadRaceSplit = (row, race) => {
    const pace = formatSeconds(row.pace);
    setRaceSplit({
      id: row.number,
      label: row.miles < 0.999999 ? "Finish split" : `Mile ${row.number}`,
      splitDistance: row.miles,
      splitPace: row.pace,
      partial: row.miles < 0.999999,
      goalSeconds: race.goalSeconds,
      distance: race.distance,
      values: {
        distanceDone: String(row.start),
        totalDistance: String(Number(race.distance.toFixed(3))),
        currentPace: pace,
        goalPace: pace,
      },
    });
    setActiveTab("recovery");
    window.scrollTo(0, 0);
  };

  return (
    <main className="app-shell">
      <header className="app-header">
        <p className="brand-kicker">◈ Race pace tools</p>
        <h1 id="page-title">{activeTab === "race" ? <>RACE<br /><span>DAY</span></> : activeTab === "recovery" ? <>GET BACK<br /><span>ON PACE</span></> : <>PACE<br /><span>CALCULATOR</span></>}</h1>
        <p>{activeTab === "race" ? "Lock your goal and take it mile by mile." : activeTab === "recovery" ? "Slowed down? Find your catch-up pace." : "Plan your pace, finish time, and splits."}</p>
      </header>
      <nav className="tool-tabs" aria-label="Pace tools">
        <button aria-pressed={activeTab === "recovery"} className={activeTab === "recovery" ? "active" : ""} onClick={() => { setRaceSplit(null); setActiveTab("recovery"); }}>Back on Pace</button>
        <button aria-pressed={activeTab === "calculator"} className={activeTab === "calculator" ? "active" : ""} onClick={() => setActiveTab("calculator")}>Pace Calculator</button>
        <button aria-pressed={activeTab === "race"} className={activeTab === "race" ? "active" : ""} onClick={() => setActiveTab("race")}>Race Day</button>
      </nav>
      {activeTab === "race"
        ? <RaceDay goalDefault={RECOVERY_DEFAULTS.goalPace} onUseSplit={loadRaceSplit} CalculatorInput={CalculatorInput} TimeField={TimeField} Summary={Summary} />
        : activeTab === "recovery"
          ? <RecoveryCalculator key={raceSplit?.id ?? "default"} raceSplit={raceSplit} onReturnToRace={() => setActiveTab("race")} />
          : <PaceCalculator />}
      <footer>No math. Just run.</footer>
    </main>
  );
}
