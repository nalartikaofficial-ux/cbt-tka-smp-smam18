"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
    GraduationCap,
    ArrowRight,
    Sparkles,
    ChevronLeft,
    ShieldCheck,
    UserCheck,
    Phone,
    School,
    Lock
} from "lucide-react";
import { supabase } from "@/lib/supabase";

const VALID_ID_PREFIXES = [
    // Telkomsel
    "811", "812", "813", "821", "822", "823", "851", "852", "853",
    // Indosat Ooredoo Hutchison
    "814", "815", "816", "855", "856", "857", "858",
    // XL & Axis
    "817", "818", "819", "831", "832", "833", "838", "859", "877", "878",
    // Tri (3)
    "895", "896", "897", "898", "899",
    // Smartfren
    "881", "882", "883", "884", "885", "886", "887", "888", "889"
];

function sanitizeSuffixPhoneID(raw: string): string {
    let digits = raw.replace(/\D/g, "");
    if (digits.startsWith("62")) {
        digits = digits.slice(2);
    }
    digits = digits.replace(/^0+/, "");
    return digits.slice(0, 12);
}

function validateRealIndonesianPhone(suffix: string): string | null {
    if (!suffix) {
        return "Nomor WhatsApp wajib diisi untuk melanjutkan ujian!";
    }
    if (!suffix.startsWith("8") || suffix.length < 9 || suffix.length > 12) {
        return "Nomor WhatsApp tidak valid! Masukkan 9–12 digit nomor HP Indonesia setelah +62 (diawali angka 8).";
    }

    const prefix3 = suffix.slice(0, 3);
    if (!VALID_ID_PREFIXES.includes(prefix3)) {
        return `Kode operator (+62 ${prefix3}...) tidak dikenali. Gunakan nomor WhatsApp asli Anda yang aktif!`;
    }

    // Deteksi nomor asal-asalan (contoh: 8123456789, 81234567890, atau semua digit sama)
    const sequentialPatterns = [
        "812345678",
        "8123456789",
        "81234567890",
        "81234567891",
        "8987654321"
    ];
    if (sequentialPatterns.some((pat) => suffix.startsWith(pat))) {
        return "Nomor WhatsApp terdeteksi tidak valid (pola angka berurutan). Masukkan nomor WhatsApp asli Anda karena rapor PDF hanya dikirim ke nomor yang terdaftar!";
    }

    // Deteksi pengulangan angka yang sama berlebihan (misal 8111111111 atau 8888888888)
    if (/^8(\d)\1{6,}$/.test(suffix)) {
        return "Nomor WhatsApp terdeteksi tidak valid (angka berulang). Masukkan nomor WhatsApp asli Anda!";
    }

    return null;
}

export default function StudentLoginPage() {
    const router = useRouter();

    const [formData, setFormData] = useState({
        name: "",
        school: "",
        grade: "9",
        phoneSuffix: "",
        token: ""
    });

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMsg, setErrorMsg] = useState("");

    useEffect(() => {
        router.prefetch("/exam");

        const prefetchQuestions = async () => {
            try {
                const res = await fetch("/api/tka-questions");
                if (!res.ok) return;
                const json = await res.json();
                const data = json?.data;

                if (Array.isArray(data) && data.length > 0 && typeof window !== "undefined") {
                    localStorage.setItem("tka_bank_soal_cbt", JSON.stringify(data));
                    localStorage.setItem("tka_bank_soal", JSON.stringify(data));
                    localStorage.setItem("tka_bank_soal_cbt_ts", String(Date.now()));
                }
            } catch { }
        };

        prefetchQuestions();
    }, [router]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg("");

        const suffix = sanitizeSuffixPhoneID(formData.phoneSuffix);
        const phoneValidationError = validateRealIndonesianPhone(suffix);
        if (phoneValidationError) {
            setErrorMsg(phoneValidationError);
            return;
        }

        const cleanPhone = "0" + suffix;
        const cleanName = formData.name.toUpperCase().replace(/\s+/g, " ").trim();
        const cleanSchool = formData.school.toUpperCase().replace(/\s+/g, " ").trim();

        if (!cleanName || cleanName.length < 3 || !cleanSchool || cleanSchool.length < 3) {
            setErrorMsg("Nama Lengkap Siswa dan Asal Sekolah (SMP/MTs) wajib diisi dengan lengkap!");
            return;
        }

        const inputToken = formData.token.toUpperCase().replace(/\s+/g, "").trim();
        if (!inputToken) {
            setErrorMsg("Token Sesi wajib diisi sesuai arahan panitia / pengawas ujian!");
            return;
        }

        setIsSubmitting(true);

        try {
            // Jalankan pengecekan sesi, data nomor HP, dan pengecekan duplikat nama+sekolah secara paralel
            const [sessionRes, studentByPhoneRes, sameNameRes] = await Promise.all([
                supabase.from("tka_sessions").select("status_akses, token_resmi").eq("id", 1).single(),
                supabase
                    .from("tka_students")
                    .select("phone, name, status, violations, score, bindo_score, mtk_score")
                    .eq("phone", cleanPhone)
                    .maybeSingle(),
                supabase
                    .from("tka_students")
                    .select("phone, name, school, status")
                    .ilike("name", cleanName)
                    .ilike("school", cleanSchool)
                    .limit(5)
            ]);

            const sessionData = sessionRes.data;
            if (!sessionRes.error && sessionData) {
                if (sessionData.status_akses && sessionData.status_akses !== "DIBUKA") {
                    setErrorMsg("Akses bilik ujian saat ini sedang DIKUNCI oleh Proktor. Silakan tunggu instruksi pembukaan sesi.");
                    setIsSubmitting(false);
                    return;
                }

                const officialToken = String(sessionData.token_resmi || "TKA18").toUpperCase().trim();
                if (inputToken !== officialToken) {
                    setErrorMsg("Token Sesi tidak sesuai! Silakan periksa kembali token aktif dari panitia.");
                    setIsSubmitting(false);
                    return;
                }
            }

            const existingStudent = studentByPhoneRes.data;
            if (existingStudent) {
                const stLower = String(existingStudent.status || "").toLowerCase();
                if (stLower.includes("kunci")) {
                    setErrorMsg("Akun ujian Anda berstatus TERKUNCI oleh sistem pengawas. Silakan hubungi Proktor.");
                    setIsSubmitting(false);
                    return;
                }

                const registeredName = String(existingStudent.name || "").toUpperCase().replace(/\s+/g, " ").trim();
                if (registeredName && registeredName !== cleanName) {
                    setErrorMsg(
                        `Nomor WhatsApp ${cleanPhone} sudah terdaftar atas nama peserta lain (${registeredName}). Satu nomor WhatsApp hanya berlaku untuk satu peserta!`
                    );
                    setIsSubmitting(false);
                    return;
                }

                if (stLower.includes("selesai")) {
                    setErrorMsg(
                        `Peserta atas nama ${registeredName} (${cleanPhone}) sudah menyelesaikan sesi ujian ini dan tidak dapat mengulang kembali.`
                    );
                    setIsSubmitting(false);
                    return;
                }
            }

            // Cegah peserta yang sama (Nama + Sekolah sama persis) mendaftar ulang memakai nomor HP lain
            const duplicateIdentity = Array.isArray(sameNameRes.data)
                ? sameNameRes.data.find((row: any) => String(row?.phone || "") !== cleanPhone)
                : null;

            if (duplicateIdentity) {
                setErrorMsg(
                    `Peserta atas nama ${cleanName} dari ${cleanSchool} sudah terdaftar sebelumnya dengan nomor ${duplicateIdentity.phone}. Silakan gunakan nomor pendaftaran awal Anda.`
                );
                setIsSubmitting(false);
                return;
            }

            const studentPayload = {
                nisn: cleanPhone,
                name: cleanName,
                school: cleanSchool,
                grade: formData.grade,
                phone: cleanPhone,
                interest: "Umum",
                token: inputToken,
                timestamp: new Date().toISOString()
            };

            const { error: upsertErr } = await supabase.from("tka_students").upsert(
                {
                    phone: cleanPhone,
                    name: studentPayload.name,
                    school: studentPayload.school,
                    grade: studentPayload.grade,
                    interest: studentPayload.interest,
                    status: existingStudent?.status === "Selesai" ? "Selesai" : "Siap Ujian",
                    violations: existingStudent?.violations ?? 0,
                    score: existingStudent?.score ?? 0,
                    bindo_score: existingStudent?.bindo_score ?? 0,
                    mtk_score: existingStudent?.mtk_score ?? 0
                },
                { onConflict: "phone" }
            );

            if (upsertErr) {
                console.warn("Supabase upsert warning:", upsertErr.message);
            }

            localStorage.setItem("tka_student", JSON.stringify(studentPayload));
            router.push("/exam");
        } catch (err) {
            console.error("Gagal memproses registrasi siswa:", err);
            setErrorMsg("Terjadi gangguan koneksi ke server. Silakan coba beberapa saat lagi.");
            setIsSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#F1F5F9] text-slate-800 font-sans flex flex-col justify-between selection:bg-blue-600 selection:text-white">
            {/* Top Navbar Responsif */}
            <header className="bg-white border-b border-slate-200 px-3.5 sm:px-8 py-3 flex items-center justify-between shadow-xs sticky top-0 z-30">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                    <Link
                        href="/"
                        className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition border border-slate-200 shrink-0 cursor-pointer"
                    >
                        <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
                    </Link>
                    <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                        <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-2xl bg-white border border-slate-200 p-0.5 flex items-center justify-center overflow-hidden shrink-0">
                            <img
                                src="/logo-timsim.jpg"
                                alt="Logo SMA Muhammadiyah 18 Jakarta"
                                className="w-full h-full object-contain"
                                onError={(e) => {
                                    (e.target as HTMLElement).style.display = "none";
                                }}
                            />
                        </div>
                        <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-black text-slate-900 tracking-tight truncate">
                                PORTAL TO TKA SMP
                            </div>
                            <div className="text-[10px] sm:text-[11px] text-slate-500 font-medium truncate">
                                SMA Muhammadiyah 18 Jakarta
                            </div>
                        </div>
                    </div>
                </div>

                <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-900 font-mono text-[10px] font-bold">
                    <ShieldCheck className="w-3.5 h-3.5 text-blue-700" />
                    <span>PORTAL TERVERIFIKASI</span>
                </div>
            </header>

            {/* Main Container Form Registrasi */}
            <main className="max-w-xl w-full mx-auto p-3.5 sm:p-6 my-auto">
                <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-8 md:p-9 shadow-lg space-y-5 sm:space-y-6">
                    <div className="text-center space-y-1.5">
                        <div className="inline-flex items-center gap-1.5 px-3 py-0.5 sm:py-1 rounded-full bg-blue-50 text-blue-800 border border-blue-200 font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-wider">
                            <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-blue-600" />
                            <span>SIMULASI DIAGNOSTIK TKA SMP</span>
                        </div>
                        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                            Formulir Peserta Try Out
                        </h1>
                        <p className="text-[11px] sm:text-xs text-slate-500 leading-relaxed max-w-sm mx-auto">
                            Lengkapi identitas asli Anda untuk memulai <strong>60 Soal Asesmen TKA SMP</strong> dan menerbitkan <strong>Sertifikat Hasil Tryout (SHTKA)</strong>.
                        </p>
                    </div>

                    {errorMsg && (
                        <div className="p-3 sm:p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold leading-relaxed">
                            {errorMsg}
                        </div>
                    )}

                    <form onSubmit={handleSubmit} autoComplete="off" className="space-y-3.5 sm:space-y-4 text-xs text-left">
                        <div className="space-y-1">
                            <label className="font-bold text-slate-700 font-mono flex items-center gap-1.5 text-[10.5px] sm:text-xs">
                                <UserCheck className="w-3.5 h-3.5 text-blue-700" /> NAMA LENGKAP SISWA:
                            </label>
                            <input
                                type="text"
                                required
                                autoComplete="off"
                                autoCorrect="off"
                                autoCapitalize="words"
                                spellCheck={false}
                                placeholder="CONTOH: MUHAMMAD RIZKI PRATAMA"
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                className="w-full px-3 sm:px-3.5 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-900 focus:border-blue-600 outline-none text-xs uppercase"
                            />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5">
                            <div className="space-y-1">
                                <label className="font-bold text-slate-700 font-mono flex items-center gap-1.5 text-[10.5px] sm:text-xs">
                                    <School className="w-3.5 h-3.5 text-blue-700" /> ASAL SEKOLAH (SMP/MTs):
                                </label>
                                <input
                                    type="text"
                                    required
                                    autoComplete="off"
                                    autoCorrect="off"
                                    autoCapitalize="characters"
                                    spellCheck={false}
                                    placeholder="CONTOH: SMPN 161 JAKARTA"
                                    value={formData.school}
                                    onChange={(e) => setFormData({ ...formData, school: e.target.value })}
                                    className="w-full px-3 sm:px-3.5 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-900 focus:border-blue-600 outline-none text-xs uppercase"
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="font-bold text-slate-700 font-mono flex items-center gap-1.5 text-[10.5px] sm:text-xs">
                                    <GraduationCap className="w-3.5 h-3.5 text-blue-700" /> TINGKAT KELAS:
                                </label>
                                <select
                                    value={formData.grade}
                                    onChange={(e) => setFormData({ ...formData, grade: e.target.value })}
                                    className="w-full px-3 sm:px-3.5 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-900 focus:border-blue-600 outline-none text-xs bg-white cursor-pointer"
                                >
                                    <option value="9">Kelas 9</option>
                                    <option value="8">Kelas 8</option>
                                    <option value="7">Kelas 7</option>
                                </select>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5">
                            <div className="space-y-1">
                                <label className="font-bold text-slate-700 font-mono flex items-center gap-1.5 text-[10.5px] sm:text-xs">
                                    <Phone className="w-3.5 h-3.5 text-emerald-600" /> NO. WHATSAPP (AKTIF):
                                </label>
                                <div className="flex items-stretch rounded-xl border border-slate-300 focus-within:border-blue-600 overflow-hidden bg-white">
                                    <span className="px-3 py-2.5 bg-slate-100 border-r border-slate-300 font-mono font-black text-slate-700 text-xs flex items-center select-none shrink-0">
                                        +62
                                    </span>
                                    <input
                                        type="tel"
                                        required
                                        inputMode="numeric"
                                        autoComplete="off"
                                        maxLength={14}
                                        placeholder="81234567890"
                                        value={formData.phoneSuffix}
                                        onChange={(e) =>
                                            setFormData({ ...formData, phoneSuffix: sanitizeSuffixPhoneID(e.target.value) })
                                        }
                                        className="w-full px-3 py-2.5 font-mono font-bold text-slate-900 outline-none text-xs"
                                    />
                                </div>
                                <span className="text-[9.5px] sm:text-[10px] text-slate-400 block">
                                    *Wajib nomor WhatsApp asli (dipakai verifikasi rapor)
                                </span>
                            </div>

                            <div className="space-y-1">
                                <label className="font-bold text-slate-700 font-mono flex items-center gap-1.5 text-[10.5px] sm:text-xs">
                                    <Lock className="w-3.5 h-3.5 text-amber-500" /> TOKEN SESI:
                                </label>
                                <input
                                    type="text"
                                    required
                                    autoComplete="off"
                                    autoCorrect="off"
                                    autoCapitalize="characters"
                                    spellCheck={false}
                                    placeholder="Masukkan token disini..."
                                    value={formData.token}
                                    onChange={(e) => setFormData({ ...formData, token: e.target.value })}
                                    className="w-full px-3 sm:px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono font-black text-slate-900 focus:border-blue-600 outline-none text-xs text-center uppercase"
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="w-full py-3 sm:py-3.5 bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md shadow-blue-700/20 transition flex items-center justify-center gap-2 cursor-pointer mt-2 disabled:opacity-50"
                        >
                            <span>{isSubmitting ? "Memverifikasi & Menyimpan..." : "Mulai Simulasi Ujian Sekarang"}</span>
                            <ArrowRight className="w-4 h-4" />
                        </button>
                    </form>

                    <div className="flex items-center justify-center gap-1.5 text-[10px] sm:text-[11px] text-slate-400 font-mono pt-2 border-t border-slate-100 text-center">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Sistem Pelaksanaan Ujian Terstandarisasi Pusmendik</span>
                    </div>
                </div>
            </main>

            <footer className="py-3 sm:py-4 text-center text-[10px] sm:text-xs text-slate-400 font-medium px-4">
                © 2026 SMA Muhammadiyah 18 Jakarta
            </footer>
        </div>
    );
}