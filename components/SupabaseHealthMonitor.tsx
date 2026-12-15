"use client";

import React, { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import {
    Database,
    RefreshCw,
    ExternalLink,
    AlertTriangle,
    CheckCircle2,
    XCircle,
    Activity,
    HardDrive
} from "lucide-react";

interface DbHealthMetrics {
    db_size_bytes?: number;
    db_size_mb?: number;
    total_connections?: number;
    active_connections?: number;
}

const MAX_STORAGE_MB = 500;
const MAX_CONNECTIONS = 60;
const SUPABASE_REPORTS_URL =
    "https://supabase.com/dashboard/project/sncknuxlutrnagorazew/reports/database";

type HealthStatus = "Aman" | "Waspada" | "Kritis";

function getStatus(storagePct: number, connPct: number): HealthStatus {
    const peak = Math.max(storagePct, connPct);
    if (peak >= 85) return "Kritis";
    if (peak >= 65) return "Waspada";
    return "Aman";
}

export default function SupabaseHealthMonitor() {
    const [metrics, setMetrics] = useState<DbHealthMetrics | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

    const fetchMetrics = useCallback(async (isManual = false) => {
        if (isManual) setRefreshing(true);
        try {
            const { data, error: rpcError } = await supabase.rpc("get_db_health_metrics");
            if (rpcError) {
                throw new Error(rpcError.message);
            }
            const parsed: DbHealthMetrics = Array.isArray(data) ? data[0] ?? {} : data ?? {};
            setMetrics(parsed);
            setError(null);
            setLastUpdated(new Date());
        } catch (err) {
            setError(err instanceof Error ? err.message : "Gagal memuat metrik database");
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        fetchMetrics(false);
        const interval = setInterval(() => {
            fetchMetrics(false);
        }, 30000);
        return () => clearInterval(interval);
    }, [fetchMetrics]);

    const storageMb =
        typeof metrics?.db_size_mb === "number"
            ? metrics.db_size_mb
            : typeof metrics?.db_size_bytes === "number"
              ? metrics.db_size_bytes / (1024 * 1024)
              : 0;

    const totalConnections =
        typeof metrics?.total_connections === "number" ? metrics.total_connections : 0;

    const storagePct = Math.min(100, Math.round((storageMb / MAX_STORAGE_MB) * 100));
    const connPct = Math.min(100, Math.round((totalConnections / MAX_CONNECTIONS) * 100));
    const status = getStatus(storagePct, connPct);

    const statusBadge = {
        Aman: {
            bg: "bg-emerald-50 border-emerald-200 text-emerald-700",
            icon: <CheckCircle2 className="w-4 h-4 text-emerald-600" />,
            bar: "bg-emerald-500"
        },
        Waspada: {
            bg: "bg-amber-50 border-amber-200 text-amber-700",
            icon: <AlertTriangle className="w-4 h-4 text-amber-600" />,
            bar: "bg-amber-500"
        },
        Kritis: {
            bg: "bg-rose-50 border-rose-200 text-rose-700",
            icon: <XCircle className="w-4 h-4 text-rose-600" />,
            bar: "bg-rose-500"
        }
    }[status];

    return (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm mb-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-slate-100 text-slate-700">
                        <Database className="w-5 h-5" />
                    </div>
                    <div>
                        <h2 className="text-sm sm:text-base font-bold text-slate-800">
                            Kesehatan Database Supabase
                        </h2>
                        <p className="text-xs text-slate-500">
                            Pembaruan otomatis setiap 30 detik
                            {lastUpdated && (
                                <span className="ml-1.5 text-slate-400">
                                    • Terakhir: {lastUpdated.toLocaleTimeString("id-ID")}
                                </span>
                            )}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${statusBadge.bg}`}
                    >
                        {statusBadge.icon}
                        Status: {status}
                    </span>

                    <button
                        type="button"
                        onClick={() => fetchMetrics(true)}
                        disabled={refreshing}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 transition disabled:opacity-50"
                        title="Refresh manual"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
                        Refresh
                    </button>

                    <a
                        href={SUPABASE_REPORTS_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-900 text-white transition"
                    >
                        Buka Dashboard
                        <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                </div>
            </div>

            {error ? (
                <div className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2.5">
                    Gagal mengambil metrik: {error}
                </div>
            ) : loading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 animate-pulse">
                    <div className="h-16 bg-slate-100 rounded-xl" />
                    <div className="h-16 bg-slate-100 rounded-xl" />
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5">
                        <div className="flex items-center justify-between text-xs font-medium text-slate-600 mb-1.5">
                            <span className="inline-flex items-center gap-1.5">
                                <HardDrive className="w-3.5 h-3.5 text-slate-500" />
                                Storage Database
                            </span>
                            <span className="font-semibold text-slate-800">
                                {storageMb.toFixed(2)} MB / {MAX_STORAGE_MB} MB ({storagePct}%)
                            </span>
                        </div>
                        <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                            <div
                                className={`h-full transition-all duration-300 ${
                                    storagePct >= 85
                                        ? "bg-rose-500"
                                        : storagePct >= 65
                                          ? "bg-amber-500"
                                          : "bg-emerald-500"
                                }`}
                                style={{ width: `${storagePct}%` }}
                            />
                        </div>
                    </div>

                    <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5">
                        <div className="flex items-center justify-between text-xs font-medium text-slate-600 mb-1.5">
                            <span className="inline-flex items-center gap-1.5">
                                <Activity className="w-3.5 h-3.5 text-slate-500" />
                                Total Koneksi Aktif
                            </span>
                            <span className="font-semibold text-slate-800">
                                {totalConnections} / {MAX_CONNECTIONS} koneksi ({connPct}%)
                            </span>
                        </div>
                        <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                            <div
                                className={`h-full transition-all duration-300 ${
                                    connPct >= 85
                                        ? "bg-rose-500"
                                        : connPct >= 65
                                          ? "bg-amber-500"
                                          : "bg-emerald-500"
                                }`}
                                style={{ width: `${connPct}%` }}
                            />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
