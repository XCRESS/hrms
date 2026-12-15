/**
 * Settings Service
 * Provides centralized access to dynamic settings with caching
 */

import Settings, { type ISettingsDoc } from '../../models/Settings.model.js';
import { getISTNow, createISTDateTime, timeToDecimal } from '../../utils/timezone.js';
import type { DateTime } from 'luxon';
import logger from '../../utils/logger.js';

type EffectiveSettings = Record<string, unknown>;

export type GlobalSettings = Pick<ISettingsDoc, 'attendance' | 'notifications' | 'general' | 'requestRetention'>;

interface AttendanceSettings {
  lateThreshold: string;
  workStartTime: string;
  workEndTime: string;
  halfDayEndTime: string;
  minimumWorkHours: number;
  fullDayHours: number;
  workingDays: number[];
  nonWorkingDays: number[];
  saturdayWorkType: string;
  saturdayHolidays: number[];
}

interface BusinessHours {
  workStart: Date;
  workEnd: Date;
  lateThreshold: Date;
  halfDayEnd: Date;
  workStartDecimal: number;
  workEndDecimal: number;
  lateThresholdDecimal: number;
  halfDayEndDecimal: number;
}

interface WorkHourThresholds {
  minimumWorkHours: number;
  fullDayHours: number;
}

/**
 * Settings Service Class
 * Handles fetching and caching of settings with department-specific overrides
 */
export class SettingsService {
  private cache: Map<string, EffectiveSettings>;
  private cacheExpiry: Map<string, number>;
  private defaultCacheTTL: number;

  constructor() {
    this.cache = new Map();
    this.cacheExpiry = new Map();
    this.defaultCacheTTL = 5 * 60 * 1000; // 5 minutes
  }

  /**
   * Get effective settings for a department or employee
   * Priority: Department > Global
   * @param department - Department name (optional)
   * @returns Effective settings
   */
  async getEffectiveSettings(department: string | null = null): Promise<EffectiveSettings> {
    const cacheKey = `settings:${department || 'global'}`;

    // Check cache first
    const cachedExpiry = this.cacheExpiry.get(cacheKey);
    if (this.cache.has(cacheKey) && cachedExpiry && cachedExpiry > Date.now()) {
      return this.cache.get(cacheKey)!;
    }

    try {
      const effectiveSettings = await Settings.getEffectiveSettings(department);

      // Cache the result
      this.cache.set(cacheKey, effectiveSettings);
      this.cacheExpiry.set(cacheKey, Date.now() + this.defaultCacheTTL);

      return effectiveSettings;
    } catch (error) {
      // Stale-but-real beats invented defaults: statuses computed against rules
      // HR never set would be silently wrong.
      const stale = this.cache.get(cacheKey);
      logger.error({ err: error, department, servedStale: Boolean(stale) }, 'Error fetching effective settings');
      if (stale) return stale;
      throw error;
    }
  }

  /** Fills the cache for many departments with one query, instead of a global + department read each. */
  async preloadDepartments(departments: string[]): Promise<void> {
    const now = Date.now();
    const missing = [...new Set(departments)].filter(
      (d) => d && !((this.cacheExpiry.get(`settings:${d}`) ?? 0) > now)
    );
    if (!missing.length) return;

    try {
      const global = await this.getEffectiveSettings(null);
      const overrides = await Settings.find({ scope: 'department', department: { $in: missing } });
      const byDepartment = new Map(overrides.map((s) => [s.department, s.toObject() as unknown as EffectiveSettings]));
      const expiresAt = Date.now() + this.defaultCacheTTL;
      for (const department of missing) {
        const override = byDepartment.get(department);
        this.cache.set(`settings:${department}`, override ? Settings.mergeSettings(global, override) : global);
        this.cacheExpiry.set(`settings:${department}`, expiresAt);
      }
    } catch (error) {
      // Callers fall back to per-department reads, which serve stale settings on failure.
      logger.warn({ err: error }, 'Batch settings preload failed');
    }
  }

  /** Cached and shared between callers: read it, never mutate it. */
  async getGlobalSettings(): Promise<GlobalSettings> {
    return (await this.getEffectiveSettings(null)) as unknown as GlobalSettings;
  }

  /**
   * Get attendance-specific settings for a department
   * @param department - Department name (optional)
   * @returns Attendance settings
   */
  async getAttendanceSettings(department: string | null = null): Promise<AttendanceSettings> {
    const settings = await this.getEffectiveSettings(department);
    return (settings as { attendance: AttendanceSettings }).attendance;
  }

  /**
   * Clear cache for specific department or all
   * @param department - Department name (optional)
   */
  clearCache(department: string | null = null): void {
    if (department) {
      const cacheKey = `settings:${department}`;
      this.cache.delete(cacheKey);
      this.cacheExpiry.delete(cacheKey);
    } else {
      // Clear all cache
      this.cache.clear();
      this.cacheExpiry.clear();
    }
  }

  /**
   * Get business hours for a specific department and date
   * @param date - Target date
   * @param department - Department name (optional)
   * @returns Business hours object
   */
  async getBusinessHours(date: Date | DateTime | null = null, department: string | null = null): Promise<BusinessHours> {
    const attendanceSettings = await this.getAttendanceSettings(department);
    const targetDate = date || getISTNow();

    // Parse time strings (HH:MM) and create IST datetime objects
    const [startHour = 9, startMinute = 0] = attendanceSettings.workStartTime.split(':').map(Number);
    const [endHour = 18, endMinute = 0] = attendanceSettings.workEndTime.split(':').map(Number);
    const [lateHour = 9, lateMinute = 55] = attendanceSettings.lateThreshold.split(':').map(Number);
    const [halfHour = 13, halfMinute = 0] = attendanceSettings.halfDayEndTime.split(':').map(Number);

    // Create IST datetime objects using timezone utils
    const workStart = createISTDateTime(targetDate, startHour || 9, startMinute || 0);
    const workEnd = createISTDateTime(targetDate, endHour || 18, endMinute || 0);
    const lateThreshold = createISTDateTime(targetDate, lateHour || 9, lateMinute || 55);
    const halfDayEnd = createISTDateTime(targetDate, halfHour || 13, halfMinute || 0);

    return {
      workStart: workStart.toJSDate(), // Convert to Date for backward compatibility
      workEnd: workEnd.toJSDate(),
      lateThreshold: lateThreshold.toJSDate(),
      halfDayEnd: halfDayEnd.toJSDate(),
      workStartDecimal: timeToDecimal(attendanceSettings.workStartTime),
      workEndDecimal: timeToDecimal(attendanceSettings.workEndTime),
      lateThresholdDecimal: timeToDecimal(attendanceSettings.lateThreshold),
      halfDayEndDecimal: timeToDecimal(attendanceSettings.halfDayEndTime)
    };
  }

  /**
   * Get work hour thresholds for a department
   * @param department - Department name (optional)
   * @returns Work hour thresholds
   */
  async getWorkHourThresholds(department: string | null = null): Promise<WorkHourThresholds> {
    const attendanceSettings = await this.getAttendanceSettings(department);

    return {
      minimumWorkHours: attendanceSettings.minimumWorkHours,
      fullDayHours: attendanceSettings.fullDayHours
    };
  }
}

// Export singleton instance
const settingsService = new SettingsService();
export default settingsService;
