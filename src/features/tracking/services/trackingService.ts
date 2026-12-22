import { z } from 'zod';
import { format } from 'date-fns';
import { supabase, invokeFunction } from '@/config/supabase';
import { useTrackingStore } from '@/stores/trackingStore';
import { useAuthStore } from '@/stores/authStore';
import { resolvePregnancyTimeline } from '@/utils/date';
import {
  type SymptomLog,
  type MealLog,
  type VitaminLog,
  type HydrationLog,
  type WeightLog,
  type KickLog,
  type GlucoseLog,
  type GlucoseContext,
  type BloodPressureLog,
  type BloodPressurePosition,
  type ArchivedPregnancy,
  type Json,
} from '@/types/database';

const MealAnalysisSchema = z.object({
  meal_name: z.string(),
  calories: z.number(),
  description: z.string(),
  macros: z.object({ protein: z.number(), carbs: z.number(), fat: z.number() }),
  is_pregnancy_safe: z.boolean(),
  safety_analysis: z.string(),
});
export type MealAnalysis = z.infer<typeof MealAnalysisSchema>;

// Log methods throw on failure: a log that only lives on the device looks saved, then vanishes at sign-out.
export const trackingService = {
  /**
   * Log Symptom with Severity (1-5), Week & ISO Timestamp
   */
  async logSymptom(
    userId: string,
    symptomName: string,
    severity: number,
    pregnancyWeek: number,
    notes?: string
  ): Promise<SymptomLog> {
    console.log(`[DB: trackingService] INSERT into symptom_logs (user: ${userId}, symptom: ${symptomName})`);
    const { data, error } = await supabase
      .from('symptom_logs')
      .insert({
        user_id: userId,
        symptom_name: symptomName,
        severity,
        pregnancy_week: pregnancyWeek,
        notes: notes ?? null,
        logged_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Log Meal & Nutrition Analysis with Detailed Description & ISO Timestamp
   */
  async logMeal(
    userId: string,
    mealName: string,
    description: string,
    calories: number,
    macros?: { protein?: number; carbs?: number; fat?: number },
    isSafe: boolean = true,
    safetyAnalysis?: string,
    photoUrl?: string
  ): Promise<MealLog> {
    console.log(`[DB: trackingService] INSERT into meal_logs (user: ${userId}, meal: ${mealName})`);
    const { data, error } = await supabase
      .from('meal_logs')
      .insert({
        user_id: userId,
        meal_name: mealName,
        description,
        calories,
        protein_g: macros?.protein ?? null,
        carbs_g: macros?.carbs ?? null,
        fat_g: macros?.fat ?? null,
        is_pregnancy_safe: isSafe,
        safety_analysis: safetyAnalysis ?? null,
        photo_url: photoUrl ?? null,
        logged_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async deleteMeal(userId: string, mealId: string): Promise<void> {
    const { error } = await supabase
      .from('meal_logs')
      .delete()
      .eq('id', mealId)
      .eq('user_id', userId);

    if (error) throw error;
  },

  /**
   * Log Water / Hydration Intake with ISO Timestamp
   */
  async logWater(
    userId: string,
    amountMl: number,
    dailyTargetMl: number = 2000
  ): Promise<HydrationLog> {
    console.log(`[DB: trackingService] INSERT into hydration_logs (user: ${userId}, ml: ${amountMl})`);
    const { data, error } = await supabase
      .from('hydration_logs')
      .insert({
        user_id: userId,
        amount_ml: amountMl,
        daily_target_ml: dailyTargetMl,
        logged_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Log Vitamin / Supplement Adherence with ISO Timestamp
   */
  async logVitamin(
    userId: string,
    vitaminName: string,
    notes?: string
  ): Promise<VitaminLog> {
    console.log(`[DB: trackingService] INSERT into vitamin_logs (user: ${userId}, vitamin: ${vitaminName})`);
    const { data, error } = await supabase
      .from('vitamin_logs')
      .insert({
        user_id: userId,
        vitamin_name: vitaminName,
        notes: notes ?? null,
        logged_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Log Weight Metric with Pregnancy Week & ISO Timestamp
   */
  async logWeight(
    userId: string,
    weightKg: number,
    pregnancyWeek: number,
    notes?: string
  ): Promise<WeightLog> {
    console.log(`[DB: trackingService] INSERT into weight_logs (user: ${userId}, kg: ${weightKg})`);
    const { data, error } = await supabase
      .from('weight_logs')
      .insert({
        user_id: userId,
        weight_kg: weightKg,
        pregnancy_week: pregnancyWeek,
        notes: notes ?? null,
        logged_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Log Fetal Kick Session with Kick Count, Duration, optional Baby Label (multiples) & Session ID
   */
  async logKickSession(
    userId: string,
    kickCount: number,
    durationSeconds: number,
    pregnancyWeek: number,
    notes?: string,
    options?: { babyLabel?: string; sessionId?: string | null }
  ): Promise<KickLog> {
    console.log(`[DB: trackingService] INSERT into kick_logs (user: ${userId}, kicks: ${kickCount})`);
    const { data, error } = await supabase
      .from('kick_logs')
      .insert({
        user_id: userId,
        kick_count: kickCount,
        duration_seconds: durationSeconds,
        pregnancy_week: pregnancyWeek,
        baby_label: options?.babyLabel?.trim() || 'Baby',
        session_id: options?.sessionId ?? null,
        notes: notes ?? null,
        logged_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async listWeightLogs(userId: string, limit = 100): Promise<WeightLog[]> {
    const { data, error } = await supabase
      .from('weight_logs')
      .select('*')
      .eq('user_id', userId)
      .order('logged_at', { ascending: false })
      .limit(limit);
    if (error) throw error;
    return data ?? [];
  },

  async logGlucose(
    userId: string,
    valueMgdl: number,
    measurementContext: GlucoseContext,
    pregnancyWeek: number,
    options?: { mealLogId?: string | null; carbsG?: number | null; notes?: string | null; loggedAt?: string }
  ): Promise<GlucoseLog> {
    const { data, error } = await supabase
      .from('glucose_logs')
      .insert({
        user_id: userId,
        value_mgdl: Math.round(valueMgdl * 10) / 10,
        measurement_context: measurementContext,
        meal_log_id: options?.mealLogId ?? null,
        carbs_g: options?.carbsG ?? null,
        pregnancy_week: pregnancyWeek,
        notes: options?.notes ?? null,
        logged_at: options?.loggedAt ?? new Date().toISOString(),
      })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async listGlucoseLogs(userId: string, limit = 150): Promise<GlucoseLog[]> {
    const { data, error } = await supabase
      .from('glucose_logs')
      .select('*')
      .eq('user_id', userId)
      .order('logged_at', { ascending: false })
      .limit(limit);
    if (error) throw error;
    return data ?? [];
  },

  async deleteGlucose(userId: string, id: string): Promise<void> {
    const { error } = await supabase
      .from('glucose_logs')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);
    if (error) throw error;
  },

  async logBloodPressure(
    userId: string,
    systolicMmhg: number,
    diastolicMmhg: number,
    pregnancyWeek: number,
    options?: {
      pulseBpm?: number | null;
      position?: BloodPressurePosition | null;
      symptoms?: string[];
      notes?: string | null;
      loggedAt?: string;
    }
  ): Promise<BloodPressureLog> {
    const { data, error } = await supabase
      .from('blood_pressure_logs')
      .insert({
        user_id: userId,
        systolic_mmhg: Math.round(systolicMmhg),
        diastolic_mmhg: Math.round(diastolicMmhg),
        pulse_bpm: options?.pulseBpm ? Math.round(options.pulseBpm) : null,
        position: options?.position ?? null,
        symptoms: options?.symptoms ?? [],
        pregnancy_week: pregnancyWeek,
        notes: options?.notes ?? null,
        logged_at: options?.loggedAt ?? new Date().toISOString(),
      })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async listBloodPressureLogs(userId: string, limit = 150): Promise<BloodPressureLog[]> {
    const { data, error } = await supabase
      .from('blood_pressure_logs')
      .select('*')
      .eq('user_id', userId)
      .order('logged_at', { ascending: false })
      .limit(limit);
    if (error) throw error;
    return data ?? [];
  },

  async deleteBloodPressure(userId: string, id: string): Promise<void> {
    const { error } = await supabase
      .from('blood_pressure_logs')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);
    if (error) throw error;
  },

  async listArchivedPregnancies(userId: string): Promise<ArchivedPregnancy[]> {
    const { data, error } = await supabase
      .from('archived_pregnancies')
      .select('*')
      .eq('user_id', userId)
      .order('ended_at', { ascending: false });
    if (error) throw error;
    return data ?? [];
  },

  async archivePregnancy(
    userId: string,
    payload: {
      label: string;
      status: ArchivedPregnancy['status'];
      pregnancy_start_date: string;
      due_date?: string | null;
      baby_count: number;
      baby_labels: string[];
      multiples_type?: ArchivedPregnancy['multiples_type'];
      health_conditions: string[];
      dietary_preferences: string[];
      notes?: string | null;
      snapshot?: Json;
    }
  ): Promise<ArchivedPregnancy> {
    const { data, error } = await supabase
      .from('archived_pregnancies')
      .insert({
        user_id: userId,
        label: payload.label,
        status: payload.status,
        pregnancy_start_date: payload.pregnancy_start_date,
        due_date: payload.due_date ?? null,
        baby_count: payload.baby_count,
        baby_labels: payload.baby_labels,
        multiples_type: payload.multiples_type ?? null,
        health_conditions: payload.health_conditions,
        dietary_preferences: payload.dietary_preferences,
        notes: payload.notes ?? null,
        snapshot: payload.snapshot ?? {},
        ended_at: new Date().toISOString(),
      })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async deleteArchivedPregnancy(userId: string, archiveId: string): Promise<void> {
    const { error } = await supabase
      .from('archived_pregnancies')
      .delete()
      .eq('id', archiveId)
      .eq('user_id', userId);
    if (error) throw error;
  },

  /** Removes tracking logs for the current pregnancy without deleting the user account. */
  async deleteActivePregnancyLogs(userId: string): Promise<void> {
    const tables = [
      'hydration_logs',
      'symptom_logs',
      'meal_logs',
      'vitamin_logs',
      'weight_logs',
      'kick_logs',
      'glucose_logs',
      'blood_pressure_logs',
    ] as const;
    const results = await Promise.all(
      tables.map((table) => supabase.from(table).delete().eq('user_id', userId))
    );
    const failed = results.find((res) => res.error);
    if (failed?.error) throw failed.error;
  },

  async buildPregnancySnapshot(userId: string): Promise<Json> {
    const [hydration, symptoms, meals, vitamins, weight, kicks, glucose, bp] = await Promise.all([
      supabase.from('hydration_logs').select('*').eq('user_id', userId),
      supabase.from('symptom_logs').select('*').eq('user_id', userId),
      supabase.from('meal_logs').select('*').eq('user_id', userId),
      supabase.from('vitamin_logs').select('*').eq('user_id', userId),
      supabase.from('weight_logs').select('*').eq('user_id', userId),
      supabase.from('kick_logs').select('*').eq('user_id', userId),
      supabase.from('glucose_logs').select('*').eq('user_id', userId),
      supabase.from('blood_pressure_logs').select('*').eq('user_id', userId),
    ]);
    return {
      archived_at: new Date().toISOString(),
      hydration_logs: hydration.data ?? [],
      symptom_logs: symptoms.data ?? [],
      meal_logs: meals.data ?? [],
      vitamin_logs: vitamins.data ?? [],
      weight_logs: weight.data ?? [],
      kick_logs: kicks.data ?? [],
      glucose_logs: glucose.data ?? [],
      blood_pressure_logs: bp.data ?? [],
    } as unknown as Json;
  },

  async getAggregatedAIContext(userId: string) {
    const now = new Date();
    // Local calendar dates: toISOString() is UTC and puts late-night logs on the wrong day
    const todayStr = format(now, 'yyyy-MM-dd');
    const yesterdayStr = format(new Date(now.getTime() - 24 * 60 * 60 * 1000), 'yyyy-MM-dd');
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const user = useAuthStore.getState().user;
    const timeline = user?.pregnancy_start_date ? resolvePregnancyTimeline(user, now) : null;
    const base = {
      current_datetime: format(now, "yyyy-MM-dd'T'HH:mmXXX"),
      current_date: todayStr,
      yesterday_date: yesterdayStr,
      pregnancy_week: timeline ? timeline.week : null,
      pregnancy_day: timeline ? timeline.day : null,
      gestational_age: timeline ? timeline.label : null,
      trimester: timeline ? timeline.trimester : null,
      due_date: timeline?.dueDate ? format(timeline.dueDate, 'yyyy-MM-dd') : null,
      dating_source: timeline ? timeline.datingSource : null,
      ob_locked: timeline ? timeline.isObLocked : false,
      days_past_due: timeline ? timeline.daysPastDue : 0,
      waiting_mode: timeline ? timeline.isWaitingMode : false,
      baby_count: timeline ? timeline.babyCount : 1,
      baby_labels: timeline ? timeline.babyLabels : ['Baby'],
      multiples_type: timeline ? timeline.multiplesType : null,
      expected_delivery_window: timeline ? timeline.expectedDeliveryWindow.label : null,
      pregnancy_status: timeline ? timeline.pregnancyStatus : 'active',
      size_display_mode: timeline ? timeline.sizeDisplayMode : 'clinical',
      health_conditions: user?.health_conditions ?? [],
      dietary_preferences: user?.dietary_preferences ?? [],
      glucose_unit: user?.glucose_unit ?? 'mg/dL',
    };

    console.log(`[DB: trackingService] SELECT aggregate context for 7 days (user: ${userId})`);
    try {
      const [symptoms, meals, hydration, vitamins, weight, kicks, glucose, bp] = await Promise.all([
        supabase.from('symptom_logs').select('*').eq('user_id', userId).gte('logged_at', sevenDaysAgo),
        supabase.from('meal_logs').select('*').eq('user_id', userId).gte('logged_at', sevenDaysAgo),
        supabase.from('hydration_logs').select('*').eq('user_id', userId).gte('logged_at', sevenDaysAgo),
        supabase.from('vitamin_logs').select('*').eq('user_id', userId).gte('logged_at', sevenDaysAgo),
        supabase.from('weight_logs').select('*').eq('user_id', userId).order('logged_at', { ascending: false }).limit(3),
        supabase.from('kick_logs').select('*').eq('user_id', userId).order('logged_at', { ascending: false }).limit(6),
        supabase.from('glucose_logs').select('*').eq('user_id', userId).gte('logged_at', sevenDaysAgo).order('logged_at', { ascending: false }).limit(20),
        supabase.from('blood_pressure_logs').select('*').eq('user_id', userId).gte('logged_at', sevenDaysAgo).order('logged_at', { ascending: false }).limit(10),
      ]);

      const localTracking = useTrackingStore.getState();
      // Local logs are copies of saved rows, so adding both counted every glass twice
      const allHydration = hydration.error ? localTracking.hydrationLogs ?? [] : hydration.data ?? [];

      const hydrationByDate: Record<string, { total_ml: number; entries_count: number }> = {};

      allHydration.forEach((item) => {
        if (item.id && item.id.includes('yesterday')) return;
        const dateStr = item.logged_at ? format(new Date(item.logged_at), 'yyyy-MM-dd') : todayStr;
        if (!hydrationByDate[dateStr]) {
          hydrationByDate[dateStr] = { total_ml: 0, entries_count: 0 };
        }
        hydrationByDate[dateStr].total_ml += item.amount_ml || 0;
        hydrationByDate[dateStr].entries_count += 1;
      });

      if (!hydrationByDate[todayStr] && localTracking.todayWater > 0) {
        hydrationByDate[todayStr] = {
          total_ml: localTracking.todayWater,
          entries_count: Math.ceil(localTracking.todayWater / 250),
        };
      }

      return {
        ...base,
        hydration_by_date: hydrationByDate,
        today_hydration_ml: hydrationByDate[todayStr]?.total_ml ?? localTracking.todayWater ?? 0,
        yesterday_hydration_ml: hydrationByDate[yesterdayStr]?.total_ml ?? 0,
        recent_symptoms: symptoms.data?.map(s => ({
          name: s.symptom_name,
          severity: `${s.severity}/5`,
          logged_at: s.logged_at,
        })) ?? [],
        recent_meals: meals.data?.map(m => ({
          name: m.meal_name,
          description: m.description,
          calories: m.calories,
          is_safe: m.is_pregnancy_safe,
          logged_at: m.logged_at,
        })) ?? [],
        recent_vitamins_taken: vitamins.data?.map(v => ({
          vitamin: v.vitamin_name,
          logged_at: v.logged_at,
        })) ?? [],
        latest_weight_kg: weight.data?.[0]?.weight_kg ?? localTracking.todayWeight ?? null,
        latest_kick_session: kicks.data?.[0] ? {
          baby_label: kicks.data[0].baby_label || 'Baby',
          kicks: kicks.data[0].kick_count,
          duration_mins: Math.round(kicks.data[0].duration_seconds / 60),
          logged_at: kicks.data[0].logged_at,
        } : null,
        recent_kick_sessions: kicks.data?.map((k) => ({
          baby_label: k.baby_label || 'Baby',
          kicks: k.kick_count,
          duration_mins: Math.round(k.duration_seconds / 60),
          logged_at: k.logged_at,
        })) ?? [],
        recent_glucose_logs: glucose.data?.map((g) => ({
          value_mgdl: Number(g.value_mgdl),
          context: g.measurement_context,
          carbs_g: g.carbs_g,
          logged_at: g.logged_at,
        })) ?? [],
        recent_blood_pressure_logs: bp.data?.map((b) => ({
          systolic_mmhg: b.systolic_mmhg,
          diastolic_mmhg: b.diastolic_mmhg,
          pulse_bpm: b.pulse_bpm,
          symptoms: b.symptoms,
          logged_at: b.logged_at,
        })) ?? [],
      };
    } catch (err) {
      console.warn('[TrackingService] Failed to aggregate AI context:', err);
      const localTracking = useTrackingStore.getState();
      return {
        ...base,
        today_hydration_ml: localTracking.todayWater ?? 0,
        today_calories: localTracking.todayCalories ?? 0,
      };
    }
  },

  /**
   * Extract nutrition and pregnancy-safety analysis from a meal photo (meal-scanner Edge Function).
   * Throws on failure; callers show the error instead of logging a made-up meal.
   */
  async extractMealNutrition(imageBase64: string): Promise<MealAnalysis> {
    const healthConditions = useAuthStore.getState().user?.health_conditions ?? [];
    const data = await invokeFunction<unknown>('meal-scanner', {
      image_base64: imageBase64,
      ...(healthConditions.length ? { health_conditions: healthConditions } : {}),
    });
    return MealAnalysisSchema.parse(data);
  },

  /** This week's meal scans already consumed on the free plan (server-side counter). */
  async getWeeklyScans(): Promise<number> {
    const { data, error } = await supabase.rpc('get_ai_usage').maybeSingle();
    if (error) throw error;
    return (data as { scans?: number } | null)?.scans ?? 0;
  },
};
