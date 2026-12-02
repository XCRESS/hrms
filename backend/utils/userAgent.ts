import type { DeviceType } from '../models/Session.model.js';

const firstMatch = (ua: string, rules: Array<[RegExp, string]>, fallback: string): string =>
  rules.find(([re]) => re.test(ua))?.[1] ?? fallback;

/** Order matters: Edge, Opera and Samsung UAs also contain "Chrome", and Chrome's contains "Safari". */
const BROWSERS: Array<[RegExp, string]> = [
  [/Edg(e|A|iOS)?\//, 'Edge'],
  [/OPR\/|Opera/, 'Opera'],
  [/SamsungBrowser\//, 'Samsung Internet'],
  [/Firefox\/|FxiOS\//, 'Firefox'],
  [/Chrome\/|CriOS\//, 'Chrome'],
  [/Safari\//, 'Safari'],
];

const OPERATING_SYSTEMS: Array<[RegExp, string]> = [
  [/iPhone|iPad|iPod/, 'iOS'],
  [/Android/, 'Android'],
  [/CrOS/, 'ChromeOS'],
  [/Windows/, 'Windows'],
  [/Mac OS X|Macintosh/, 'macOS'],
  [/Linux/, 'Linux'],
];

export function parseUserAgent(ua: string | undefined): { browser: string; os: string; deviceType: DeviceType } {
  if (!ua) return { browser: 'Unknown browser', os: 'Unknown OS', deviceType: 'unknown' };
  const deviceType: DeviceType = /iPad|Tablet/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua))
    ? 'tablet'
    : /Mobi|iPhone|iPod/.test(ua)
      ? 'mobile'
      : 'desktop';
  return {
    browser: firstMatch(ua, BROWSERS, 'Unknown browser'),
    os: firstMatch(ua, OPERATING_SYSTEMS, 'Unknown OS'),
    deviceType,
  };
}
