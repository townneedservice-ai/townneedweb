"use client";

import { AdminServiceCities } from "@/components/AdminServiceCities";

import { useEffect, useRef, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { ensureAdminAuth, supportFetch } from "@/lib/supportClient";

function QuickButtonRow({ button, onSave, onDelete, onDragStart, onDragOver, onDrop, isDragging }) {
  const [emoji, setEmoji] = useState(button.emoji);
  const [label, setLabel] = useState(button.label);
  const [serviceName, setServiceName] = useState(button.serviceName || "");
  const [customMessage, setCustomMessage] = useState(button.customMessage || "");
  const [saving, setSaving] = useState(false);

  const isDirty =
    emoji !== button.emoji || label !== button.label || serviceName !== (button.serviceName || "") || customMessage !== (button.customMessage || "");

  const handleSave = async () => {
    setSaving(true);
    await onSave(button.id, { emoji, label, serviceName: serviceName || null, customMessage: customMessage || null });
    setSaving(false);
  };

  return (
    <div
      draggable
      onDragStart={() => onDragStart(button.id)}
      onDragOver={(event) => {
        event.preventDefault();
        onDragOver(button.id);
      }}
      onDrop={(event) => {
        event.preventDefault();
        onDrop();
      }}
      className={`rounded-[14px] border border-tn-border bg-white p-4 transition-opacity ${isDragging ? "opacity-40" : ""}`}
    >
      <div className="flex items-center gap-2 text-tn-faint">
        <span className="cursor-grab select-none text-[16px]" title="Drag to reorder">
          ⠿
        </span>
        <span className="text-[11px] font-mono">#{button.sortOrder + 1}</span>
      </div>

      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-[11.5px] font-semibold text-tn-muted">Emoji</label>
          <input value={emoji} onChange={(event) => setEmoji(event.target.value)} className="w-full rounded-[10px] border border-tn-border px-3 py-2 text-[14px]" />
        </div>
        <div>
          <label className="mb-1 block text-[11.5px] font-semibold text-tn-muted">Label</label>
          <input value={label} onChange={(event) => setLabel(event.target.value)} className="w-full rounded-[10px] border border-tn-border px-3 py-2 text-[13px]" />
        </div>
        <div>
          <label className="mb-1 block text-[11.5px] font-semibold text-tn-muted">Service name (for template)</label>
          <input
            value={serviceName}
            onChange={(event) => setServiceName(event.target.value)}
            placeholder="Leave blank if using custom message"
            className="w-full rounded-[10px] border border-tn-border px-3 py-2 text-[13px]"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11.5px] font-semibold text-tn-muted">Custom message (overrides template)</label>
          <input
            value={customMessage}
            onChange={(event) => setCustomMessage(event.target.value)}
            placeholder="Optional"
            className="w-full rounded-[10px] border border-tn-border px-3 py-2 text-[13px]"
          />
        </div>
      </div>

      <div className="mt-3 flex justify-end gap-2">
        <button
          type="button"
          onClick={() => onDelete(button.id)}
          className="rounded-[8px] border border-red-200 px-3 py-1.5 text-[12px] font-semibold text-red-700 hover:bg-red-50"
        >
          Delete
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={!isDirty || saving}
          className="rounded-[8px] border border-tn-border px-3 py-1.5 text-[12px] font-semibold text-tn-blue-deep hover:border-tn-blue disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save"}
        </button>
      </div>
    </div>
  );
}

export function AdminWhatsAppSettingsClient() {
  const [adminToken, setAdminToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState("");
  const [form, setForm] = useState(null);
  const [buttons, setButtons] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [newButton, setNewButton] = useState({ emoji: "", label: "", serviceName: "", customMessage: "" });
  const [draggedId, setDraggedId] = useState(null);
  const [dragOverId, setDragOverId] = useState(null);
  const savedFormRef = useRef(null);

  useEffect(() => {
    let active = true;

    ensureAdminAuth()
      .then(async (auth) => {
        if (!active) return;
        if (!auth) {
          setAuthError("Unable to connect settings to your admin session. Try reloading this page.");
          return;
        }
        setAdminToken(auth.token);
        const result = await supportFetch("/api/whatsapp/settings", {}, auth.token);
        if (!active) return;
        setForm(result.data);
        savedFormRef.current = result.data;
        setButtons(result.data.quickButtons);
      })
      .catch((fetchError) => {
        if (active) setAuthError(fetchError.message || "Unable to load WhatsApp settings.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(""), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  const handleSaveSettings = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      const result = await supportFetch(
        "/api/whatsapp/settings",
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            enabled: form.enabled,
            whatsappNumber: form.whatsappNumber,
            headerTitle: form.headerTitle,
            headerSubtitle: form.headerSubtitle,
            welcomeMessage: form.welcomeMessage,
            messageTemplate: form.messageTemplate,
            position: form.position,
            bottomOffset: Number(form.bottomOffset),
            sideOffset: Number(form.sideOffset),
          }),
        },
        adminToken
      );
      setForm(result.data);
      savedFormRef.current = result.data;
      setToast("WhatsApp Chat settings saved successfully.");
    } catch (saveError) {
      setError(saveError.message || "Unable to save settings.");
      if (savedFormRef.current) {
        setForm(savedFormRef.current);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveButton = async (id, patch) => {
    try {
      const result = await supportFetch(`/api/whatsapp/quick-buttons/${id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) }, adminToken);
      setButtons((current) => current.map((button) => (button.id === id ? result.data : button)));
      setToast("Quick button updated.");
    } catch (saveError) {
      setError(saveError.message || "Unable to update quick button.");
    }
  };

  const handleDeleteButton = async (id) => {
    const confirmed = window.confirm("Delete this quick reply button?");
    if (!confirmed) return;

    try {
      await supportFetch(`/api/whatsapp/quick-buttons/${id}`, { method: "DELETE" }, adminToken);
      setButtons((current) => current.filter((button) => button.id !== id));
    } catch (deleteError) {
      setError(deleteError.message || "Unable to delete quick button.");
    }
  };

  const handleAddButton = async (event) => {
    event.preventDefault();
    if (!newButton.label.trim()) return;

    try {
      const result = await supportFetch(
        "/api/whatsapp/quick-buttons",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            emoji: newButton.emoji,
            label: newButton.label,
            serviceName: newButton.serviceName || null,
            customMessage: newButton.customMessage || null,
          }),
        },
        adminToken
      );
      setButtons((current) => [...current, result.data]);
      setNewButton({ emoji: "", label: "", serviceName: "", customMessage: "" });
    } catch (createError) {
      setError(createError.message || "Unable to add quick button.");
    }
  };

  const handleDrop = async () => {
    if (!draggedId || !dragOverId || draggedId === dragOverId) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }

    const current = [...buttons];
    const fromIndex = current.findIndex((button) => button.id === draggedId);
    const toIndex = current.findIndex((button) => button.id === dragOverId);
    const [moved] = current.splice(fromIndex, 1);
    current.splice(toIndex, 0, moved);

    setButtons(current);
    setDraggedId(null);
    setDragOverId(null);

    try {
      const result = await supportFetch(
        "/api/whatsapp/quick-buttons/reorder",
        { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ order: current.map((button) => button.id) }) },
        adminToken
      );
      setButtons(result.data);
    } catch (reorderError) {
      setError(reorderError.message || "Unable to save new order.");
    }
  };

  return (
    <AdminShell title="Settings" active="/admin/settings">
      {toast ? (
        <div className="fixed right-5 top-20 z-50 rounded-[14px] border border-tn-green-tint-2 bg-tn-green-tint px-4 py-3 text-[13px] font-semibold text-tn-green-deep shadow-deep">
          {toast}
        </div>
      ) : null}

      <AdminServiceCities />

      <div className="mb-6">
        <div className="text-[12px] font-semibold uppercase tracking-[0.08em] text-tn-green-deep">Settings</div>
        <h2 className="mt-1 text-[22px] font-bold text-tn-blue-deep">WhatsApp Chat</h2>
      </div>

      {authError ? (
        <div className="rounded-[14px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">{authError}</div>
      ) : loading || !form ? (
        <div className="rounded-[14px] border border-tn-border bg-white p-8 text-center text-[13.5px] text-tn-muted">Loading WhatsApp settings...</div>
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          <form onSubmit={handleSaveSettings} className="space-y-4 rounded-[16px] border border-tn-border bg-white p-5">
            <div className="flex items-center justify-between rounded-[12px] border border-tn-border bg-tn-bg/50 px-4 py-3">
              <div>
                <div className="text-[13.5px] font-bold text-tn-ink">Enable WhatsApp Chat</div>
                <div className="text-[12px] text-tn-muted">Shows the floating widget on every page when on.</div>
              </div>
              <button
                type="button"
                onClick={() => setForm((current) => ({ ...current, enabled: !current.enabled }))}
                aria-pressed={form.enabled}
                className={`relative h-7 w-12 shrink-0 overflow-hidden rounded-full transition-colors ${form.enabled ? "bg-[#25D366]" : "bg-tn-border"}`}
              >
                <span className={`absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${form.enabled ? "translate-x-5" : "translate-x-0"}`} />
              </button>
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-tn-ink">WhatsApp Number</label>
              <input
                value={form.whatsappNumber}
                onChange={(event) => setForm((current) => ({ ...current, whatsappNumber: event.target.value }))}
                placeholder="+91 9876543210"
                className="w-full rounded-[10px] border border-tn-border px-3.5 py-2.5 text-[13.5px] outline-none focus:border-tn-blue"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-tn-ink">Header Title</label>
                <input
                  value={form.headerTitle}
                  onChange={(event) => setForm((current) => ({ ...current, headerTitle: event.target.value }))}
                  className="w-full rounded-[10px] border border-tn-border px-3.5 py-2.5 text-[13.5px] outline-none focus:border-tn-blue"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-tn-ink">Header Subtitle</label>
                <input
                  value={form.headerSubtitle}
                  onChange={(event) => setForm((current) => ({ ...current, headerSubtitle: event.target.value }))}
                  className="w-full rounded-[10px] border border-tn-border px-3.5 py-2.5 text-[13.5px] outline-none focus:border-tn-blue"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-tn-ink">Welcome Message</label>
              <textarea
                rows={4}
                value={form.welcomeMessage}
                onChange={(event) => setForm((current) => ({ ...current, welcomeMessage: event.target.value }))}
                className="w-full resize-none rounded-[10px] border border-tn-border px-3.5 py-2.5 text-[13.5px] outline-none focus:border-tn-blue"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-tn-ink">Default Message Template</label>
              <textarea
                rows={3}
                value={form.messageTemplate}
                onChange={(event) => setForm((current) => ({ ...current, messageTemplate: event.target.value }))}
                className="w-full resize-none rounded-[10px] border border-tn-border px-3.5 py-2.5 font-mono text-[13px] outline-none focus:border-tn-blue"
              />
              <p className="mt-1.5 text-[11.5px] text-tn-muted">
                Use <code className="rounded bg-tn-bg px-1 py-0.5">{"{{service_name}}"}</code> as a placeholder for the selected quick button's service.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-tn-ink">Widget Position</label>
                <select
                  value={form.position}
                  onChange={(event) => setForm((current) => ({ ...current, position: event.target.value }))}
                  className="w-full rounded-[10px] border border-tn-border px-3 py-2.5 text-[13.5px]"
                >
                  <option value="bottom-right">Bottom Right</option>
                  <option value="bottom-left">Bottom Left</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-tn-ink">Bottom Offset (px)</label>
                <input
                  type="number"
                  value={form.bottomOffset}
                  onChange={(event) => setForm((current) => ({ ...current, bottomOffset: event.target.value }))}
                  className="w-full rounded-[10px] border border-tn-border px-3.5 py-2.5 text-[13.5px]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-tn-ink">Side Offset (px)</label>
                <input
                  type="number"
                  value={form.sideOffset}
                  onChange={(event) => setForm((current) => ({ ...current, sideOffset: event.target.value }))}
                  className="w-full rounded-[10px] border border-tn-border px-3.5 py-2.5 text-[13.5px]"
                />
              </div>
            </div>

            {error ? <div className="rounded-[10px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[12.5px] text-red-700">{error}</div> : null}

            <button type="submit" disabled={saving} className="tn-btn tn-btn-primary w-full justify-center disabled:cursor-not-allowed disabled:opacity-70">
              {saving ? "Saving..." : "Save Settings"}
            </button>
          </form>

          <div className="space-y-4">
            <div className="rounded-[16px] border border-tn-border bg-white p-5">
              <h3 className="text-[15px] font-bold text-tn-ink">Quick Service Buttons</h3>
              <p className="mt-1 text-[12px] text-tn-muted">Drag the ⠿ handle to reorder. Changes save immediately after reordering.</p>

              <div className="mt-4 space-y-3">
                {buttons.map((button) => (
                  <QuickButtonRow
                    key={button.id}
                    button={button}
                    onSave={handleSaveButton}
                    onDelete={handleDeleteButton}
                    onDragStart={setDraggedId}
                    onDragOver={setDragOverId}
                    onDrop={handleDrop}
                    isDragging={draggedId === button.id}
                  />
                ))}
              </div>

              <form onSubmit={handleAddButton} className="mt-4 rounded-[14px] border border-dashed border-tn-border p-4">
                <div className="text-[12.5px] font-bold text-tn-muted">Add new quick button</div>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <input
                    value={newButton.emoji}
                    onChange={(event) => setNewButton((current) => ({ ...current, emoji: event.target.value }))}
                    placeholder="Emoji"
                    className="rounded-[10px] border border-tn-border px-3 py-2 text-[13px]"
                  />
                  <input
                    value={newButton.label}
                    onChange={(event) => setNewButton((current) => ({ ...current, label: event.target.value }))}
                    placeholder="Label"
                    className="rounded-[10px] border border-tn-border px-3 py-2 text-[13px]"
                  />
                  <input
                    value={newButton.serviceName}
                    onChange={(event) => setNewButton((current) => ({ ...current, serviceName: event.target.value }))}
                    placeholder="Service name (optional)"
                    className="rounded-[10px] border border-tn-border px-3 py-2 text-[13px]"
                  />
                  <input
                    value={newButton.customMessage}
                    onChange={(event) => setNewButton((current) => ({ ...current, customMessage: event.target.value }))}
                    placeholder="Custom message (optional)"
                    className="rounded-[10px] border border-tn-border px-3 py-2 text-[13px]"
                  />
                </div>
                <button type="submit" className="mt-3 rounded-[10px] border border-tn-border px-4 py-2 text-[12.5px] font-semibold text-tn-blue-deep hover:border-tn-blue">
                  + Add button
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
