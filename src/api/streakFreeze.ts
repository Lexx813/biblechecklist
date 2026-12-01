// src/api/streakFreeze.ts
import { supabase } from "../lib/supabase";
import { localDateStr } from "../lib/localDate";

export const streakFreezeApi = {
  getFreezeStatus: async (userId: string) => {
    const [profileRes, freezeRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("freeze_tokens")
        .eq("id", userId)
        .single(),
      supabase
        .from("streak_freeze_uses")
        .select("used_date")
        .eq("user_id", userId)
        .gte("used_date", localDateStr(new Date(), -7))
        .order("used_date", { ascending: false }),
    ]);
    if (profileRes.error) throw profileRes.error;
    const tokens = profileRes.data?.freeze_tokens ?? 0;
    const recentFreezes = freezeRes.data?.map((r) => r.used_date) ?? [];
    return { tokens, recentFreezes };
  },

  applyFreeze: async (userId: string, date: string) => {
    // date: "YYYY-MM-DD" for the day to freeze
    const { error: insertError } = await supabase
      .from("streak_freeze_uses")
      .insert({ user_id: userId, used_date: date });
    if (insertError && insertError.code !== "23505") throw insertError;
    // 23505 = already frozen this day. The insert trigger spends the token
    // (migration 20261201_streak_abuse_guards.sql) — no separate RPC call.
  },
};
