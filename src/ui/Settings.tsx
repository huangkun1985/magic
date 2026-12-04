import { t } from '../i18n';
import { BRAND_PROFILES, TILE_KINDS, type Measured } from '../core';
import { effectiveProfile, useApp, type Calibration } from '../store';
import { TileIcon } from './TileIcon';

function SizeRow({ label, m, value, onChange }: { label: string; m: Measured; value?: number; onChange: (v?: number) => void }) {
  return (
    <label className="size-row">
      <span>{label}</span>
      <input
        type="number"
        step="0.01"
        min="10"
        max="400"
        placeholder={String(m.mm)}
        value={value ?? ''}
        onChange={(e) => {
          const v = parseFloat(e.target.value);
          onChange(Number.isFinite(v) && v > 0 ? v : undefined);
        }}
      />
      <span className={`badge ${m.source ? 'ok' : 'warn'}`} title={m.source ?? ''}>
        {m.source ? (m.source.startsWith('家長') ? t.measuredByParent : t.verified) : t.unverified}
      </span>
    </label>
  );
}

export function Settings() {
  const s = useApp();
  if (!s.settingsOpen) return null;
  const cal: Calibration = s.calibration[s.brandId] ?? {};
  const prof = effectiveProfile(s.brandId, cal);
  const set = (c: Partial<Calibration>) => s.setCalibration(s.brandId, { ...cal, ...c });

  return (
    <div className="modal-back" onClick={() => s.setSettingsOpen(false)}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>⚙️ {t.settings}</h2>

        <h3>{t.brand}</h3>
        <div className="brands">
          {BRAND_PROFILES.map((b) => (
            <button key={b.id} className={`chip ${s.brandId === b.id ? 'sel' : ''}`} onClick={() => s.setSettings({ brandId: b.id })}>
              {b.name}
            </button>
          ))}
        </div>
        <p className="note">{prof.note}</p>
        {prof.unit.source && !prof.unit.source.startsWith('家長') && <p className="note small">📏 {prof.unit.source}</p>}

        <h3>{t.calibrate}</h3>
        <SizeRow label={t.unitLabel} m={prof.unit} value={cal.unitMm} onChange={(v) => set({ unitMm: v })} />
        <SizeRow label={t.isoLabel} m={prof.isoLeg} value={cal.isoLegMm} onChange={(v) => set({ isoLegMm: v })} />
        <SizeRow label={t.thickLabel} m={prof.thickness} value={cal.thicknessMm} onChange={(v) => set({ thicknessMm: v })} />

        <h3>{t.inventoryTitle}</h3>
        <p className="note">{t.inventoryQuick}</p>
        <div className="brands quick">
          {t.inventorySizes.map((q) => (
            <button key={q.label} className="chip" onClick={() => s.setSettings({ inventory: { ...q.inv } })}>
              {q.label}
            </button>
          ))}
        </div>
        <div className="inv">
          {TILE_KINDS.map((k) => (
            <label key={k} className="inv-row">
              <TileIcon kind={k} size={30} />
              <span>{t.kindNames[k]}</span>
              <input
                type="number"
                min="0"
                max="999"
                value={s.inventory[k] ?? 0}
                onChange={(e) => s.setSettings({ inventory: { ...s.inventory, [k]: Math.max(0, parseInt(e.target.value) || 0) } })}
              />
            </label>
          ))}
        </div>

        <label className="toggle">
          <input type="checkbox" checked={s.autoSpeak} onChange={(e) => s.setSettings({ autoSpeak: e.target.checked })} />
          🔊 自動讀出每一步
        </label>

        <div className="modal-foot">
          <button className="btn big primary" onClick={() => s.setSettingsOpen(false)}>
            {t.close}
          </button>
        </div>
      </div>
    </div>
  );
}
