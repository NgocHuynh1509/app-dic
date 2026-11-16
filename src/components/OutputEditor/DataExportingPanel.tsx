import { s } from "./Styles";
import { EMPTY_TEXT, formatTime } from "./useSavedRuns";
import type { SavedRuns } from "./useSavedRuns";

export default function DataExportingPanel({ saved }: { saved: SavedRuns }) {
  const { detail } = saved;
  if (!detail) {
    return <div style={{ padding: 40, textAlign: "center", color: "#8a919a" }}>{EMPTY_TEXT}</div>;
  }
  return (
    <div style={{ ...s.colPane, width: "100%" }}>
      <div style={s.panelHeader}>Export results</div>
      <div style={{ padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
        <div>
          Run: <b>#{detail.run.runId}</b> · {detail.run.projectName} · {detail.run.specimenName} ·{" "}
          {formatTime(detail.run.startedAt)}
        </div>
        <div style={{ color: "#8a919a" }}>The PDF contains: the results table (Lu, ReL, Fm, Rm), the specimen
          parameters table (M, S0, t, b, bu, Lo), one overall chart and one chart for each port.</div>
        <div>
          <button style={{ ...s.toolbarBtn, padding: "6px 14px", fontSize: 12 }} onClick={() => void saved.exportPdf()}>
            📄 Export PDF
          </button>
        </div>
        {saved.message && <div style={{ color: "#8bc34a" }}>{saved.message}</div>}
      </div>
    </div>
  );
}