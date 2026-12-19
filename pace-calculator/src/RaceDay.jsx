import { useState } from "react";
import { formatSeconds } from "./paceMath.js";
import { distanceForPreset, newRacePlan, planRace, RACE_DISTANCES, readRacePlan, STORAGE_KEY, withPaceGroup, withSplitPace } from "./racePlan.js";

const EMPTY_GROUP = { from: "", to: "", pace: "" };

function milesText(value) {
  return Number(value.toFixed(3)).toString();
}

function deltaText(delta) {
  if (Math.abs(delta) < 0.00001) return "On target";
  const amount = Math.abs(delta);
  return `${amount < 1 ? `${amount.toFixed(2)} sec` : formatSeconds(amount)} ${delta > 0 ? "over" : "under"} goal`;
}

function splitLabel(row) {
  return row.miles < 0.999999 ? `Finish · ${milesText(row.miles)} mi` : `Mile ${row.number}`;
}

export default function RaceDay({ goalDefault, onUseSplit, CalculatorInput, TimeField, Summary }) {
  const [plan, setPlan] = useState(() => {
    const fallback = newRacePlan(goalDefault);
    try { return readRacePlan(window.localStorage, fallback); } catch { return fallback; }
  });
  const [group, setGroup] = useState(EMPTY_GROUP);
  const [groupIndex, setGroupIndex] = useState(null);
  const [split, setSplit] = useState(null);
  const [splitPace, setSplitPace] = useState("");
  const [message, setMessage] = useState("");
  const [alert, setAlert] = useState("");
  const current = planRace(plan);
  const editingGroup = groupIndex !== null || Object.values(group).some(Boolean);
  const candidate = split !== null ? withSplitPace(plan, split, splitPace) : editingGroup ? withPaceGroup(plan, group, groupIndex) : null;
  const display = candidate?.plan ? planRace(candidate.plan) : current;
  const canLock = !editingGroup && split === null && Boolean(current.canLock);

  const save = (next, messageText = "", requireStorage = false) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      setAlert("This browser could not save the plan. Enable local storage before locking it.");
      if (requireStorage) return false;
      setPlan(next);
      return false;
    }
    setPlan(next);
    setAlert("");
    setMessage(messageText);
    return true;
  };
  const update = (fields) => save({ ...plan, ...fields });
  const updateDistance = (event) => update({ distance: event.target.value, preset: "" });
  const changePreset = (preset) => update({ preset, distance: milesText(distanceForPreset(preset)) });
  const closeDraft = () => { setSplit(null); setSplitPace(""); setGroup(EMPTY_GROUP); setGroupIndex(null); setAlert(""); };
  const applyDraft = () => {
    if (!candidate?.plan || display.error) { setAlert(candidate?.error ?? display.error); return; }
    save(candidate.plan, "Pace updated.");
    setSplit(null);
    setSplitPace("");
    setGroup(EMPTY_GROUP);
    setGroupIndex(null);
  };
  const editGroup = (i) => {
    const item = plan.groups[i];
    closeDraft();
    setGroupIndex(i);
    setGroup({ ...item, pace: formatSeconds(item.pace) });
    document.getElementById("race-group-start")?.focus();
  };
  const chooseSplit = (row) => {
    if (plan.locked) {
      onUseSplit(row, current);
      return;
    }
    closeDraft();
    setSplit(row.number);
    setSplitPace(formatSeconds(row.pace));
  };
  const resetSplit = () => {
    const splits = { ...plan.splits };
    delete splits[split];
    closeDraft();
    save({ ...plan, splits }, "Split returned to its group or even pace.");
  };
  const lock = () => {
    if (canLock) save({ ...plan, locked: true }, "Race goal locked on this device.", true);
  };

  return (
    <section className="calculator-card race-card" aria-labelledby="race-heading">
      <div className="race-topline">
        <h2 id="race-heading">{plan.locked ? "Your locked plan" : "Build your race plan"}</h2>
        {plan.locked && <button className="secondary-button" onClick={() => save({ ...plan, locked: false }, "Plan unlocked for editing.", true)}>Unlock to edit</button>}
      </div>
      <p className="race-note">{plan.locked ? "Tap a mile to load its goal into Back on Pace." : "Start with even splits. Change a range of miles or one split, then lock your goal."}</p>
      {!plan.locked && <>
        <div className="preset-row" aria-label="Race Day distances">
          {Object.keys(RACE_DISTANCES).map((name) => <button key={name} className={plan.preset === name ? "active" : ""} aria-pressed={plan.preset === name} onClick={() => changePreset(name)}>{name}</button>)}
        </div>
        <label className="field">
          <span className="field-label">Race distance (miles)</span>
          <CalculatorInput className="number-input" type="number" inputMode="decimal" min="0.01" max="500" step="any" value={plan.distance} onChange={updateDistance} />
        </label>
        <div className="segmented-control race-goal-control" role="group" aria-label="Race goal type">
          <button className={plan.mode === "pace" ? "active" : ""} aria-pressed={plan.mode === "pace"} onClick={() => plan.mode !== "pace" && update({ mode: "pace", pace: current.goalPace ? formatSeconds(current.goalPace) : plan.pace })}>Goal pace</button>
          <button className={plan.mode === "finish" ? "active" : ""} aria-pressed={plan.mode === "finish"} onClick={() => plan.mode !== "finish" && update({ mode: "finish", finish: current.goalSeconds ? formatSeconds(current.goalSeconds) : plan.finish })}>Finish time</button>
        </div>
        {plan.mode === "pace"
          ? <TimeField label="Race goal pace" hint="per mile" value={plan.pace} onChange={(event) => update({ pace: event.target.value })} />
          : <TimeField label="Race goal finish time" includeHours value={plan.finish} onChange={(event) => update({ finish: event.target.value })} />}
        <div className="race-pace-groups">
          <h3>Pace groups</h3>
          <p className="race-note">For example, splits 1–5 at one pace, then 6 through the finish at another. A final partial mile uses its actual distance. Individual split edits override their group.</p>
          <div className="race-group-grid">
            <label className="field"><span className="field-label">First split</span><CalculatorInput id="race-group-start" className="number-input" type="number" inputMode="numeric" min="1" max={current.rows?.length} value={group.from} onChange={(event) => { setSplit(null); setGroup({ ...group, from: event.target.value }); }} /></label>
            <label className="field"><span className="field-label">Last split</span><CalculatorInput className="number-input" type="number" inputMode="numeric" min="1" max={current.rows?.length} value={group.to} onChange={(event) => { setSplit(null); setGroup({ ...group, to: event.target.value }); }} /></label>
            <TimeField label="Group pace" hint="per mile" value={group.pace} onChange={(event) => { setSplit(null); setGroup({ ...group, pace: event.target.value }); }} />
          </div>
          <div className="race-actions">
            <button className="secondary-button" disabled={split !== null || !candidate?.plan || Boolean(display.error)} onClick={applyDraft}>{groupIndex === null ? "Add group" : "Save group"}</button>
            {editingGroup && <button className="secondary-button" onClick={closeDraft}>Cancel group</button>}
          </div>
          {plan.groups.map((item, index) => <div className="race-group-item" key={item.from}>
            <span>Splits {item.from}–{item.to} <strong>{formatSeconds(item.pace)}/mi</strong></span>
            <button className="secondary-button" onClick={() => editGroup(index)} aria-label={`Edit group ${item.from} to ${item.to}`}>Edit</button>
            <button className="secondary-button" onClick={() => { closeDraft(); update({ groups: plan.groups.filter((_, i) => i !== index) }); }} aria-label={`Remove group ${item.from} to ${item.to}`}>Remove</button>
          </div>)}
        </div>
        {current.error && plan.groups.length + Object.keys(plan.splits).length > 0 && <button className="secondary-button" onClick={() => { closeDraft(); update({ groups: [], splits: {}, balanced: false }); }}>Clear split edits</button>}
      </>}
      <div className="race-totals" aria-live="polite">
        {(alert || display.error || candidate?.error) && <p className="race-error">{alert || display.error || candidate?.error}</p>}
        {!display.error && <>
          <div className="summary-grid three-columns">
            <Summary label="Distance" value={`${milesText(display.distance)} mi`} />
            <Summary label="Goal finish" value={formatSeconds(display.goalSeconds)} />
            <Summary label={candidate?.plan ? "Draft finish" : "Projected finish"} value={formatSeconds(display.projected)} />
          </div>
          <p className={`race-delta ${display.delta > 0.00001 ? "race-error" : ""}`}>{deltaText(display.delta)} · Goal average {formatSeconds(display.goalPace)}/mi</p>
          {!plan.locked && <div className="race-actions">
            <button className="secondary-button" disabled={editingGroup || split !== null || (!current.canBalance && !plan.balanced)} aria-pressed={plan.balanced} onClick={() => update({ balanced: !plan.balanced })}>
              {plan.balanced ? "Use even pace for unedited miles" : "Balance unedited miles"}
            </button>
          </div>}
          {!plan.locked && plan.balanced && !display.useBalance && <p className="race-note">The unedited miles cannot make up the difference. Change a group or split.</p>}
          {!plan.locked && <button className="primary-button race-lock" disabled={!canLock} onClick={lock}>Lock race goal</button>}
          {!plan.locked && !canLock && <p className="race-note">{candidate ? "Save or cancel the draft before locking." : "The projected finish must match the goal to the displayed second without going over. Adjust a split or balance unedited miles."}</p>}
        </>}
        {message && <p role="status" className="race-note">{message}</p>}
      </div>
      {display.rows && <div className="race-splits">
        <div className="race-topline"><h3>Mile targets</h3><span>{display.rows.length} splits</span></div>
        <ul className="race-split-list">
          {display.rows.map((row) => <li key={row.number}>
            <button className="race-split-button" aria-expanded={plan.locked ? undefined : split === row.number} onClick={() => chooseSplit(row)}>
              <span><strong>{splitLabel(row)}</strong><small>{formatSeconds(row.elapsed)} elapsed{row.custom ? " · edited" : ""}</small></span>
              <span><strong>{formatSeconds(row.pace)}/mi</strong><small>{plan.locked ? "Load pace ›" : "Edit ›"}</small></span>
            </button>
            {!plan.locked && split === row.number && <div className="race-split-editor">
              <TimeField label={`Split ${row.number} pace`} hint="per mile" value={splitPace} onChange={(event) => setSplitPace(event.target.value)} />
              {candidate?.plan && !display.error && <p className={`race-delta ${display.delta > 0.00001 ? "race-error" : ""}`}>Draft finish {formatSeconds(display.projected)} · {deltaText(display.delta)}</p>}
              <div className="race-actions">
                <button className="secondary-button" disabled={!candidate?.plan || Boolean(display.error)} onClick={applyDraft}>Save split</button>
                <button className="secondary-button" onClick={closeDraft}>Cancel split</button>
                {Object.hasOwn(plan.splits, row.number) && <button className="secondary-button" onClick={resetSplit}>Reset split</button>}
              </div>
            </div>}
          </li>)}
        </ul>
      </div>}
    </section>
  );
}
