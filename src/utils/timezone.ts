export interface DetectedTimezoneInfo {
  timeZone: string;
  country: string;
  city: string;
  source: 'ip' | 'browser';
}

export interface TimeZoneParts {
  hour24: number;
  minute: number;
  second: number;
  year: number;
  month: number;
  day: number;
  dateKey: string;
}

export interface TimeZoneOption {
  value: string;
  labelEn: string;
  labelAr: string;
}

const CACHE_KEY = 'vyron.detectedTimezone.v1';

export const COMMON_TIMEZONES: TimeZoneOption[] = [
  { value: 'auto', labelEn: 'Auto (My Country)', labelAr: 'تلقائي (حسب دولتي)' },
  { value: 'Asia/Baghdad', labelEn: 'Iraq — Baghdad', labelAr: 'العراق — بغداد' },
  { value: 'Asia/Riyadh', labelEn: 'Saudi Arabia — Riyadh', labelAr: 'السعودية — الرياض' },
  { value: 'Asia/Dubai', labelEn: 'UAE — Dubai', labelAr: 'الإمارات — دبي' },
  { value: 'Asia/Kuwait', labelEn: 'Kuwait', labelAr: 'الكويت' },
  { value: 'Asia/Qatar', labelEn: 'Qatar — Doha', labelAr: 'قطر — الدوحة' },
  { value: 'Asia/Bahrain', labelEn: 'Bahrain — Manama', labelAr: 'البحرين — المنامة' },
  { value: 'Asia/Muscat', labelEn: 'Oman — Muscat', labelAr: 'عُمان — مسقط' },
  { value: 'Asia/Amman', labelEn: 'Jordan — Amman', labelAr: 'الأردن — عمّان' },
  { value: 'Asia/Beirut', labelEn: 'Lebanon — Beirut', labelAr: 'لبنان — بيروت' },
  { value: 'Asia/Damascus', labelEn: 'Syria — Damascus', labelAr: 'سوريا — دمشق' },
  { value: 'Asia/Gaza', labelEn: 'Palestine', labelAr: 'فلسطين' },
  { value: 'Africa/Cairo', labelEn: 'Egypt — Cairo', labelAr: 'مصر — القاهرة' },
  { value: 'Africa/Casablanca', labelEn: 'Morocco — Casablanca', labelAr: 'المغرب — الدار البيضاء' },
  { value: 'Africa/Algiers', labelEn: 'Algeria — Algiers', labelAr: 'الجزائر' },
  { value: 'Africa/Tunis', labelEn: 'Tunisia — Tunis', labelAr: 'تونس' },
  { value: 'Africa/Tripoli', labelEn: 'Libya — Tripoli', labelAr: 'ليبيا — طرابلس' },
  { value: 'Africa/Khartoum', labelEn: 'Sudan — Khartoum', labelAr: 'السودان — الخرطوم' },
  { value: 'Asia/Aden', labelEn: 'Yemen — Sanaa', labelAr: 'اليمن — صنعاء' },
  { value: 'Europe/Istanbul', labelEn: 'Turkey — Istanbul', labelAr: 'تركيا — إسطنبول' },
  { value: 'Europe/London', labelEn: 'UK — London', labelAr: 'بريطانيا — لندن' },
  { value: 'Europe/Berlin', labelEn: 'Germany — Berlin', labelAr: 'ألمانيا — برلين' },
  { value: 'Europe/Paris', labelEn: 'France — Paris', labelAr: 'فرنسا — باريس' },
  { value: 'America/New_York', labelEn: 'USA — New York', labelAr: 'أمريكا — نيويورك' },
  { value: 'America/Los_Angeles', labelEn: 'USA — Los Angeles', labelAr: 'أمريكا — لوس أنجلوس' },
];

export function isValidTimeZone(tz: string | undefined): tz is string {
  if (!tz || tz === 'auto') return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function getBrowserTimeZone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && isValidTimeZone(tz)) return tz;
  } catch {
    // ignore
  }
  return 'UTC';
}

export function getInitialDetectedTimezone(): DetectedTimezoneInfo {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DetectedTimezoneInfo>;
      if (parsed.timeZone && isValidTimeZone(parsed.timeZone)) {
        return {
          timeZone: parsed.timeZone,
          country: typeof parsed.country === 'string' ? parsed.country : '',
          city: typeof parsed.city === 'string' ? parsed.city : '',
          source: parsed.source === 'ip' ? 'ip' : 'browser',
        };
      }
    }
  } catch {
    // ignore
  }
  return {
    timeZone: getBrowserTimeZone(),
    country: '',
    city: '',
    source: 'browser',
  };
}

/**
 * Automatically detects the user's real country & IANA timezone from their browser's public IP,
 * falling back seamlessly to the browser's Intl timezone if offline or blocked.
 */
export async function detectCountryTimeZone(): Promise<DetectedTimezoneInfo> {
  const fallback: DetectedTimezoneInfo = {
    timeZone: getBrowserTimeZone(),
    country: '',
    city: '',
    source: 'browser',
  };

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    const res = await fetch(
      'https://ipwho.is/?fields=success,country,city,timezone',
      { signal: controller.signal },
    );
    window.clearTimeout(timer);

    if (res.ok) {
      const data = (await res.json()) as {
        success?: boolean;
        country?: string;
        city?: string;
        timezone?: { id?: string };
      };
      const tzId = data?.timezone?.id;
      if (data?.success !== false && tzId && isValidTimeZone(tzId)) {
        const info: DetectedTimezoneInfo = {
          timeZone: tzId,
          country: data.country || '',
          city: data.city || '',
          source: 'ip',
        };
        try {
          sessionStorage.setItem(CACHE_KEY, JSON.stringify(info));
        } catch {
          // ignore
        }
        return info;
      }
    }
  } catch {
    // Fallback to browser Intl timezone below
  }

  return fallback;
}

export function getClockPartsInTimeZone(
  date: Date,
  timeZone?: string,
): TimeZoneParts {
  const safeTz = isValidTimeZone(timeZone) ? timeZone : undefined;
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: safeTz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const parts = fmt.formatToParts(date);
    const read = (type: Intl.DateTimeFormatPartTypes, fallbackNum: number) => {
      const val = parts.find((p) => p.type === type)?.value;
      const num = val ? Number.parseInt(val, 10) : Number.NaN;
      return Number.isFinite(num) ? num : fallbackNum;
    };
    const year = read('year', date.getFullYear());
    const month = read('month', date.getMonth() + 1);
    const day = read('day', date.getDate());
    const rawHour = read('hour', date.getHours());
    const hour24 = rawHour === 24 ? 0 : rawHour;
    const minute = read('minute', date.getMinutes());
    const second = read('second', date.getSeconds());
    return {
      hour24,
      minute,
      second,
      year,
      month,
      day,
      dateKey: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    };
  } catch {
    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    const day = date.getDate();
    return {
      hour24: date.getHours(),
      minute: date.getMinutes(),
      second: date.getSeconds(),
      year,
      month,
      day,
      dateKey: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    };
  }
}

export function formatDateLabelInTimeZone(
  date: Date,
  timeZone: string | undefined,
  lang: 'en' | 'ar',
): string {
  const safeTz = isValidTimeZone(timeZone) ? timeZone : undefined;
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar' : undefined, {
      timeZone: safeTz,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }).format(date);
  } catch {
    return date.toLocaleDateString([], {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  }
}

export function formatShortCity(timeZone: string): string {
  const parts = timeZone.split('/');
  const city = parts[parts.length - 1] || timeZone;
  return city.replace(/_/g, ' ');
}
