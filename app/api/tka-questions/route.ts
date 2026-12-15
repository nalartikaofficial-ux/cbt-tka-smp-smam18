import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export const revalidate = 60;

export async function GET() {
    try {
        const { data, error } = await supabase
            .from("tka_questions")
            .select("*")
            .order("subtes_code", { ascending: true })
            .order("no_soal", { ascending: true });

        if (error) {
            return NextResponse.json(
                { status: "error", message: error.message },
                { status: 500 }
            );
        }

        return NextResponse.json(
            { status: "success", data: data || [] },
            {
                status: 200,
                headers: {
                    "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300"
                }
            }
        );
    } catch (err: any) {
        return NextResponse.json(
            { status: "error", message: err?.message || "Failed to fetch questions" },
            { status: 500 }
        );
    }
}
