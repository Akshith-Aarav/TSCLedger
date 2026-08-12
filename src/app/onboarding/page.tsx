"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Papa from "papaparse";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { Spinner, useToast } from "@/components/ui";
import { Upload } from "lucide-react";

interface CsvRow {
  "Flat Number": string;
  Block?: string;
  "Owner Name": string;
  Phone?: string | number;
  "Area (sqft)"?: string | number;
}

export default function OnboardingPage() {
  const router = useRouter();
  const { user, refresh } = useAuth();
  const { show, node } = useToast();

  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [regNo, setRegNo] = useState("");
  const [csvRows, setCsvRows] = useState<CsvRow[]>([]);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(1);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleCsv(file: File) {
    setCsvError(null);
    Papa.parse<CsvRow>(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim(),
      complete: (result) => {
        const rows = result.data
          .map((r) => ({
            "Flat Number": String(r["Flat Number"] ?? "").trim(),
            Block: r.Block ? String(r.Block).trim() : undefined,
            "Owner Name": String(r["Owner Name"] ?? "").trim(),
            Phone: r.Phone ? String(r.Phone).trim().replace(/\D/g, "") : undefined,
            "Area (sqft)": r["Area (sqft)"] ? Number(String(r["Area (sqft)"]).replace(/[^\d.]/g, "")) : undefined,
          }))
          .filter((r) => r["Flat Number"] && r["Owner Name"]);
        if (rows.length === 0) {
          setCsvError("No valid rows found. Use columns: Flat Number, Block, Owner Name, Phone, Area (sqft).");
          return;
        }
        setCsvRows(rows);
        show(`Loaded ${rows.length} flats from CSV`);
      },
      error: () => setCsvError("Could not read the CSV file."),
    });
  }

  async function handleCreate() {
    if (!name.trim()) return;
    setBusy(true);
    try {
      const society = await api.createSociety({
        name: name.trim(),
        address: address.trim() || undefined,
        city: city.trim() || undefined,
        registration_number: regNo.trim() || undefined,
      });
      // bulk add flats + primary residents
      for (const row of csvRows) {
        const area = row["Area (sqft)"] ? Number(String(row["Area (sqft)"]).replace(/[^\d.]/g, "")) : null;
        const flatId = await api.upsertFlat(society.id, {
          flat_number: row["Flat Number"],
          block: row.Block,
          area_sqft: area,
        });
        await api.upsertResident(society.id, {
          flat_id: flatId,
          name: row["Owner Name"],
          phone: row.Phone ? String(row.Phone) : undefined,
          primary: true,
        });
      }
      refresh();
      show("Society created! 🎉");
      router.push("/app");
    } catch (e) {
      show(e instanceof Error ? e.message : "Something went wrong", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-lg flex-col px-4 py-8">
      <Link href="/" className="mb-6 flex items-center gap-2">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-xl font-black text-white">T</span>
        <span className="text-xl font-extrabold tracking-tight text-slate-900">TSCLedger</span>
      </Link>

      <div className="mb-6 flex gap-1">
        {[1, 2].map((s) => (
          <div key={s} className={`h-1.5 flex-1 rounded-full ${step >= s ? "bg-emerald-600" : "bg-slate-200"}`} />
        ))}
      </div>

      {step === 1 ? (
        <div className="card-pad">
          <h1 className="text-xl font-extrabold text-slate-900">Tell us about your society</h1>
          <p className="mt-1 text-sm text-slate-500">You'll be the first treasurer of this society.</p>
          <div className="mt-5 space-y-4">
            <div>
              <label className="label">Society / RWA name *</label>
              <input className="input" placeholder="e.g. Green Meadows Society" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <label className="label">Address</label>
              <input className="input" placeholder="Plot no., street, locality" value={address} onChange={(e) => setAddress(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">City</label>
                <input className="input" placeholder="Pune" value={city} onChange={(e) => setCity(e.target.value)} />
              </div>
              <div>
                <label className="label">Registration no. (optional)</label>
                <input className="input" placeholder="RWA/2021/45" value={regNo} onChange={(e) => setRegNo(e.target.value)} />
              </div>
            </div>
          </div>
          <button className="btn-primary btn-lg mt-6 w-full" onClick={() => setStep(2)} disabled={!name.trim()}>
            Next: add flats
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="card-pad">
            <h1 className="text-xl font-extrabold text-slate-900">Add your flats</h1>
            <p className="mt-1 text-sm text-slate-500">
              Best way: a CSV file with columns{" "}
              <span className="font-mono text-xs">Flat Number, Block, Owner Name, Phone, Area (sqft)</span>.
              You can always add or edit flats later.
            </p>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && handleCsv(e.target.files[0])}
            />
            <button className="btn-secondary btn-lg mt-4 w-full" onClick={() => fileRef.current?.click()}>
              <Upload className="h-5 w-5" /> Upload CSV
            </button>
            {csvError && <p className="mt-2 text-sm text-red-600">{csvError}</p>}
            {csvRows.length > 0 && (
              <div className="mt-4 max-h-56 overflow-y-auto rounded-xl border border-slate-200">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="table-th">Flat</th>
                      <th className="table-th">Owner</th>
                      <th className="table-th">Phone</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {csvRows.slice(0, 30).map((r, i) => (
                      <tr key={i}>
                        <td className="table-td font-semibold">{r.Block ? `${r.Block}-${r["Flat Number"]}` : r["Flat Number"]}</td>
                        <td className="table-td">{r["Owner Name"]}</td>
                        <td className="table-td text-slate-500">{r.Phone ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {csvRows.length > 30 && <p className="p-2 text-center text-xs text-slate-400">…and {csvRows.length - 30} more</p>}
              </div>
            )}
          </div>

          <div className="flex gap-3">
            <button className="btn-secondary btn-lg flex-1" onClick={() => setStep(1)}>Back</button>
            <button className="btn-primary btn-lg flex-1" onClick={handleCreate} disabled={busy || !name.trim()}>
              {busy ? <Spinner className="h-5 w-5" /> : `Create society${csvRows.length ? ` + ${csvRows.length} flats` : ""}`}
            </button>
          </div>
        </div>
      )}
      {node}
    </div>
  );
}
