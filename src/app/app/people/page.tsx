"use client";

import { useRef, useState } from "react";
import Papa from "papaparse";
import { Download, Plus, Upload } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { useData } from "@/lib/hooks";
import { EmptyState, LoadingBlock, Modal, Spinner, useToast } from "@/components/ui";
import { downloadCsv } from "@/lib/download";
import { cls, flatLabel } from "@/lib/types";
import type { Flat, Resident } from "@/lib/types";

export default function PeoplePage() {
  const { user } = useAuth();
  const sid = user?.society_id;
  const { show, node } = useToast();
  const { data: flats, loading, refetch } = useData(() => api.listFlats(sid ?? ""), [sid]);
  const { data: residents, refetch: refetchResidents } = useData(() => api.listResidents(sid ?? ""), [sid]);

  const [addOpen, setAddOpen] = useState(false);
  const [addResidentOpen, setAddResidentOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // add flat form
  const [fNumber, setFNumber] = useState("");
  const [fBlock, setFBlock] = useState("");
  const [fArea, setFArea] = useState("");
  const [fOwner, setFOwner] = useState("");
  const [fPhone, setFPhone] = useState("");

  // add resident form
  const [rFlat, setRFlat] = useState("");
  const [rName, setRName] = useState("");
  const [rPhone, setRPhone] = useState("");
  const [rRole, setRRole] = useState<Resident["role"]>("resident");

  async function handleAddFlat() {
    if (!fNumber.trim() || !fOwner.trim()) return show("Flat number and owner name are required", "error");
    setBusy(true);
    try {
      const flatId = await api.upsertFlat(sid!, {
        flat_number: fNumber.trim(),
        block: fBlock.trim() || undefined,
        area_sqft: fArea ? parseFloat(fArea) : null,
      });
      await api.upsertResident(sid!, { flat_id: flatId, name: fOwner.trim(), phone: fPhone.trim() || undefined, primary: true });
      show("Flat added ✅");
      setFNumber(""); setFBlock(""); setFArea(""); setFOwner(""); setFPhone("");
      setAddOpen(false);
      refetch(); refetchResidents();
    } catch (e) {
      show(e instanceof Error ? e.message : "Could not add flat", "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddResident() {
    if (!rFlat || !rName.trim()) return show("Select a flat and enter the name", "error");
    setBusy(true);
    try {
      await api.upsertResident(sid!, { flat_id: rFlat, name: rName.trim(), phone: rPhone.trim() || undefined, role: rRole, primary: true });
      show("Resident added ✅");
      setRName(""); setRPhone(""); setRFlat("");
      setAddResidentOpen(false);
      refetchResidents();
    } catch (e) {
      show(e instanceof Error ? e.message : "Could not add resident", "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleCsv(file: File) {
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (result) => {
        setBusy(true);
        let added = 0;
        try {
          for (const raw of result.data) {
            const num = String(raw["Flat Number"] ?? "").trim();
            const owner = String(raw["Owner Name"] ?? "").trim();
            if (!num || !owner) continue;
            const flatId = await api.upsertFlat(sid!, {
              flat_number: num,
              block: String(raw["Block"] ?? "").trim() || undefined,
              area_sqft: raw["Area (sqft)"] ? parseFloat(String(raw["Area (sqft)"]).replace(/[^\d.]/g, "")) : null,
            });
            await api.upsertResident(sid!, {
              flat_id: flatId, name: owner,
              phone: String(raw["Phone"] ?? "").replace(/\D/g, "") || undefined,
              primary: true,
            });
            added++;
          }
          show(`Added ${added} flat${added !== 1 ? "s" : ""} from CSV ✅`);
          refetch(); refetchResidents();
        } catch (e) {
          show(e instanceof Error ? e.message : "CSV import failed", "error");
        } finally {
          setBusy(false);
        }
      },
    });
  }

  async function handleExportCsv() {
    const rows = (flats ?? []).map((f) => {
      const primary = (residents ?? []).find((r) => r.flat_id === f.id && r.is_primary_contact);
      return [f.block ?? "", f.flat_number, primary?.name ?? "", primary?.phone ?? "", f.area_sqft ?? "", f.ownership];
    });
    downloadCsv("flats.csv", ["Block", "Flat Number", "Owner Name", "Phone", "Area (sqft)", "Ownership"], rows);
    show("flats.csv downloaded");
  }

  async function handleRoleChange(residentId: string, role: Resident["role"]) {
    try {
      await api.setResidentRole(residentId, role);
      show("Role updated");
      refetchResidents();
    } catch (e) {
      show(e instanceof Error ? e.message : "Could not update role", "error");
    }
  }

  async function handleToggleFlat(flat: Flat) {
    try {
      await api.setFlatActive(flat.id, !flat.is_active);
      show(flat.is_active ? "Flat deactivated" : "Flat activated");
      refetch();
    } catch (e) {
      show(e instanceof Error ? e.message : "Could not update flat", "error");
    }
  }

  if (loading) return <LoadingBlock label="Loading flats…" />;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Flats & residents</h1>
          <p className="text-sm text-slate-500">{flats?.length ?? 0} flats · {(residents ?? []).length} residents</p>
        </div>
        <div className="flex gap-2">
          <button className="btn-secondary btn-sm" onClick={handleExportCsv}><Download className="h-4 w-4" /> CSV</button>
          <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && handleCsv(e.target.files[0])} />
          <button className="btn-secondary btn-sm" onClick={() => fileRef.current?.click()}><Upload className="h-4 w-4" /> CSV</button>
          <button className="btn-primary btn-sm" onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> Add</button>
        </div>
      </div>

      {!flats || flats.length === 0 ? (
        <EmptyState
          title="No flats yet"
          body="Add flats one by one or import a CSV (Flat Number, Block, Owner Name, Phone)."
          action={<button className="btn-primary btn-lg" onClick={() => setAddOpen(true)}><Plus className="h-5 w-5" /> Add first flat</button>}
        />
      ) : (
        <div className="card divide-y divide-slate-100">
          {flats.map((f) => {
            const flatResidents = (residents ?? []).filter((r) => r.flat_id === f.id);
            const primary = flatResidents.find((r) => r.is_primary_contact) ?? flatResidents[0];
            return (
              <div key={f.id} className={cls("px-4 py-3", !f.is_active && "opacity-50")}>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-bold text-slate-800">
                      {flatLabel(f)}
                      {!f.is_active && <span className="badge ml-2 bg-slate-200 text-slate-600">Inactive</span>}
                    </p>
                    <p className="text-xs text-slate-500">
                      {f.area_sqft ? `${f.area_sqft} sqft · ` : ""}{f.ownership} · {flatResidents.length} resident{flatResidents.length !== 1 ? "s" : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button className="btn-ghost btn-sm !text-slate-400" onClick={() => handleToggleFlat(f)}>
                      {f.is_active ? "Deactivate" : "Activate"}
                    </button>
                    <button className="btn-secondary btn-sm" onClick={() => { setRFlat(f.id); setAddResidentOpen(true); }}>
                      + Resident
                    </button>
                  </div>
                </div>
                {flatResidents.map((r) => (
                  <div key={r.id} className="mt-2 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-700">
                        {r.name} {r.is_primary_contact && <span className="badge bg-emerald-100 text-emerald-700">Primary</span>}
                      </p>
                      <p className="text-xs text-slate-400">{r.phone ?? "no phone"} · {r.email ?? "no email"}{r.user_id ? " · linked ✅" : " · not logged in yet"}</p>
                    </div>
                    <select
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-600"
                      value={r.role}
                      onChange={(e) => handleRoleChange(r.id, e.target.value as Resident["role"])}
                    >
                      <option value="resident">Resident</option>
                      <option value="committee">Committee</option>
                      <option value="treasurer">Treasurer</option>
                    </select>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {/* add flat modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add a flat">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Flat number *</label>
              <input className="input" placeholder="101" value={fNumber} onChange={(e) => setFNumber(e.target.value)} />
            </div>
            <div>
              <label className="label">Block / wing</label>
              <input className="input" placeholder="A" value={fBlock} onChange={(e) => setFBlock(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="label">Area (sqft, optional)</label>
            <input className="input" inputMode="numeric" placeholder="950" value={fArea} onChange={(e) => setFArea(e.target.value.replace(/[^\d.]/g, ""))} />
          </div>
          <div>
            <label className="label">Primary owner / resident name *</label>
            <input className="input" placeholder="Full name" value={fOwner} onChange={(e) => setFOwner(e.target.value)} />
          </div>
          <div>
            <label className="label">Phone (for login & reminders)</label>
            <input className="input" inputMode="numeric" placeholder="10-digit mobile" value={fPhone} onChange={(e) => setFPhone(e.target.value.replace(/\D/g, "").slice(0, 10))} />
          </div>
          <button className="btn-primary btn-lg w-full" onClick={handleAddFlat} disabled={busy}>
            {busy ? <Spinner className="h-5 w-5" /> : "Add flat"}
          </button>
        </div>
      </Modal>

      {/* add resident modal */}
      <Modal open={addResidentOpen} onClose={() => setAddResidentOpen(false)} title="Add a resident">
        <div className="space-y-3">
          <div>
            <label className="label">Flat</label>
            <select className="input" value={rFlat} onChange={(e) => setRFlat(e.target.value)}>
              <option value="">Select flat…</option>
              {(flats ?? []).map((f) => (
                <option key={f.id} value={f.id}>{flatLabel(f)}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Name *</label>
            <input className="input" placeholder="Full name" value={rName} onChange={(e) => setRName(e.target.value)} />
          </div>
          <div>
            <label className="label">Phone</label>
            <input className="input" inputMode="numeric" placeholder="10-digit mobile" value={rPhone} onChange={(e) => setRPhone(e.target.value.replace(/\D/g, "").slice(0, 10))} />
          </div>
          <div>
            <label className="label">Role</label>
            <select className="input" value={rRole} onChange={(e) => setRRole(e.target.value as Resident["role"])}>
              <option value="resident">Resident</option>
              <option value="committee">Committee (read-only)</option>
              <option value="treasurer">Treasurer</option>
            </select>
          </div>
          <button className="btn-primary btn-lg w-full" onClick={handleAddResident} disabled={busy}>
            {busy ? <Spinner className="h-5 w-5" /> : "Add resident"}
          </button>
        </div>
      </Modal>
      {node}
    </div>
  );
}
